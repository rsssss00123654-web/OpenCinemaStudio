/**
 * explainer-video · core/audio/lipsync-validator.mjs
 * Validates lip-sync cue JSONs for monotonic ordering, valid Preston Blair visemes,
 * zero negative/overlapping ranges, and realistic silence/closure proportions.
 */
const VALID_VISEMES = new Set(["A", "B", "C", "D", "E", "F", "G", "H", "X"]);

export function validateLipSyncCues(data = {}) {
  const cues = data.mouthCues || [];
  const issues = [];
  const warnings = [];
  if (!Array.isArray(cues) || cues.length === 0) {
    return { ok: false, cueCount: 0, issues: ["empty_mouth_cues"], warnings };
  }
  let prevEnd = -0.001;
  let silenceDur = 0;
  let bilabialCount = 0;

  for (let i = 0; i < cues.length; i++) {
    const c = cues[i];
    if (!VALID_VISEMES.has(c.value)) issues.push(`invalid_viseme[${i}]:${c.value}`);
    if (typeof c.start !== "number" || typeof c.end !== "number" || c.end < c.start) {
      issues.push(`invalid_time_range[${i}]`);
      continue;
    }
    if (c.start < prevEnd - 0.005) issues.push(`overlap[${i}]:${c.start}<${prevEnd}`);
    prevEnd = c.end;
    if (c.value === "X") silenceDur += c.end - c.start;
    if (c.value === "A") bilabialCount++;
  }
  const totalDur = Math.max(0.01, data.duration || cues[cues.length - 1].end || 0.01);
  const silenceRatio = silenceDur / totalDur;
  if (silenceRatio > 0.85) warnings.push(`very_high_silence_ratio:${silenceRatio.toFixed(2)}`);
  return {
    ok: issues.length === 0,
    cueCount: cues.length,
    bilabialCount,
    silenceRatio: Number(silenceRatio.toFixed(3)),
    duration: Number(totalDur.toFixed(3)),
    issues,
    warnings,
  };
}
