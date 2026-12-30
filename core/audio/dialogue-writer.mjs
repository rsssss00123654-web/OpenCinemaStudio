/**
 * explainer-video · core/audio/dialogue-writer.mjs
 * Spoken-Hindi script processor separating `display_text` (short readable subtitle chunks)
 * from `spoken_text` (natural code-switching, pauses, pronunciation normalization).
 */
import fs from "node:fs";
import path from "node:path";

export function loadHindiPronunciationDict(dictPath = path.resolve("core/audio/pronunciation_hi.json")) {
  if (!fs.existsSync(dictPath)) return {};
  try { return JSON.parse(fs.readFileSync(dictPath, "utf8")); } catch { return {}; }
}

export function normalizeSpokenHindi(text = "", dict = {}) {
  let out = String(text || "").trim();
  const repl = dict.replacements || dict;
  if (repl && typeof repl === "object") {
    for (const [k, v] of Object.entries(repl)) {
      if (typeof v === "string") out = out.replaceAll(k, v);
    }
  }
  return out;
}

/**
 * Split long Hindi dialogue into short mobile/widescreen-readable subtitle chunks (<= maxChars).
 */
export function chunkSubtitleText(displayText = "", maxChars = 42) {
  const words = String(displayText || "").trim().split(/\s+/).filter(Boolean);
  const chunks = [];
  let cur = "";
  for (const w of words) {
    if (!cur) cur = w;
    else if ((cur + " " + w).length <= maxChars) cur += " " + w;
    else { chunks.push(cur); cur = w; }
  }
  if (cur) chunks.push(cur);
  return chunks;
}

export function structureDialogueLine(raw = {}, dict = {}) {
  const display_text = String(raw.display_text || raw.text || "").trim();
  const spoken_base = String(raw.spoken_text || display_text).trim();
  return {
    id: raw.id || "line_01",
    speaker_id: raw.speaker_id || raw.speaker || "alice",
    display_text,
    subtitle_chunks: chunkSubtitleText(display_text, raw.maxSubtitleChars || 42),
    spoken_text: normalizeSpokenHindi(spoken_base, dict),
    emotion: raw.emotion || "calm_documentary",
    emotion_intensity: Number(raw.emotion_intensity ?? 0.7),
    delivery_style: raw.delivery_style || "conversational",
    pace: Number(raw.pace ?? 1.0),
    pause_before: Number(raw.pause_before ?? 0.25),
    pause_after: Number(raw.pause_after ?? 0.45),
    emphasis_words: raw.emphasis_words || [],
    listener_reaction: raw.listener_reaction || "nodding",
    gesture_intent: raw.gesture_intent || "talk_open",
  };
}
