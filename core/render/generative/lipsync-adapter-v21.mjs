/**
 * explainer-video · core/render/generative/lipsync-adapter-v21.mjs
 * Capability-aware lip-sync adapter interface supporting:
 *   - mpfb2_3d_viseme (existing offline 3D character rig + Hindi visemes)
 *   - musetalk_1_5 (primary future photorealistic MIT lip-sync candidate — NOT installed)
 *   - sadtalker (legacy limited talking-head fallback — NOT installed)
 * Strictly blocks live video synthesis & InsightFace dependencies.
 */
export const LIPSYNC_BACKENDS_V21 = Object.freeze({
  mpfb2_3d_viseme: {
    id: "mpfb2_3d_viseme",
    capabilities: ["3d_character_lipsync", "single_speaker", "multi_speaker_isolated", "profile_supported"],
    codeLicense: "MIT (local engine)",
    weightsLicense: "CC0 / MPFB2 assets",
    usesInsightFace: false,
    installed: true,
    liveVideoEnabled: false,
    status: "STATIC_ONLY_VERIFIED",
  },
  musetalk_1_5: {
    id: "musetalk_1_5",
    capabilities: ["photorealistic_face_lipsync", "single_speaker", "mouth_region_only_composite", "listener_preserved"],
    codeLicense: "MIT",
    weightsLicense: "MIT / commercial-permitted (third-party deps Whisper/DWPose/SD-VAE carry own terms; review HDTF terms)",
    usesInsightFace: false, // avoid optional InsightFace forks!
    installed: false,
    liveVideoEnabled: false,
    status: "BLOCKED_PENDING_APPROVAL",
    estimatedVramGb: "8-12",
    profileAngleLimitation: "Best on frontal to ±35° faces; strict 90° profile quality degraded.",
  },
  sadtalker: {
    id: "sadtalker",
    capabilities: ["photorealistic_face_lipsync", "single_speaker"],
    codeLicense: "Apache-2.0",
    weightsLicense: "Third-party research checkpoints (~3.0 GiB total); verify commercial rights per dependency",
    usesInsightFace: false,
    installed: false,
    liveVideoEnabled: false,
    status: "DEFERRED_LEGACY_FALLBACK",
  },
});

export function planLipsyncShotV21({
  backendId = "musetalk_1_5",
  speakerBox = null,
  listenerBox = null,
  headYawDeg = 0,
  explicitHumanApproval = false,
} = {}) {
  const b = LIPSYNC_BACKENDS_V21[backendId];
  if (!b) return { ok: false, error: `unknown_lipsync_backend:${backendId}` };
  const warnings = [];
  if (Math.abs(headYawDeg) > 45 && backendId === "musetalk_1_5") warnings.push("profile_angle_exceeds_optimal_range");
  if (listenerBox && !b.capabilities.includes("listener_preserved")) warnings.push("listener_mouth_preservation_not_guaranteed");
  const permitted = Boolean(explicitHumanApproval && b.installed && b.liveVideoEnabled);
  return {
    schemaVersion: "21.0.0",
    ok: permitted,
    blockedReason: permitted ? null : "lipsync_video_disabled_pending_human_approval",
    backendId,
    speakerRegionOnly: true,
    preserveListenerMouth: Boolean(listenerBox),
    speakerBox,
    listenerBox,
    warnings,
  };
}
