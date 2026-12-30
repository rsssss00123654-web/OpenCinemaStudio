/**
 * explainer-video · core/runtime/ik-system.js
 * Deterministic analytical 2-bone arm/leg IK solver with joint limits
 * (no external dependencies; pure math so Node tests & Three.js both work cleanly).
 */

function vSub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function vAdd(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
function vScale(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
function vLen(a) { return Math.hypot(a[0], a[1], a[2]); }
function vNorm(a) { const l = Math.max(1e-6, vLen(a)); return [a[0] / l, a[1] / l, a[2] / l]; }
function vDot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function vCross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

/**
 * Solve exact 2-bone IK triangle (shoulder/hip -> elbow/knee -> wrist/ankle).
 * Returns world positions { root, mid, end, reached, dist, shoulderAngle, bendAngle }.
 */
export function solveTwoBoneIK({
  root = [0, 1.4, 0],
  target = [0.25, 1.1, 0.35],
  pole = [0, 0, -1],
  lenA = 0.28,
  lenB = 0.27,
  minBendRad = 0.04,
} = {}) {
  const diff = vSub(target, root);
  const rawDist = vLen(diff);
  const maxReach = Math.min((lenA + lenB) * 0.998, Math.sqrt(lenA * lenA + lenB * lenB - 2 * lenA * lenB * Math.cos(Math.PI - minBendRad)));
  const minReach = Math.abs(lenA - lenB) + 0.02;
  const d = clamp(rawDist, minReach, maxReach);
  const dir = vNorm(diff);

  // Law of cosines for shoulder angle & interior bend angle
  const cosA = clamp((lenA * lenA + d * d - lenB * lenB) / (2 * lenA * d), -1, 1);
  const cosB = clamp((lenA * lenA + lenB * lenB - d * d) / (2 * lenA * lenB), -1, 1);
  const shoulderAngle = Math.acos(cosA);
  const bendAngle = Math.PI - Math.acos(cosB);

  // Build orthonormal frame aligned with dir & pole hint
  const poleProj = vSub(pole, vScale(dir, vDot(pole, dir)));
  const ortho = vLen(poleProj) > 1e-4 ? vNorm(poleProj) : vNorm(vCross(dir, [0, 1, 0]));
  const mid = vAdd(root, vAdd(vScale(dir, Math.cos(shoulderAngle) * lenA), vScale(ortho, Math.sin(shoulderAngle) * lenA)));
  const end = vAdd(root, vScale(dir, d));

  return {
    root,
    mid,
    end,
    reached: rawDist <= maxReach + 0.002,
    clampedDist: Number(d.toFixed(4)),
    shoulderAngle: Number(shoulderAngle.toFixed(4)),
    bendAngle: Number(bendAngle.toFixed(4)),
  };
}
