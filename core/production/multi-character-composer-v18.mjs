/**
 * explainer-video · core/production/multi-character-composer-v18.mjs
 * Staged two-character composition planner preventing identity leakage,
 * duplicate faces, merged hands, and accidental third characters.
 */
export function buildTwoCharacterPlanV18({
  leftCharacter,
  rightCharacter,
  width = 1216,
  height = 832,
  leftBox = [0.22, 0.12, 0.44, 0.50],  // normalized [x0, y0, x1, y1] head/face region
  rightBox = [0.56, 0.18, 0.78, 0.56],
} = {}) {
  const toPx = (b) => [Math.round(b[0] * width), Math.round(b[1] * height), Math.round(b[2] * width), Math.round(b[3] * height)];
  const lPx = toPx(leftBox), rPx = toPx(rightBox);
  const overlapX = Math.max(0, Math.min(lPx[2], rPx[2]) - Math.max(lPx[0], rPx[0]));
  const overlapY = Math.max(0, Math.min(lPx[3], rPx[3]) - Math.max(lPx[1], rPx[1]));
  const gapPx = Math.max(0, rPx[0] - lPx[2]);
  const heightRatio = (leftCharacter?.bodyProportions?.heightCm || 170) / (rightCharacter?.bodyProportions?.heightCm || 160);

  const issues = [];
  if (overlapX > 0 && overlapY > 0) issues.push("regional_identity_masks_overlap");
  if (gapPx < Math.round(width * 0.05)) issues.push("insufficient_personal_space_separation");

  return {
    schemaVersion: "18.0.0",
    width,
    height,
    relativeHeightRatio: Number(heightRatio.toFixed(3)),
    gapBetweenRegionsPx: gapPx,
    leftRegion: { characterId: leftCharacter?.id, boxNorm: leftBox, boxPx: lPx, faceFeatherPx: 14 },
    rightRegion: { characterId: rightCharacter?.id, boxNorm: rightBox, boxPx: rPx, faceFeatherPx: 14 },
    stages: [
      "1_generate_anatomical_base_via_xinsir_openpose_dual_skeleton_no_ip",
      "2_masked_inpaint_left_head_region_with_character_a_ip_adapter",
      "3_masked_inpaint_right_head_region_with_character_b_ip_adapter",
      "4_optional_local_repair_hands_or_accessories",
      "5_human_visual_separation_and_identity_gate",
    ],
    ok: issues.length === 0,
    issues,
  };
}
