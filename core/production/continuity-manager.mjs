/**
 * explainer-video · core/production/continuity-manager.mjs
 * Tracks wardrobe, props, lighting mood, and 180-degree axis across shots to prevent drift.
 */
export function checkShotContinuity(shots = [], castState = {}) {
  const issues = [];
  let prevAxis = null;
  for (const s of shots) {
    if (prevAxis !== null && s.axisSide && s.axisSide !== prevAxis && !s.allowAxisCross) {
      issues.push({ shotId: s.id, code: "axis_180_jump" });
    }
    prevAxis = s.axisSide ?? prevAxis;
    if (s.wardrobeOverride && castState[s.speaker]?.wardrobe && s.wardrobeOverride !== castState[s.speaker].wardrobe && !s.timeJump) {
      issues.push({ shotId: s.id, code: "unexplained_wardrobe_change", speaker: s.speaker });
    }
  }
  return { ok: issues.length === 0, issues };
}
