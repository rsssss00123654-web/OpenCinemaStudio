/**
 * explainer-video · core/audio/hindi-dialogue-director-v21.mjs
 * Offline Hindi voice-directing utilities wrapping the HUMAN_LISTENING_APPROVED
 * ElevenLabs eleven_v4 registry (ZERO live TTS calls, ZERO credit consumption!).
 * Distinguishes word/character CTC alignment from phoneme-verified alignment.
 */
import fs from "node:fs";
import path from "node:path";
import { getPaths, resolveFirstExisting } from "../config/paths.mjs";

export const APPROVED_VOICE_REGISTRY_PATH = "reports/v14_approved_voice_registry.json";

const DIGIT_WORDS_HI = {
  "0": "शून्य", "1": "एक", "2": "दो", "3": "तीन", "4": "चार",
  "5": "पांच", "6": "छह", "7": "सात", "8": "आठ", "9": "नौ", "10": "दस",
};

export function normalizeHindiNumeralsForSpeech(text = "") {
  return String(text || "").replace(/\b(10|[0-9])\b/g, (m) => DIGIT_WORDS_HI[m] || m);
}

export function resolveApprovedVoiceRegistryPath(explicitPath = null) {
  const paths = getPaths();
  return resolveFirstExisting([
    explicitPath,
    path.join(paths.reportsDir, "v14_approved_voice_registry.json"),
    path.resolve(APPROVED_VOICE_REGISTRY_PATH),
    path.join(paths.fixturesDir, "v14_approved_voice_registry.json"),
  ]);
}

export function loadApprovedVoiceRegistryV21(explicitPath = null) {
  const resolved = resolveApprovedVoiceRegistryPath(explicitPath);
  if (!resolved) throw new Error(`Voice registry not found (checked reports/ and standalone fixtures)`);
  return JSON.parse(fs.readFileSync(resolved, "utf8"));
}

/**
 * Converts an existing cached WhisperX alignment JSON into layered acting cues
 * (mouth closures, blinks, head nods, breathing, subtle gestures) with audio as truth.
 */
export function buildAudioPerformanceTimelineV21({ alignment = {}, speakerId = "raghav", emotion = "emotional_restraint" } = {}) {
  const words = Array.isArray(alignment.words) ? alignment.words : [];
  const cues = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const start = Number(w.start ?? w.t0 ?? 0);
    const end = Number(w.end ?? w.t1 ?? start + 0.25);
    const prevEnd = i > 0 ? Number(words[i - 1].end ?? words[i - 1].t1 ?? 0) : 0;
    const gap = Math.max(0, start - prevEnd);
    const token = String(w.word || w.text || "");
    if (gap >= 0.35) {
      cues.push({ type: "breath_and_blink", t: Number((prevEnd + gap * 0.45).toFixed(3)), dur: Number(Math.min(0.4, gap * 0.5).toFixed(3)), reason: "natural_phrase_pause" });
    }
    const bilabial = /[पफबभमpmbf]/u.test(token);
    if (bilabial) {
      cues.push({ type: "bilabial_closure_hint", t: Number(start.toFixed(3)), word: token });
    }
    if (i % 5 === 0) {
      cues.push({ type: "restrained_head_beat", t: Number(start.toFixed(3)), ampDeg: emotion === "comedy" ? 3.5 : 1.8 });
    }
    cues.push({ type: "word_span", t0: Number(start.toFixed(3)), t1: Number(end.toFixed(3)), word: token });
  }
  return {
    schemaVersion: "21.0.0",
    speakerId,
    emotion,
    alignmentBasis: "word_character_ctc_whisperx_hindi",
    phonemeVerified: false, // honest distinction!
    audioTimingSourceOfTruth: true,
    exaggerateEveryWord: false,
    cueCount: cues.length,
    cues,
  };
}
