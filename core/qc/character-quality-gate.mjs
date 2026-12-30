/**
 * explainer-video · core/qc/character-quality-gate.mjs
 * Objective rubric & sanity checks for V10 character shots (never inflates subjective scores).
 */
export const V10_QUALITY_WEIGHTS = Object.freeze({
  characterAppearance: 15,
  facialExpression: 10,
  lipSync: 10,
  naturalBodyMotion: 10,
  propInteraction: 10,
  environmentRealism: 10,
  lightingMaterials: 10,
  cinematicCamera: 10,
  audioClarity: 5,
  semanticCoverage: 10,
});

export function scoreV10Rubric(scores = {}) {
  let total = 0;
  let maxTotal = 0;
  const details = {};
  for (const [k, maxPts] of Object.entries(V10_QUALITY_WEIGHTS)) {
    const val = Math.max(0, Math.min(maxPts, Number(scores[k] ?? 0)));
    total += val;
    maxTotal += maxPts;
    details[k] = { score: val, max: maxPts, pct: Math.round((val / maxPts) * 100) };
  }
  return {
    total: Number(total.toFixed(1)),
    maxTotal,
    details,
    isSubjective: true,
    note: "Subjective visual quality scores must be grounded in actual inspected rendered frames.",
  };
}
