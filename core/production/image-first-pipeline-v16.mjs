/**
 * explainer-video · core/production/image-first-pipeline-v16.mjs
 * Image-first cinematic production schema & character-bible builder.
 * Pipeline: Script -> Storyboard -> Character/Env Bible -> Reference Keyframes ->
 *           Identity/Pose Verification -> Human Visual Approval -> Future I2V.
 * Zero video inference, zero API calls.
 */
export function createCharacterBibleEntry({
  id,
  name,
  age,
  gender,
  faceShape,
  skinTone,
  hair,
  eyes,
  build,
  wardrobe,
  personality,
  approvedVoiceId,
  visualStyle = "photorealistic_indian_cinema",
  referenceImages = [],
} = {}) {
  return {
    schemaVersion: "16.0.0",
    id,
    name,
    age,
    gender,
    anatomy: { faceShape, skinTone, hair, eyes, build },
    wardrobe,
    personality,
    visualStyle,
    approvedVoiceId,
    consistencyMethod: "standard_ip_adapter_clip_plus_controlnet_or_custom_lora",
    insightFaceAllowedForCommercial: false,
    licenseNote: "Use original fictional identity only; avoid IP-Adapter-FaceID (InsightFace buffalo_l is non-commercial research only).",
    referenceImages,
    humanVisualApproved: false,
  };
}

export function createShotSpecV16({
  shotId,
  subject,
  action,
  characterRefs = [],
  environmentRef = null,
  composition = "medium_closeup_rule_of_thirds",
  cameraAngle = "eye_level",
  lens = "50mm f/2.0 shallow DOF",
  lighting = "golden_hour_window_side_key",
  mood = "warm_intimate_documentary",
  wardrobe = null,
  identityConstraints = [],
  negativeConstraints = ["doll-like face", "plastic skin", "extra fingers", "floating shoes", "blurry eyes", "warped hands", "western tuxedo in rural india"],
  intendedMotion = "subtle breathing and gentle head turn while speaking",
  durationSec = 4.5,
  renderer = "sdxl_keyframe_plus_future_i2v",
  assetDisclosure = "ai_generated_image",
} = {}) {
  return {
    shotId,
    subject,
    action,
    characterRefs,
    environmentRef,
    composition,
    cameraAngle,
    lens,
    lighting,
    mood,
    wardrobe,
    identityConstraints,
    negativeConstraints,
    intendedMotion,
    durationSec,
    renderer,
    assetDisclosure,
    approvedForI2V: false,
  };
}
