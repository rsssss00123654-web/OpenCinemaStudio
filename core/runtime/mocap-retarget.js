/**
 * explainer-video · core/runtime/mocap-retarget.js
 * Deterministic MediaPipe/BVH landmark smoothing (One-Euro filter), coordinate conversion,
 * and anatomical joint angle clamping so raw landmark captures never jitter or break rigs.
 */

export function clampJointEuler(rot = [0, 0, 0], limits = { x: [-1.4, 1.4], y: [-1.5, 1.5], z: [-1.1, 1.1] }) {
  const c = (v, r) => Math.max(r[0], Math.min(r[1], v));
  return [
    Number(c(rot[0], limits.x).toFixed(4)),
    Number(c(rot[1], limits.y).toFixed(4)),
    Number(c(rot[2], limits.z).toFixed(4)),
  ];
}

/**
 * Stateless deterministic One-Euro style smoothing over a sequence of samples [{ t, v: [x,y,z] }].
 */
export function smoothLandmarkTrack(samples = [], { minCutoff = 1.6, beta = 0.08 } = {}) {
  if (samples.length <= 1) return samples.slice();
  const alphaFor = (dt, cutoff) => {
    const r = 2 * Math.PI * cutoff * Math.max(1e-4, dt);
    return r / (r + 1);
  };
  const out = [{ t: samples[0].t, v: samples[0].v.slice() }];
  let prev = samples[0].v.slice();
  for (let i = 1; i < samples.length; i++) {
    const dt = Math.max(1e-3, samples[i].t - samples[i - 1].t);
    const cur = samples[i].v;
    const filtered = cur.map((val, k) => {
      const speed = Math.abs(val - prev[k]) / dt;
      const a = alphaFor(dt, minCutoff + beta * speed);
      return prev[k] + a * (val - prev[k]);
    });
    prev = filtered;
    out.push({ t: samples[i].t, v: filtered.map((x) => Number(x.toFixed(5))) });
  }
  return out;
}

/**
 * Convert MediaPipe normalized image coords (0..1, Y-down) into right-handed stage space (Y-up).
 */
export function convertMediaPipePoint(pt, { scale = 1.8, mirrorX = true } = {}) {
  return [
    Number((((mirrorX ? 0.5 - pt.x : pt.x - 0.5)) * scale).toFixed(4)),
    Number(((1.0 - pt.y) * scale).toFixed(4)),
    Number((-(pt.z || 0) * scale).toFixed(4)),
  ];
}
