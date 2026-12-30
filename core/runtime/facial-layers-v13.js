/**
 * explainer-video · core/runtime/facial-layers-v13.js
 * 6-layer non-conflicting facial performance mixer:
 *   1. Base face expression  2. Emotional performance  3. Speech visemes
 *   4. Eye movement          5. Eyelid blink           6. Procedural micro-expression
 */
const clamp01 = (v) => Math.max(0, Math.min(1, Number(v) || 0));

export function mixSixFacialLayers({
  base = {},
  emotion = {},
  viseme = {},
  eye = {},
  eyelid = {},
  micro = {},
} = {}) {
  const keys = new Set([
    ...Object.keys(base), ...Object.keys(emotion), ...Object.keys(viseme),
    ...Object.keys(eye), ...Object.keys(eyelid), ...Object.keys(micro),
  ]);
  const out = {};
  for (const k of keys) {
    if (k.startsWith("eyeBlink")) {
      // Eyelid layer wins cleanly over emotion for natural blinking
      out[k] = clamp01(eyelid[k] ?? base[k] ?? 0);
    } else if (k.startsWith("eyeLook")) {
      out[k] = clamp01((eye[k] ?? 0) + (base[k] ?? 0));
    } else if (k === "jawOpen" || k === "mouthClose" || k === "mouthPucker" || k === "mouthFunnel" || k === "mouth-open" || k === "mouth-compression" || k === "mouth-pursing") {
      // Speech visemes dominate jaw/lips, softly bounded with emotion
      const sp = viseme[k] ?? 0;
      const em = (emotion[k] ?? 0) * (sp > 0.1 ? 0.35 : 0.85);
      out[k] = clamp01(sp + em + (base[k] ?? 0) * 0.25 + (micro[k] ?? 0));
    } else {
      out[k] = clamp01((base[k] ?? 0) + (emotion[k] ?? 0) + (viseme[k] ?? 0) * 0.5 + (micro[k] ?? 0));
    }
  }
  return out;
}
