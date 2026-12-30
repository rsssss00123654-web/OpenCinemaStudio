/**
 * explainer-video · core/qc/interaction-validator.mjs
 * Validates hand-to-object contact gap, ownership handoff continuity, and foot grounding.
 */
export function validatePropInteraction(frames = [], { maxContactGapM = 0.08, maxFootSinkM = 0.02 } = {}) {
  const issues = [];
  let maxGap = 0;
  let sawBothContact = false;
  for (const f of frames) {
    if (f.owner === "both_contact") {
      sawBothContact = true;
      const g = Number(f.contactGapMeters ?? 99);
      if (g > maxGap) maxGap = g;
      if (g > maxContactGapM) issues.push(`excessive_contact_gap_t${f.t}:${g.toFixed(3)}m`);
    }
    if (typeof f.footY === "number" && f.footY < -maxFootSinkM) {
      issues.push(`foot_sink_t${f.t}:${f.footY.toFixed(3)}m`);
    }
  }
  return {
    ok: issues.length === 0 && (frames.some((f) => f.owner === "receiver") ? sawBothContact : true),
    sawBothContact,
    maxContactGapM: Number(maxGap.toFixed(4)),
    issues,
  };
}
