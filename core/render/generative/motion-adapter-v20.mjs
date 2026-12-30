/**
 * explainer-video · core/render/generative/motion-adapter-v20.mjs
 * Backend-neutral V20 Image-to-Video adapter interface & intelligent motion router.
 * Live video generation is STRICTLY DISABLED until explicit human approval & model download.
 */
export const MOTION_PROFILES_V20 = Object.freeze({
  FAST:      { steps: 4,  resolution: "512x320", maxFrames: 25, nativeFps: 24, description: "Preview motion timing only" },
  BALANCED:  { steps: 8,  resolution: "768x512", maxFrames: 65, nativeFps: 24, description: "Quality-first default on Tesla T4 (distilled)" },
  CINEMATIC: { steps: 12, resolution: "768x512", maxFrames: 97, nativeFps: 24, description: "Selective hero shots only (higher VRAM/time)" },
});

export const MOTION_BACKENDS_V20 = Object.freeze({
  ltx_video_2b_distilled: {
    id: "ltx_video_2b_distilled",
    role: "PRIMARY_LIGHTWEIGHT_CANDIDATE",
    supportsI2V: true,
    supportsEndFrame: true,
    license: "LTX-Video OpenRAIL-M (review Hugging Face LICENSE file before redistribution)",
    checkpointGb: 4.16, // ltxv-2b-0.9.8-distilled-fp8.safetensors (4.155 GiB); fp16 = 5.905 GiB
    installed: false,
    liveExecutionEnabled: false,
    status: "BLOCKED_PENDING_DOWNLOAD_AND_APPROVAL",
    frameRule: "8n+1 (e.g., 25, 41, 65, 97)",
  },
  wan_2_2_ti2v_5b: {
    id: "wan_2_2_ti2v_5b",
    role: "OPTIONAL_HEAVY_CANDIDATE",
    supportsI2V: true,
    supportsEndFrame: false,
    license: "Apache-2.0",
    checkpointGb: 20.0, // >16 GiB T4 FP16 -> needs aggressive offload / FP8 / 24GB GPU
    installed: false,
    liveExecutionEnabled: false,
    status: "BLOCKED_EXCEEDS_T4_FP16_HEADROOM",
  },
  hunyuan_video_1_5: {
    id: "hunyuan_video_1_5",
    role: "OPTIONAL_HEAVY_CANDIDATE",
    supportsI2V: true,
    supportsEndFrame: false,
    license: "Tencent Hunyuan Community License Agreement",
    checkpointGb: 16.6,
    installed: false,
    liveExecutionEnabled: false,
    status: "BLOCKED_COMMUNITY_LICENSE_AND_VRAM",
  },
  camera_25d_deterministic: {
    id: "camera_25d_deterministic",
    role: "DETERMINISTIC_NON_GENERATIVE",
    supportsI2V: false,
    supportsEndFrame: false,
    license: "MIT (local engine)",
    checkpointGb: 0.0,
    installed: true,
    liveExecutionEnabled: false, // gated during no-video authorization phase
    status: "STATIC_ONLY_VERIFIED",
  },
});

export function routeMotionShotV20({ shotType = "static_establishing" } = {}) {
  const map = {
    static_establishing: { engine: "camera_25d_deterministic", label: "Controlled deterministic camera move (NOT generative human motion)" },
    product_photo:       { engine: "camera_25d_deterministic", label: "Deterministic pan/orbit/parallax" },
    diagram:             { engine: "threejs_or_motion_canvas", label: "Deterministic 3D/vector educational animation" },
    physical_demo:       { engine: "threejs_or_blender",       label: "Accurate 3D physics/geometry animation" },
    human_walking:       { engine: "ltx_video_2b_distilled",   label: "Approved I2V model (do NOT substitute parallax for gait!)" },
    human_acting:        { engine: "ltx_video_2b_distilled",   label: "Approved I2V model" },
    dialogue_closeup:    { engine: "musetalk_1_5_or_mpfb2",    label: "Dialogue lip-sync & facial acting backend" },
    complex_cinema:      { engine: "ltx_video_2b_distilled",   label: "Selective approved video diffusion" },
  };
  return map[shotType] || map.static_establishing;
}

export function createMotionJobRequestV20({
  backendId = "ltx_video_2b_distilled",
  profile = "BALANCED",
  startImagePath,
  endImagePath = null,
  cameraMotion = "subtle_push_in",
  characterMotion = "",
  frameCount = 49,
  seed = 42,
  explicitHumanApproval = false,
} = {}) {
  const b = MOTION_BACKENDS_V20[backendId];
  if (!b) return { ok: false, error: `unknown_motion_backend:${backendId}`, silentFallback: false };
  if (endImagePath && !b.supportsEndFrame) {
    return { ok: false, error: `end_frame_conditioning_unsupported_by_${backendId}`, silentFallback: false };
  }
  const p = MOTION_PROFILES_V20[profile] || MOTION_PROFILES_V20.BALANCED;
  const clampedFrames = Math.min(Number(frameCount || p.maxFrames), p.maxFrames);
  const permitted = Boolean(explicitHumanApproval && b.installed && b.liveExecutionEnabled);
  return {
    schemaVersion: "20.0.0",
    ok: permitted,
    blockedReason: permitted ? null : "live_i2v_disabled_pending_human_approval_and_download_plan",
    backendId,
    profile,
    startImagePath,
    endImagePath,
    cameraMotion,
    characterMotion,
    resolution: p.resolution,
    nativeFps: p.nativeFps,
    steps: p.steps,
    frameCount: clampedFrames,
    seed,
    silentFallback: false,
    generativeHumanAnimation: backendId !== "camera_25d_deterministic",
  };
}

// ============================================================================
// V24 Extension: Cinematic Motion Prompt Compiler & LTX-Video 0.9.8 Distilled Spec
// Preserves all existing V20 exports verbatim (zero silent T2V fallback!).
// ============================================================================
export const DEFAULT_MOTION_NEGATIVE_V24 =
  "worst quality, inconsistent motion, blurry, jittery, distorted, flickering, warped background, sliding feet, extra limbs, deformed hands, identity drift, morphing face, sudden costume change";

export function compileCinematicMotionPromptV24({
  identity = "",
  clothing = "",
  mainAction = "",
  cameraMotion = "static locked-off camera",
  backgroundBehavior = "subtle natural breeze and steady lighting",
  emotionalPerformance = "",
  physicalInteraction = "",
  motionIntensity = "gentle restrained natural pace",
  temporalContinuity = "smooth continuous natural motion, consistent face and outfit throughout",
  negativeExtra = "",
} = {}) {
  const prompt = [
    identity, clothing, mainAction, emotionalPerformance, physicalInteraction,
    motionIntensity, cameraMotion, backgroundBehavior, temporalContinuity,
  ].map((s) => String(s || "").trim()).filter(Boolean).join(". ");
  const negativePrompt = [DEFAULT_MOTION_NEGATIVE_V24, negativeExtra]
    .map((s) => String(s || "").trim()).filter(Boolean).join(", ");
  return {
    schemaVersion: "24.0.0",
    prompt,
    negativePrompt,
    disclaimer: "Motion prompts guide generation but do not guarantee physically exact motion.",
  };
}

export function buildLtx098I2vSpecV24({
  inputImagePath,
  outputPath,
  motionPrompt,
  negativePrompt = DEFAULT_MOTION_NEGATIVE_V24,
  width = 768,
  height = 512,
  numFrames = 73, // 8n+1 rule: 73 @ 24fps = 3.04s, 97 @ 24fps = 4.04s
  fps = 24,
  steps = 8,
  seed = 240001,
  revision = "8984fa25007f376c1a299016d0957a37a2f797bb",
  checkpoint = "ltxv-2b-0.9.8-distilled.safetensors",
} = {}) {
  if (!inputImagePath) throw new Error("image_conditioning_required_no_silent_t2v_fallback");
  if (width % 32 !== 0 || height % 32 !== 0) throw new Error(`LTX dimensions must be multiples of 32 (got ${width}x${height})`);
  if ((numFrames - 1) % 8 !== 0) throw new Error(`LTX numFrames must satisfy 8n+1 (got ${numFrames})`);
  return {
    schemaVersion: "24.0.0",
    backend: "Lightricks/LTX-Video",
    checkpoint,
    revision,
    inputImagePath,
    outputPath,
    prompt: motionPrompt,
    negativePrompt,
    width,
    height,
    numFrames,
    fps,
    durationSec: Number((numFrames / fps).toFixed(2)),
    steps,
    seed,
    allowSilentT2vFallback: false,
  };
}
