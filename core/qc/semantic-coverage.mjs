/**
 * explainer-video · core/qc/semantic-coverage.mjs
 * Validates that every spoken dialogue/narration clause maps to an active visible object,
 * character action, or facial reaction at the matching timestamp!
 */
export function validateSemanticCoverage({ clauses = [], visualEvents = [] } = {}) {
  const covered = [];
  const uncovered = [];
  for (const c of clauses) {
    const start = Number(c.start ?? 0);
    const end = Number(c.end ?? start + 0.5);
    const required = c.requiredConcepts || [];
    const active = visualEvents.filter((e) => Number(e.end ?? 9999) > start && Number(e.start ?? 0) < end);
    const presentSet = new Set(active.flatMap((e) => e.concepts || []));
    const missing = required.filter((r) => !presentSet.has(r));
    if (missing.length === 0) covered.push({ id: c.id, concepts: required });
    else uncovered.push({ id: c.id, text: c.text || "", missing });
  }
  const ratio = clauses.length > 0 ? covered.length / clauses.length : 1;
  return {
    ok: uncovered.length === 0,
    clauseCount: clauses.length,
    coveredCount: covered.length,
    coverageRatio: Number(ratio.toFixed(3)),
    uncovered,
  };
}
