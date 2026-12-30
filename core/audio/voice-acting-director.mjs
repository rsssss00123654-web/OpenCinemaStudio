/**
 * explainer-video · core/audio/voice-acting-director.mjs
 * Builds offline-validated ElevenLabs V4 synthesis manifests (ZERO live API calls!).
 * Applies per-voice, per-emotion settings, audio tags, and previous_text/next_text continuity.
 */
import fs from "node:fs";
import path from "node:path";
import { filterSupportedPayload } from "./elevenlabs-capabilities.mjs";
import { castSpeaker } from "./voice-casting.mjs";
import { structureDialogueLine, loadHindiPronunciationDict } from "./dialogue-writer.mjs";

const PRESETS_PATH = path.resolve("core/audio/emotion-presets.json");

export function loadEmotionPresets() {
  return JSON.parse(fs.readFileSync(PRESETS_PATH, "utf8")).presets;
}

export function buildActingManifest({
  projectId = "audition_dry_run",
  modelId = "eleven_v4",
  languageCode = "hi",
  lines = [],
  castOverrides = {},
} = {}) {
  const presets = loadEmotionPresets();
  const dict = loadHindiPronunciationDict();
  const structured = lines.map((l) => structureDialogueLine(l, dict));

  const requests = structured.map((line, i) => {
    const voice = castSpeaker({
      role: line.speaker_id,
      preferredVoice: castOverrides[line.speaker_id] || line.speaker_id,
    });
    const emo = presets[line.emotion] || presets[voice.basePreset] || presets.calm_documentary;
    const tagPrefix = emo.audioTag ? `${emo.audioTag} ` : "";
    const taggedText = `${tagPrefix}${line.spoken_text}`;
    const prevText = i > 0 ? structured[i - 1].spoken_text : null;
    const nextText = i < structured.length - 1 ? structured[i + 1].spoken_text : null;

    const payload = filterSupportedPayload({
      modelId,
      text: taggedText,
      languageCode,
      previousText: prevText,
      nextText,
      voiceSettings: {
        stability: emo.stability,
        similarity_boost: emo.similarity_boost,
        style: emo.style * Math.max(0.2, Math.min(1.2, line.emotion_intensity)),
        speed: emo.speed * Math.max(0.8, Math.min(1.15, line.pace)),
        use_speaker_boost: true,
      },
    });

    return {
      id: line.id,
      speaker_id: line.speaker_id,
      voice_name: voice.name,
      voice_id: voice.voiceId,
      emotion: line.emotion,
      pause_before: line.pause_before,
      pause_after: line.pause_after,
      display_text: line.display_text,
      subtitle_chunks: line.subtitle_chunks,
      listener_reaction: line.listener_reaction,
      gesture_intent: line.gesture_intent,
      payload,
      estimatedCredits: line.spoken_text.length,
      liveCallExecuted: false,
    };
  });

  return {
    schemaVersion: "13.0.0",
    projectId,
    engine: "elevenlabs",
    modelId,
    languageCode,
    dryRunOnly: true,
    totalEstimatedChars: requests.reduce((a, r) => a + r.estimatedCredits, 0),
    requests,
  };
}
