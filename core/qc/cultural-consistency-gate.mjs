/**
 * explainer-video · core/qc/cultural-consistency-gate.mjs
 * Prevents mismatched futuristic/Western props or outfits in rural/historical/mythological scenes!
 */
export function checkCulturalConsistency({ setting = "rural_india", cast = [] } = {}) {
  const issues = [];
  const forbiddenInRural = new Set(["tuxedo", "bow_tie", "top_hat", "futuristic_sunglasses", "headphones", "sci_fi_suit"]);
  for (const c of cast) {
    const items = [...(c.wardrobeTags || []), ...(c.accessories || [])].map((s) => String(s).toLowerCase());
    if (["rural_india", "historical", "mythology"].includes(setting)) {
      for (const it of items) {
        if (forbiddenInRural.has(it)) {
          issues.push(`culturally_inappropriate_item:${c.id}:${it}_in_${setting}`);
        }
      }
    }
  }
  return { gate: "cultural_consistency", ok: issues.length === 0, setting, issues };
}
