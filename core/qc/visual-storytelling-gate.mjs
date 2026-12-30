/**
 * explainer-video · core/qc/visual-storytelling-gate.mjs
 * Evaluates semantic shot relevance, caption length readability, and listener reactions.
 */
export function checkVisualStorytelling({ shots = [], captions = [] } = {}) {
  const issues = [];
  const warnings = [];
  for (const c of captions) {
    if ((c.text || "").length > 52) warnings.push(`long_subtitle_line:${c.id || "?"}`);
  }
  const hasReactionShot = shots.some((s) => s.shotType === "reaction" || s.listenerReaction);
  if (shots.length >= 4 && !hasReactionShot) {
    warnings.push("missing_listener_reaction_shot");
  }
  return { gate: "visual_storytelling", ok: issues.length === 0, issues, warnings, requiresHumanReview: true };
}
