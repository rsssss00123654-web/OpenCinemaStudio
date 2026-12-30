/**
 * explainer-video · core/runtime/emotion-director.js
 * Deterministic smooth emotional state blending (prevents abrupt static switches).
 * All emotions map into canonical ARKit-style facial weights (0..1).
 */

export const EMOTION_PRESETS = Object.freeze({
  neutral:        Object.freeze({ browInnerUp: 0.0, browDown: 0.0, smileL: 0.04, smileR: 0.04, frown: 0.0, jawOpen: 0.0, cheekSquint: 0.0, mouthPucker: 0.0, eyeWide: 0.0, noseSneer: 0.0 }),
  smile:          Object.freeze({ browInnerUp: 0.1, browDown: 0.0, smileL: 0.72, smileR: 0.72, frown: 0.0, jawOpen: 0.12, cheekSquint: 0.45, mouthPucker: 0.0, eyeWide: 0.0, noseSneer: 0.0 }),
  sarcasm:        Object.freeze({ browInnerUp: 0.0, browDown: 0.25, smileL: 0.58, smileR: 0.10, frown: 0.0, jawOpen: 0.0, cheekSquint: 0.15, mouthPucker: 0.12, eyeWide: 0.0, noseSneer: 0.18 }),
  surprise:       Object.freeze({ browInnerUp: 0.92, browDown: 0.0, smileL: 0.0, smileR: 0.0, frown: 0.0, jawOpen: 0.58, cheekSquint: 0.0, mouthPucker: 0.0, eyeWide: 0.85, noseSneer: 0.0 }),
  confusion:      Object.freeze({ browInnerUp: 0.48, browDown: 0.35, smileL: 0.0, smileR: 0.0, frown: 0.28, jawOpen: 0.08, cheekSquint: 0.0, mouthPucker: 0.22, eyeWide: 0.12, noseSneer: 0.0 }),
  anger:          Object.freeze({ browInnerUp: 0.0, browDown: 0.88, smileL: 0.0, smileR: 0.0, frown: 0.65, jawOpen: 0.18, cheekSquint: 0.22, mouthPucker: 0.0, eyeWide: 0.22, noseSneer: 0.58 }),
  embarrassment:  Object.freeze({ browInnerUp: 0.65, browDown: 0.0, smileL: 0.32, smileR: 0.26, frown: 0.12, jawOpen: 0.04, cheekSquint: 0.28, mouthPucker: 0.14, eyeWide: 0.0, noseSneer: 0.0 }),
  disappointment: Object.freeze({ browInnerUp: 0.55, browDown: 0.15, smileL: 0.0, smileR: 0.0, frown: 0.72, jawOpen: 0.0, cheekSquint: 0.0, mouthPucker: 0.18, eyeWide: 0.0, noseSneer: 0.08 }),
  laughter:       Object.freeze({ browInnerUp: 0.22, browDown: 0.0, smileL: 0.92, smileR: 0.92, frown: 0.0, jawOpen: 0.72, cheekSquint: 0.82, mouthPucker: 0.0, eyeWide: 0.12, noseSneer: 0.12 }),
  thinking:       Object.freeze({ browInnerUp: 0.32, browDown: 0.22, smileL: 0.0, smileR: 0.15, frown: 0.1, jawOpen: 0.0, cheekSquint: 0.0, mouthPucker: 0.38, eyeWide: 0.0, noseSneer: 0.0 }),
});

function smoothstep01(x) {
  const c = Math.max(0, Math.min(1, x));
  return c * c * (3 - 2 * c);
}

/**
 * Evaluate a timeline of emotion cues: [{ t, emotion, blendSec = 0.28, intensity = 1 }]
 */
export function evaluateEmotionAt(timeline = [], t = 0) {
  if (!timeline.length) return { primary: "neutral", weights: { ...EMOTION_PRESETS.neutral } };
  const sorted = [...timeline].sort((a, b) => a.t - b.t);
  let prev = { t: -1, emotion: "neutral", intensity: 1, blendSec: 0.28 };
  let curr = sorted[0];

  for (let i = 0; i < sorted.length; i++) {
    if (t >= sorted[i].t) {
      prev = i > 0 ? sorted[i - 1] : prev;
      curr = sorted[i];
    } else break;
  }

  const blendSec = Math.max(0.05, curr.blendSec ?? 0.28);
  const u = t < curr.t ? 0 : smoothstep01((t - curr.t) / blendSec);
  const pA = EMOTION_PRESETS[prev.emotion] || EMOTION_PRESETS.neutral;
  const pB = EMOTION_PRESETS[curr.emotion] || EMOTION_PRESETS.neutral;
  const iA = prev.intensity ?? 1;
  const iB = curr.intensity ?? 1;

  const weights = {};
  for (const k of Object.keys(EMOTION_PRESETS.neutral)) {
    const va = (pA[k] || 0) * iA;
    const vb = (pB[k] || 0) * iB;
    weights[k] = Number((va + (vb - va) * u).toFixed(4));
  }
  return { primary: curr.emotion || "neutral", blend: Number(u.toFixed(3)), weights };
}
