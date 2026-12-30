/**
 * Universal Hybrid AI Studio V24.1 — Intelligent Screen Composition Engine
 * Pure math (Node-testable) + Three.js 3D bounding-box projection + debug overlay drawer.
 */

export const SAFE_ZONE_PROFILES = Object.freeze({
  youtube_shorts_9x16: { width: 1080, height: 1920, top: 130, bottom: 260, left: 56, right: 110 },
  instagram_reels_9x16: { width: 1080, height: 1920, top: 140, bottom: 290, left: 54, right: 112 },
  youtube_16x9: { width: 1920, height: 1080, top: 64, bottom: 110, left: 80, right: 80 },
  square_1x1: { width: 1080, height: 1080, top: 72, bottom: 110, left: 64, right: 64 },
});

export function boxesOverlap(a, b) {
  return !(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y);
}

export function detectCollisions(namedBoxes = []) {
  const collisions = [];
  for (let i = 0; i < namedBoxes.length; i++) {
    for (let j = i + 1; j < namedBoxes.length; j++) {
      const A = namedBoxes[i], B = namedBoxes[j];
      if (boxesOverlap(A, B)) {
        const ix = Math.max(0, Math.min(A.x + A.w, B.x + B.w) - Math.max(A.x, B.x));
        const iy = Math.max(0, Math.min(A.y + A.h, B.y + B.h) - Math.max(A.y, B.y));
        collisions.push({ a: A.name, b: B.name, overlapPx2: Math.round(ix * iy) });
      }
    }
  }
  return collisions;
}

export function evaluateComposition(subjectBox, uiBoxes = [], profileKey = "youtube_shorts_9x16", { occupancyRange = [0.16, 0.78] } = {}) {
  const prof = typeof profileKey === "string" ? (SAFE_ZONE_PROFILES[profileKey] || SAFE_ZONE_PROFILES.youtube_shorts_9x16) : profileKey;
  const frameArea = prof.width * prof.height;
  const subjArea = Math.max(0, subjectBox.w) * Math.max(0, subjectBox.h);
  const occupancy = Number((subjArea / frameArea).toFixed(4));
  const clipped =
    subjectBox.x < 0 ||
    subjectBox.y < 0 ||
    subjectBox.x + subjectBox.w > prof.width ||
    subjectBox.y + subjectBox.h > prof.height;

  const safeViolations = [];
  for (const b of uiBoxes) {
    if (b.x < prof.left || b.y < prof.top || b.x + b.w > prof.width - prof.right || b.y + b.h > prof.height - prof.bottom) {
      safeViolations.push({ name: b.name, box: b });
    }
  }
  const collisions = detectCollisions(uiBoxes);
  const tooSmall = occupancy < occupancyRange[0];
  const tooCrowded = occupancy > occupancyRange[1];
  return {
    ok: !clipped && !tooSmall && !tooCrowded && collisions.length === 0 && safeViolations.length === 0,
    occupancy,
    negativeSpace: Number((1 - occupancy).toFixed(4)),
    clipped,
    tooSmall,
    tooCrowded,
    collisions,
    safeViolations,
    profile: prof,
  };
}

export function projectThreeBounds(object3D, camera, width, height, THREE) {
  object3D.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(object3D);
  const corners = [
    new THREE.Vector3(box.min.x, box.min.y, box.min.z),
    new THREE.Vector3(box.min.x, box.min.y, box.max.z),
    new THREE.Vector3(box.min.x, box.max.y, box.min.z),
    new THREE.Vector3(box.min.x, box.max.y, box.max.z),
    new THREE.Vector3(box.max.x, box.min.y, box.min.z),
    new THREE.Vector3(box.max.x, box.min.y, box.max.z),
    new THREE.Vector3(box.max.x, box.max.y, box.min.z),
    new THREE.Vector3(box.max.x, box.max.y, box.max.z),
  ];
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const c of corners) {
    c.project(camera);
    const sx = (c.x * 0.5 + 0.5) * width;
    const sy = (-c.y * 0.5 + 0.5) * height;
    minX = Math.min(minX, sx); minY = Math.min(minY, sy);
    maxX = Math.max(maxX, sx); maxY = Math.max(maxY, sy);
  }
  return { x: Math.round(minX), y: Math.round(minY), w: Math.round(maxX - minX), h: Math.round(maxY - minY) };
}

/**
 * Debug-only overlay — MUST NEVER be drawn in final exported MP4s!
 */
export function drawCompositionDebugOverlay(ctx, report, subjectBox, uiBoxes = []) {
  const p = report.profile;
  ctx.save();
  ctx.strokeStyle = "rgba(0, 255, 160, 0.7)";
  ctx.lineWidth = 3;
  ctx.setLineDash([12, 8]);
  ctx.strokeRect(p.left, p.top, p.width - p.left - p.right, p.height - p.top - p.bottom);
  ctx.setLineDash([]);
  ctx.strokeStyle = report.clipped ? "rgba(255,80,80,0.9)" : "rgba(80,190,255,0.9)";
  ctx.strokeRect(subjectBox.x, subjectBox.y, subjectBox.w, subjectBox.h);
  ctx.strokeStyle = "rgba(255,210,80,0.85)";
  for (const b of uiBoxes) ctx.strokeRect(b.x, b.y, b.w, b.h);
  ctx.restore();
}
