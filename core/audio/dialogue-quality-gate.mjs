/**
 * explainer-video · core/audio/dialogue-quality-gate.mjs
 * Objective script & subtitle pacing gate (catches long unbroken sentences,
 * missing pauses, leaked bracketed tags in display_text, and robotic uniform cadence).
 */
export function evaluateDialogueManifest(manifest = {}) {
  const reqs = manifest.requests || [];
  const issues = [];
  const warnings = [];
  const pauses = [];

  for (const r of reqs) {
    if (/\[[^\]]+\]/.test(r.display_text || "")) issues.push(`tag_leaked_in_display_text:${r.id}`);
    if ((r.subtitle_chunks || []).some((c) => c.length > 48)) warnings.push(`subtitle_chunk_long:${r.id}`);
    if ((r.display_text || "").length > 160) warnings.push(`very_long_monologue_line:${r.id}`);
    pauses.push(r.pause_after);
  }
  if (pauses.length >= 4 && new Set(pauses).size === 1) {
    warnings.push("uniform_robotic_pauses_detected");
  }
  return { ok: issues.length === 0, lineCount: reqs.length, issues, warnings, isSubjectiveNaturalnessChecked: false };
}
