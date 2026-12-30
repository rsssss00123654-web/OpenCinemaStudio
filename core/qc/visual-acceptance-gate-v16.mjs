/**
 * explainer-video · core/qc/visual-acceptance-gate-v16.mjs
 * Strict human-first artistic quality gate replacing technical-only pass claims.
 * Never fabricates subjective scores; never marks rejected procedural assets ready.
 */
export const DISQUALIFYING_DEFECTS_V16 = Object.freeze([
  "broken_anatomy",
  "floating_footwear",
  "severe_clothing_penetration",
  "plastic_skin_realism_requested",
  "incorrect_cultural_appearance",
  "identity_drift_across_shots",
  "empty_placeholder_environment",
  "heavy_render_noise",
  "unreadable_important_details",
]);

export function evaluateVisualAcceptanceV16({
  assetId = "unknown",
  generationSource = "procedural",
  detectedDefects = [],
  humanApproved = false,
  humanRejected = false,
  videoRequested = false,
} = {}) {
  const disqualifiers = detectedDefects.filter((d) => DISQUALIFYING_DEFECTS_V16.includes(d));
  let status = "HUMAN VISUAL APPROVAL REQUIRED";
  if (humanRejected || disqualifiers.length > 0) status = "VISUAL QUALITY REJECTED";
  else if (humanApproved) status = "VERIFIED";

  return {
    schemaVersion: "16.0.0",
    assetId,
    generationSource,
    status,
    disqualifyingDefects: disqualifiers,
    humanApproved: Boolean(humanApproved && !humanRejected && disqualifiers.length === 0),
    videoGenerationPermitted: Boolean(humanApproved && !humanRejected && disqualifiers.length === 0),
    blockedReason: videoRequested && (!humanApproved || humanRejected || disqualifiers.length > 0)
      ? "human_visual_approval_mandatory_before_video_generation"
      : null,
  };
}

export const V18_GATES = Object.freeze([
  "human_anatomy",
  "hand_correctness",
  "identity_continuity",
  "wardrobe_consistency",
  "expression_distinction",
  "requested_pose",
  "camera_angle_correctness",
  "environment_continuity",
  "photographic_quality",
  "multi_character_separation",
]);

export const V18_STATUSES = Object.freeze([
  "VERIFIED",
  "PARTIALLY_VERIFIED",
  "QUALITY_REJECTED",
  "HUMAN_APPROVAL_PENDING",
  "NOT_TESTED",
  "BLOCKED",
]);

export const DISQUALIFYING_DEFECTS_V18 = Object.freeze([
  ...DISQUALIFYING_DEFECTS_V16,
  "wooden_or_plastic_body",
  "wrong_limb_anatomy",
  "wrong_face_identity",
  "incorrect_walking_posture",
  "floating_feet",
  "duplicate_accessories",
  "double_bindi",
  "cross_character_identity_leakage",
  "repeated_neutral_expression",
  "mislabelled_front_as_side_profile",
]);

export function evaluateVisualAcceptanceV18({
  assetId = "unknown",
  generationSource = "sdxl_v18",
  gateStatuses = {}, // map of gate -> V18_STATUSES
  detectedDefects = [],
  humanApproved = false,
  humanRejected = false,
  videoRequested = false,
} = {}) {
  const disqualifiers = detectedDefects.filter((d) => DISQUALIFYING_DEFECTS_V18.includes(d));
  const normalizedGates = {};
  for (const g of V18_GATES) {
    const val = gateStatuses[g] || "NOT_TESTED";
    normalizedGates[g] = V18_STATUSES.includes(val) ? val : "NOT_TESTED";
  }
  const hasRejectedGate = Object.values(normalizedGates).includes("QUALITY_REJECTED");
  const hasBlockedGate = Object.values(normalizedGates).includes("BLOCKED");
  const hasPartialGate = Object.values(normalizedGates).includes("PARTIALLY_VERIFIED");

  let status = "HUMAN_APPROVAL_PENDING";
  if (humanRejected || disqualifiers.length > 0 || hasRejectedGate) status = "QUALITY_REJECTED";
  else if (hasBlockedGate) status = "BLOCKED";
  else if (humanApproved && !hasPartialGate) status = "VERIFIED";
  else if (hasPartialGate) status = "PARTIALLY_VERIFIED";

  const videoGenerationPermitted = status === "VERIFIED" && Boolean(humanApproved);
  return {
    schemaVersion: "18.0.0",
    assetId,
    generationSource,
    status,
    gates: normalizedGates,
    disqualifyingDefects: disqualifiers,
    humanApproved: Boolean(humanApproved && status === "VERIFIED"),
    videoGenerationPermitted,
    blockedReason: videoRequested && !videoGenerationPermitted
      ? `video_blocked_status_${status}`
      : null,
  };
}
