/**
 * explainer-video · core/audio/elevenlabs-capabilities.mjs
 * Model-specific ElevenLabs API capability detection — never sends unsupported parameters!
 */
export const ELEVENLABS_MODELS = Object.freeze({
  eleven_v4: Object.freeze({
    id: "eleven_v4",
    supportsAudioTags: true,
    supportsStability: true,
    supportsSimilarityBoost: true,
    supportsStyle: true,
    supportsSpeed: true,
    supportsSpeakerBoost: true,
    supportsContextText: true,
    supportsLanguageCode: true,
    supportsTimestamps: true,
    languagesCount: 90,
  }),
  eleven_v3: Object.freeze({
    id: "eleven_v3",
    supportsAudioTags: true,
    supportsStability: true,
    supportsSimilarityBoost: true,
    supportsStyle: true,
    supportsSpeed: true,
    supportsSpeakerBoost: true,
    supportsContextText: true,
    supportsLanguageCode: true,
    supportsTimestamps: true,
    languagesCount: 70,
  }),
  eleven_multilingual_v2: Object.freeze({
    id: "eleven_multilingual_v2",
    supportsAudioTags: false,
    supportsStability: true,
    supportsSimilarityBoost: true,
    supportsStyle: true,
    supportsSpeed: true,
    supportsSpeakerBoost: true,
    supportsContextText: true,
    supportsLanguageCode: false,
    supportsTimestamps: true,
    languagesCount: 29,
  }),
  eleven_flash_v2_5: Object.freeze({
    id: "eleven_flash_v2_5",
    supportsAudioTags: false,
    supportsStability: true,
    supportsSimilarityBoost: true,
    supportsStyle: false,
    supportsSpeed: true,
    supportsSpeakerBoost: true,
    supportsContextText: true,
    supportsLanguageCode: true,
    supportsTimestamps: true,
    languagesCount: 32,
  }),
});

export function getModelCapabilities(modelId = "eleven_v4") {
  return ELEVENLABS_MODELS[modelId] || ELEVENLABS_MODELS.eleven_multilingual_v2;
}

export function filterSupportedPayload({ modelId = "eleven_v4", text = "", voiceSettings = {}, languageCode = "hi", previousText = null, nextText = null } = {}) {
  const cap = getModelCapabilities(modelId);
  const vs = {};
  if (cap.supportsStability && voiceSettings.stability !== undefined) vs.stability = clamp01(voiceSettings.stability);
  if (cap.supportsSimilarityBoost && voiceSettings.similarity_boost !== undefined) vs.similarity_boost = clamp01(voiceSettings.similarity_boost);
  if (cap.supportsStyle && voiceSettings.style !== undefined) vs.style = clamp01(voiceSettings.style);
  if (cap.supportsSpeed && voiceSettings.speed !== undefined) vs.speed = Math.max(0.7, Math.min(1.2, voiceSettings.speed));
  if (cap.supportsSpeakerBoost && voiceSettings.use_speaker_boost !== undefined) vs.use_speaker_boost = Boolean(voiceSettings.use_speaker_boost);

  // Strip square-bracket audio tags automatically if model does NOT support them (never read aloud!)
  const cleanText = cap.supportsAudioTags ? String(text) : String(text).replace(/\[[^\]]+\]\s*/g, "").trim();

  const payload = { text: cleanText, model_id: cap.id, voice_settings: vs };
  if (cap.supportsLanguageCode && languageCode) payload.language_code = languageCode;
  if (cap.supportsContextText && previousText) payload.previous_text = String(previousText).replace(/\[[^\]]+\]\s*/g, "").trim();
  if (cap.supportsContextText && nextText) payload.next_text = String(nextText).replace(/\[[^\]]+\]\s*/g, "").trim();
  return payload;
}

function clamp01(v) { return Math.max(0, Math.min(1, Number(v))); }
