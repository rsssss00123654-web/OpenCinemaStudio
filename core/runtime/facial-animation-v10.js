/**
 * explainer-video · core/runtime/facial-animation-v10.js
 * Deterministic layered facial animation engine supporting:
 *  - Full ARKit 52 blendshape targets (e.g. facecap.glb / MPFB2 exports)
 *  - Graceful automatic fallback to 2-morph Ready Player Me avatars (mouthOpen / mouthSmile)
 *  - Non-conflicting overlap of blinking, gaze, emotions, and speech visemes
 */

export const ARKIT_VISEME_MAP = Object.freeze({
  X: { jawOpen: 0.00, mouthClose: 0.00, mouthPucker: 0.00, mouthSmileLeft: 0.06, mouthSmileRight: 0.06, mouthFunnel: 0.00 },
  A: { jawOpen: 0.03, mouthClose: 0.85, mouthPucker: 0.00, mouthSmileLeft: 0.00, mouthSmileRight: 0.00, mouthFunnel: 0.00 }, // M, B, P, प, फ, ब, भ, म
  B: { jawOpen: 0.24, mouthClose: 0.08, mouthPucker: 0.00, mouthSmileLeft: 0.16, mouthSmileRight: 0.16, mouthFunnel: 0.00 }, // K, S, T, क, स, त
  C: { jawOpen: 0.48, mouthClose: 0.00, mouthPucker: 0.00, mouthSmileLeft: 0.24, mouthSmileRight: 0.24, mouthFunnel: 0.05 }, // EH, AE, ए, ऐ
  D: { jawOpen: 0.84, mouthClose: 0.00, mouthPucker: 0.00, mouthSmileLeft: 0.12, mouthSmileRight: 0.12, mouthFunnel: 0.00 }, // AA, आ, अ
  E: { jawOpen: 0.56, mouthClose: 0.00, mouthPucker: 0.15, mouthSmileLeft: 0.00, mouthSmileRight: 0.00, mouthFunnel: 0.42 }, // O, ओ, औ
  F: { jawOpen: 0.34, mouthClose: 0.00, mouthPucker: 0.72, mouthSmileLeft: 0.00, mouthSmileRight: 0.00, mouthFunnel: 0.48 }, // U, ऊ, उ, व
  G: { jawOpen: 0.20, mouthClose: 0.24, mouthPucker: 0.00, mouthSmileLeft: 0.18, mouthSmileRight: 0.18, mouthFunnel: 0.00 }, // F, V, फ़, व
  H: { jawOpen: 0.60, mouthClose: 0.00, mouthPucker: 0.00, mouthSmileLeft: 0.14, mouthSmileRight: 0.14, mouthFunnel: 0.00 }, // L, ल
});

export function computeBlinkWeight(t = 0, seed = 11) {
  const period = 3.2 + ((Math.abs(Math.sin(seed * 12.3)) * 1.4));
  const local = (t + (seed * 0.73)) % period;
  if (local > 0.16) return 0.0;
  // Smooth symmetric blink (~160 ms)
  const u = local / 0.16;
  return Number(Math.sin(u * Math.PI).toFixed(4));
}

export function composeFacialTargets(t = 0, {
  viseme = "X",
  visemeWeight = 1.0,
  emotionWeights = {},
  eyeX = 0,
  eyeY = 0,
  seed = 11,
} = {}) {
  const blink = computeBlinkWeight(t, seed);
  const v = ARKIT_VISEME_MAP[viseme] || ARKIT_VISEME_MAP.X;
  const clamp01 = (x) => Math.max(0, Math.min(1, x));

  // Prevent speech jaw clipping over emotional jawOpen (take bounded blend)
  const jawSpeech = (v.jawOpen || 0) * visemeWeight;
  const jawEmo = (emotionWeights.jawOpen || 0) * (1 - 0.5 * visemeWeight * (jawSpeech > 0.1 ? 1 : 0));
  const smileBaseL = Math.max(v.mouthSmileLeft || 0, emotionWeights.smileL || 0);
  const smileBaseR = Math.max(v.mouthSmileRight || 0, emotionWeights.smileR || 0);

  return {
    // Canonical ARKit-52 subset
    jawOpen: clamp01(jawSpeech + jawEmo),
    mouthClose: clamp01((v.mouthClose || 0) * visemeWeight),
    mouthPucker: clamp01(Math.max((v.mouthPucker || 0) * visemeWeight, emotionWeights.mouthPucker || 0)),
    mouthFunnel: clamp01((v.mouthFunnel || 0) * visemeWeight),
    mouthSmileLeft: clamp01(smileBaseL),
    mouthSmileRight: clamp01(smileBaseR),
    mouthFrownLeft: clamp01(emotionWeights.frown || 0),
    mouthFrownRight: clamp01(emotionWeights.frown || 0),
    browInnerUp: clamp01(emotionWeights.browInnerUp || 0),
    browDownLeft: clamp01(emotionWeights.browDown || 0),
    browDownRight: clamp01(emotionWeights.browDown || 0),
    cheekSquintLeft: clamp01(emotionWeights.cheekSquint || 0),
    cheekSquintRight: clamp01(emotionWeights.cheekSquint || 0),
    noseSneerLeft: clamp01(emotionWeights.noseSneer || 0),
    noseSneerRight: clamp01(emotionWeights.noseSneer || 0),
    eyeWideLeft: clamp01(emotionWeights.eyeWide || 0),
    eyeWideRight: clamp01(emotionWeights.eyeWide || 0),
    eyeBlinkLeft: blink,
    eyeBlinkRight: blink,
    eyeLookOutLeft: clamp01(-eyeX),
    eyeLookInLeft: clamp01(eyeX),
    eyeLookUpLeft: clamp01(-eyeY),
    eyeLookDownLeft: clamp01(eyeY),
    // RPM 2-morph fallback targets
    mouthOpen: clamp01(jawSpeech + jawEmo * 0.75),
    mouthSmile: clamp01((smileBaseL + smileBaseR) * 0.5),
  };
}

export function createFacialController(morphMeshes = []) {
  function apply(t, opts = {}) {
    const targets = composeFacialTargets(t, opts);
    for (const mesh of morphMeshes) {
      const dict = mesh.morphTargetDictionary;
      const infl = mesh.morphTargetInfluences;
      if (!dict || !infl) continue;
      for (const [k, v] of Object.entries(targets)) {
        if (dict[k] !== undefined) {
          infl[dict[k]] = v;
        }
      }
    }
    return targets;
  }
  return { apply, meshCount: morphMeshes.length };
}
