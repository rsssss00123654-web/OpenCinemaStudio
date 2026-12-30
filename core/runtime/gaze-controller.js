/**
 * explainer-video · core/runtime/gaze-controller.js
 * Deterministic eye-contact, gaze direction & subtle micro-saccade generator.
 * Pure function of `t` and `seed` — zero Math.random() / Date.now().
 */

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function hash01(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/**
 * Compute natural gaze yaw/pitch (radians) + eye UV offsets (-1..1).
 * Includes smooth micro-saccades every ~1.4-2.8s to avoid robotic staring!
 */
export function evaluateGaze({
  headPos = [0, 1.55, 0],
  targetPos = [0, 1.55, 2.0],
  t = 0,
  seed = 17,
  saccadeAmp = 0.06,
  maxYaw = 0.72,
  maxPitch = 0.38,
} = {}) {
  const dx = targetPos[0] - headPos[0];
  const dy = targetPos[1] - headPos[1];
  const dz = targetPos[2] - headPos[2];
  const horiz = Math.max(1e-4, Math.hypot(dx, dz));

  const rawYaw = Math.atan2(dx, dz);
  const rawPitch = Math.atan2(-dy, horiz);

  // Subtle deterministic saccadic flicks
  const slot = Math.floor(t / 1.9);
  const phase = (t % 1.9) / 1.9;
  const sEnv = phase < 0.1 ? phase / 0.1 : 1.0;
  const sx = (hash01(slot * 3.1 + seed) * 2 - 1) * saccadeAmp * sEnv;
  const sy = (hash01(slot * 7.7 + seed + 19) * 2 - 1) * saccadeAmp * 0.65 * sEnv;

  const yaw = clamp(rawYaw + sx, -maxYaw, maxYaw);
  const pitch = clamp(rawPitch + sy, -maxPitch, maxPitch);

  return {
    yaw: Number(yaw.toFixed(4)),
    pitch: Number(pitch.toFixed(4)),
    eyeX: Number(clamp((rawYaw + sx) / 0.45, -1, 1).toFixed(4)),
    eyeY: Number(clamp((rawPitch + sy) / 0.32, -1, 1).toFixed(4)),
  };
}
