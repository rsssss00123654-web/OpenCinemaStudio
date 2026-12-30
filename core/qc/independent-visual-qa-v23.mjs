/**
 * explainer-video · core/qc/independent-visual-qa-v23.mjs
 * Independent QA engine with strict hard-rejection rules, explicit failure codes,
 * calibrated metric status separation (never fabricates scores!), and
 * diagnosis-driven bounded repair routing (default max 2 repairs + 1 backend fallback).
 */
export const QA_FAILURE_CODES_V23 = Object.freeze([
  "IDENTITY_SWAP",
  "IDENTITY_DRIFT",
  "WARDROBE_DRIFT",
  "POSE_MISMATCH",
  "ANATOMY_INVALID",
  "CAMERA_MISMATCH",
  "OBJECT_PENETRATION",
  "CONTACT_FAILURE",
  "OCCLUSION_FAILURE",
  "REFERENCE_BLEED",
  "CONTROL_INPUT_INVALID",
  "QA_UNAVAILABLE",
]);

export const REPAIR_STRATEGY_BY_CODE_V23 = Object.freeze({
  IDENTITY_DRIFT:        "improve_reference_conditioning_or_isolate_head_region",
  IDENTITY_SWAP:         "regenerate_full_character_regions_with_separate_masks_no_face_only_swap",
  WARDROBE_DRIFT:        "regenerate_full_character_body_and_garment_region_with_wardrobe_ref",
  POSE_MISMATCH:         "correct_3d_skeleton_or_structural_control_before_regen",
  CAMERA_MISMATCH:       "correct_camera_layout_and_explicit_foreground_shoulder_geometry",
  CONTACT_FAILURE:       "correct_3d_seat_or_ground_contact_and_prop_occlusion",
  REFERENCE_BLEED:       "switch_to_native_multi_reference_or_strict_regional_masks",
  ANATOMY_INVALID:       "regenerate_affected_full_body_region_with_validated_pose",
  OBJECT_PENETRATION:    "separate_foreground_prop_mask_and_body_depth_order",
  OCCLUSION_FAILURE:     "enforce_front_to_back_depth_compositing",
  CONTROL_INPUT_INVALID: "abort_gpu_submission_and_fix_control_asset",
  QA_UNAVAILABLE:        "mark_unavailable_never_auto_pass",
});

export function evaluateIndependentQaV23({
  shotId = "unknown",
  metrics = {}, // e.g., { dinov2IdentityCosine: { status: "METRIC_PASSED", value: 0.72 } }
  failureCodes = [],
  humanApproved = false,
  humanRejected = false,
  attemptNumber = 1,
  maxRepairs = 2,
} = {}) {
  const validFailures = failureCodes.filter((c) => QA_FAILURE_CODES_V23.includes(c));
  const metricValues = Object.values(metrics);
  const anyUnavailable = metricValues.some((m) => m?.status === "METRIC_UNAVAILABLE");
  const anyFailed = metricValues.some((m) => m?.status === "METRIC_FAILED") || validFailures.length > 0;

  let status = "HUMAN_REVIEW_REQUIRED";
  if (humanRejected || anyFailed) status = "FAILED";
  else if (anyUnavailable) status = "QA_UNAVAILABLE";
  else if (humanApproved) status = "APPROVED";

  const repairPlan = validFailures.map((code) => ({
    code,
    action: REPAIR_STRATEGY_BY_CODE_V23[code],
  }));
  const retriesRemaining = Math.max(0, maxRepairs - (attemptNumber - 1));
  return {
    schemaVersion: "23.0.0",
    shotId,
    status,
    failureCodes: validFailures,
    metrics,
    repairPlan,
    retriesRemaining,
    allowBackendFallback: status === "FAILED" && retriesRemaining === 0,
    passDownstream: status === "APPROVED",
    note: "A missing detector result NEVER auto-passes. Zero numeric scores fabricated.",
  };
}
