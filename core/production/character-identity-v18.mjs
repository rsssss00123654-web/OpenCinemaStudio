/**
 * explainer-video · core/production/character-identity-v18.mjs
 * Commercial-safe persistent character identity engine built strictly on
 * standard h94/IP-Adapter (ip-adapter-plus_sdxl_vit-h, OpenCLIP ViT-H/14, Apache-2.0).
 * NO InsightFace / buffalo_l / FaceID weights.
 * Separates face reference, wardrobe specification, and pose control so identity
 * NEVER accidentally locks framing, camera angle, or neutral expression.
 */
export const EXPERIMENTAL_IP_STRENGTHS_V18 = Object.freeze([0.25, 0.40, 0.55]);

export const RECOMMENDED_SHOT_IP_SCALE_V18 = Object.freeze({
  front_portrait: 0.42,
  three_quarter_portrait: 0.38,
  side_profile: 0.35,
  full_body_action: 0.32,
  seated_environmental: 0.32,
  emotion_shift_closeup: 0.36,
  regional_inpaint_face: 0.50,
  pure_scene_no_face: 0.0,
});

export function buildCharacterIdentityPlanV18({
  character,
  shotType = "front_portrait",
  overrideIpScale = null,
  regionalMaskBox = null, // [x0, y0, x1, y1] normalized or pixel
} = {}) {
  if (!character || !character.id) throw new Error("character.id is required");
  const scale = overrideIpScale !== null ? Number(overrideIpScale) : (RECOMMENDED_SHOT_IP_SCALE_V18[shotType] ?? 0.38);
  const clamped = Math.max(0, Math.min(0.85, Number(scale.toFixed(3))));
  return {
    schemaVersion: "18.0.0",
    characterId: character.id,
    displayName: character.name,
    conditioningEngine: "h94/IP-Adapter ip-adapter-plus_sdxl_vit-h (Apache-2.0, OpenCLIP ViT-H 1280-dim, NO InsightFace)",
    shotType,
    ipAdapterScale: clamped,
    referenceFacePath: character.references?.faceFront || character.referenceImage,
    referenceHairHeadMask: character.references?.headMaskBox || null,
    referenceWardrobeDescription: character.wardrobe?.summary || character.wardrobe,
    regionalMaskBox,
    warnings: clamped > 0.55 && shotType !== "regional_inpaint_face"
      ? ["high_ip_scale_may_lock_frontal_pose_and_suppress_expression"]
      : [],
  };
}
