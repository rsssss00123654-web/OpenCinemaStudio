/**
 * explainer-video · core/runtime/theatre-adapter.js
 * Deterministic, frame-seekable Theatre.js runtime adapter for browser scenes.
 *
 * Strictly pure function of explicit timeline timestamp `t` (no wall-clock playback,
 * zero requestAnimationFrame loops -> 100% identical across parallel Chromium workers).
 */

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function cubicBezierSample(t, p1x, p1y, p2x, p2y) {
  // Newton-Raphson solve for u where BezierX(u) = t, then return BezierY(u)
  const bx = (u) => 3 * (1 - u) * (1 - u) * u * p1x + 3 * (1 - u) * u * u * p2x + u * u * u;
  const dbx = (u) => 3 * (1 - u) * (1 - u) * p1x + 6 * (1 - u) * u * (p2x - p1x) + 3 * u * u * (1 - p2x);
  const by = (u) => 3 * (1 - u) * (1 - u) * u * p1y + 3 * (1 - u) * u * u * p2y + u * u * u;
  let u = t;
  for (let i = 0; i < 6; i++) {
    const err = bx(u) - t;
    const slope = dbx(u);
    if (Math.abs(err) < 1e-5 || Math.abs(slope) < 1e-5) break;
    u = clamp(u - err / slope, 0, 1);
  }
  return by(u);
}

function handlesForEase(ease = "easeInOut") {
  if (Array.isArray(ease) && ease.length === 4) return ease;
  if (ease === "linear") return [0, 0, 1, 1];
  if (ease === "easeIn") return [0.42, 0, 1, 1];
  if (ease === "easeOut") return [0, 0, 0.58, 1];
  if (ease === "cinematic") return [0.22, 1, 0.36, 1];
  return [0.42, 0, 0.58, 1];
}

/**
 * Load a pre-baked `@theatre/core` JSON track produced by `core/assets/theatre-bake.mjs`.
 */
export function createBakedTheatreRig(bakedTrack) {
  const fps = Number(bakedTrack.fps || 30);
  const duration = Number(bakedTrack.duration || 1);
  const frameCount = Number(bakedTrack.frameCount || 1);
  const samples = bakedTrack.samples || {};

  return {
    engine: bakedTrack.engine || "@theatre/core",
    duration,
    fps,
    sampleObject(objectName, t) {
      const obj = samples[objectName];
      if (!obj) return {};
      const ft = clamp(t, 0, duration) * fps;
      const i0 = Math.min(frameCount - 1, Math.floor(ft));
      const i1 = Math.min(frameCount - 1, i0 + 1);
      const frac = ft - i0;
      const out = {};
      for (const [prop, arr] of Object.entries(obj)) {
        const a = arr[i0] ?? 0;
        const b = arr[i1] ?? a;
        out[prop] = a + (b - a) * frac;
      }
      return out;
    },
  };
}

/**
 * Lightweight inline Theatre-compatible cubic-Bezier keyframe rig (fallback when no baked JSON is used).
 */
export function createKeyframeRig(objectsSpec) {
  return {
    engine: "inline-bezier-fallback",
    sampleObject(objectName, t) {
      const props = objectsSpec[objectName];
      if (!props) return {};
      const out = {};
      for (const [prop, kfs] of Object.entries(props)) {
        if (!kfs.length) continue;
        if (t <= kfs[0].t) {
          out[prop] = kfs[0].v;
          continue;
        }
        const last = kfs[kfs.length - 1];
        if (t >= last.t) {
          out[prop] = last.v;
          continue;
        }
        for (let i = 0; i < kfs.length - 1; i++) {
          const a = kfs[i];
          const b = kfs[i + 1];
          if (t >= a.t && t <= b.t) {
            const u = (t - a.t) / Math.max(1e-6, b.t - a.t);
            const [p1x, p1y, p2x, p2y] = handlesForEase(a.ease);
            const k = cubicBezierSample(clamp(u, 0, 1), p1x, p1y, p2x, p2y);
            out[prop] = a.v + (b.v - a.v) * k;
            break;
          }
        }
      }
      return out;
    },
  };
}

export async function loadBakedTheatreRig(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to load baked Theatre.js track (${res.status}): ${url}`);
  return createBakedTheatreRig(await res.json());
}
