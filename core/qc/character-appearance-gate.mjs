/**
 * explainer-video · core/qc/character-appearance-gate.mjs
 * Checks character style consistency, morph capability, and blocks obscured faces.
 */
export function checkCharacterAppearance(cast = []) {
  const issues = [];
  const warnings = [];
  const styles = new Set();
  for (const c of cast) {
    if (c.artStyle) styles.add(c.artStyle);
    if (c.obscuresEyes && c.emotionCritical) {
      issues.push(`obscured_face_accessories:${c.id}`);
    }
    if (typeof c.morphCount === "number" && c.morphCount < 10 && c.requiresFullEmotion) {
      warnings.push(`limited_facial_morphs:${c.id}:${c.morphCount}`);
    }
    if (c.clothingPenetrationDetected) {
      issues.push(`clothing_penetration:${c.id}`);
    }
  }
  if (styles.size > 1) {
    issues.push(`inconsistent_art_styles:${[...styles].join(",")}`);
  }
  return { gate: "character_appearance", ok: issues.length === 0, issues, warnings, requiresVisualInspection: true };
}
