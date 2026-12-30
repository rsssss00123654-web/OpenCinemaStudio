/**
 * explainer-video · core/production/scene-director-v23.mjs
 * Deterministic SceneGraph, physically defined 14-shot Camera Director,
 * reusable Human-Object Interaction constraints, and pre-GPU control-input validator.
 * Generic across genres, environments & objects (zero village-only hardcoding).
 */
export const CAMERA_SHOT_TYPES_V23 = Object.freeze({
  ECU:          { fovDeg: 22, subjectCoverage: 0.90, requireForegroundShoulder: false, requireFullBody: false },
  CU:           { fovDeg: 28, subjectCoverage: 0.72, requireForegroundShoulder: false, requireFullBody: false },
  MCU:          { fovDeg: 34, subjectCoverage: 0.56, requireForegroundShoulder: false, requireFullBody: false },
  MS:           { fovDeg: 38, subjectCoverage: 0.44, requireForegroundShoulder: false, requireFullBody: false },
  FS:           { fovDeg: 36, subjectCoverage: 0.78, requireForegroundShoulder: false, requireFullBody: true },
  WS:           { fovDeg: 52, subjectCoverage: 0.30, requireForegroundShoulder: false, requireFullBody: false },
  TWO_SHOT:     { fovDeg: 36, subjectCoverage: 0.65, requireForegroundShoulder: false, requireFullBody: false, minVisibleCharacters: 2 },
  OTS:          { fovDeg: 40, subjectCoverage: 0.58, requireForegroundShoulder: true,  requireFullBody: false, foregroundLayer: "actor_a_blurred_shoulder" },
  REV_OTS:      { fovDeg: 40, subjectCoverage: 0.58, requireForegroundShoulder: true,  requireFullBody: false, foregroundLayer: "actor_b_blurred_shoulder" },
  SIDE_PROFILE: { fovDeg: 34, subjectCoverage: 0.62, requireForegroundShoulder: false, requireFullBody: false, requiredYawDegAbsMin: 75 },
  LOW_ANGLE:    { fovDeg: 44, subjectCoverage: 0.68, camPitchDeg: 18 },
  HIGH_ANGLE:   { fovDeg: 44, subjectCoverage: 0.58, camPitchDeg: -22 },
  ESTABLISHING: { fovDeg: 58, subjectCoverage: 0.20, requireForegroundShoulder: false, requireFullBody: false },
  TRACKING:     { fovDeg: 38, subjectCoverage: 0.55, requireForegroundShoulder: false, requireFullBody: true },
});

export const INTERACTION_OBJECTS_V23 = Object.freeze({
  chair:   { seatHeightM: 0.45, depthM: 0.44, type: "seated", contactPoints: ["pelvis_on_seat", "feet_on_floor", "back_near_backrest"] },
  bench:   { seatHeightM: 0.44, depthM: 0.42, type: "seated", contactPoints: ["pelvis_on_seat", "feet_on_floor"] },
  charpai: { seatHeightM: 0.44, depthM: 0.92, type: "seated", contactPoints: ["pelvis_on_woven_seat", "feet_on_ground", "hands_on_knees_or_rail"] },
  bed:     { seatHeightM: 0.50, depthM: 1.90, type: "seated_or_reclined", contactPoints: ["pelvis_on_edge", "feet_on_floor"] },
  table:   { topHeightM: 0.75,  type: "supported", contactPoints: ["forearms_or_object_on_top"] },
  door:    { heightM: 2.04,     type: "aperture", contactPoints: ["hand_on_handle_or_frame"] },
  cup:     { heightM: 0.09,     type: "handheld", contactPoints: ["fingers_wrapped_around_cup_or_handle"] },
  bag:     { heightM: 0.35,     type: "handheld_or_strap", contactPoints: ["strap_on_shoulder_or_handle_in_hand"] },
});

export function validateShotControlInputsV23({ shotSpec, width, height, poseData = null, masks = [] } = {}) {
  const issues = [];
  if (!shotSpec || !CAMERA_SHOT_TYPES_V23[shotSpec.shotType]) {
    issues.push("CONTROL_INPUT_INVALID:unknown_shot_type");
  }
  if (!width || !height || width % 8 !== 0 || height % 8 !== 0) {
    issues.push("CONTROL_INPUT_INVALID:dimensions_not_multiple_of_8");
  }
  const spec = CAMERA_SHOT_TYPES_V23[shotSpec?.shotType] || {};
  if (spec.requireFullBody && !poseData && !shotSpec.nativeMultiRefMode) {
    issues.push("CONTROL_INPUT_INVALID:missing_pose_for_full_body");
  }
  if (spec.requireForegroundShoulder && !shotSpec.foregroundLayerDescription && !shotSpec.hasForegroundActor) {
    issues.push("CAMERA_MISMATCH:ots_missing_foreground_shoulder_definition");
  }
  for (const m of masks) {
    if (!m || m.coveragePct <= 0 || m.coveragePct >= 99.5) {
      issues.push(`CONTROL_INPUT_INVALID:degenerate_mask_${m?.id || "unnamed"}`);
    }
    if (m?.polarity && m.polarity !== "white_edit_black_keep") {
      issues.push(`CONTROL_INPUT_INVALID:unexpected_mask_polarity_${m.id}`);
    }
  }
  return { ok: issues.length === 0, issues, shotType: shotSpec?.shotType || null };
}
