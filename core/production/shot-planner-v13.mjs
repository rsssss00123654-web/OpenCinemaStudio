/**
 * explainer-video · core/production/shot-planner-v13.mjs & continuity-manager.mjs
 * Semantic shot planning + spatial/costume/prop/180-degree continuity enforcement.
 */
export function planSemanticShotSequence(beats = [], { aspect = "16:9" } = {}) {
  const shotTypes = ["establishing", "medium", "ots_left", "closeup", "insert", "reaction", "ots_right", "wide"];
  return beats.map((b, i) => ({
    id: `shot_${String(i + 1).padStart(2, "0")}_${b.id || b.name || "beat"}`,
    beat: b.name || b.id,
    speaker: b.speaker || null,
    listener: b.listener || null,
    requiredObjects: b.requiredObjects || [],
    shotType: b.requiredObjects?.length && i % 3 === 1 ? "insert" : shotTypes[i % shotTypes.length],
    axisSide: 1, // maintain 180-degree line by default
    aspect,
    cameraPurpose: b.cameraPurpose || (b.speaker ? "show_speaker_and_emotion" : "establish_context"),
  }));
}
