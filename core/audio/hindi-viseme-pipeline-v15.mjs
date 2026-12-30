/**
 * explainer-video · core/audio/hindi-viseme-pipeline-v15.mjs
 * Shared Hindi speech, lip-sync, coarticulation & readable Devanagari subtitle pipeline.
 * Consumes cached WhisperX CTC character/word alignments (ZERO API calls, ZERO model re-runs)
 * and outputs a unified timing contract usable by MPFB2, Three.js, Blender & portrait rigs.
 * Note: Clearly flags `acousticPhonemeVerified: false` (CTC char/word + G2P rules, NOT MFA).
 */
import fs from "node:fs";
import path from "node:path";

const BILABIAL = new Set(["प", "फ", "ब", "भ", "म"]);
const LABIODENTAL = new Set(["व"]);
const OPEN_V = new Set(["अ", "आ", "ा"]);
const ROUND_V = new Set(["उ", "ऊ", "ु", "ू", "ओ", "औ", "ो", "ौ"]);
const WIDE_V = new Set(["इ", "ई", "ि", "ी", "ए", "ऐ", "े", "ै"]);
const VIRAMA = "्";

export function normalizeDevanagari(text = "") {
  return String(text || "").normalize("NFC").replace(/\[[^\]]+\]\s*/g, "").replace(/\s+/g, " ").trim();
}

export function wordToVisemeClass(word = "") {
  const clean = normalizeDevanagari(word);
  const seq = [];
  const chars = [...clean];
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const next = chars[i + 1] || "";
    if (ch === VIRAMA) continue;
    if (BILABIAL.has(ch)) seq.push({ ch, viseme: "MBP", jaw: 0.0, closure: 1.0, pucker: 0.0, schwaHint: next !== VIRAMA && i < chars.length - 1 });
    else if (LABIODENTAL.has(ch)) seq.push({ ch, viseme: "FV", jaw: 0.12, closure: 0.55, pucker: 0.05 });
    else if (OPEN_V.has(ch)) seq.push({ ch, viseme: "AA", jaw: 0.82, closure: 0.0, pucker: 0.0 });
    else if (ROUND_V.has(ch)) seq.push({ ch, viseme: "OO", jaw: 0.36, closure: 0.0, pucker: 0.85 });
    else if (WIDE_V.has(ch)) seq.push({ ch, viseme: "EE", jaw: 0.30, closure: 0.0, pucker: 0.0 });
    else if (/[\u0915-\u0939]/.test(ch)) {
      // Consonant cluster / inherent schwa hint (final bare consonant undergoes Hindi schwa deletion)
      const isFinal = i === chars.length - 1;
      seq.push({ ch, viseme: isFinal ? "REST_C" : "MID", jaw: isFinal ? 0.10 : 0.28, closure: 0.15, pucker: 0.0 });
    } else if (/[A-Za-z]/.test(ch)) {
      // Hindi-English code-switching support
      const lo = ch.toLowerCase();
      if ("mbp".includes(lo)) seq.push({ ch, viseme: "MBP", jaw: 0.0, closure: 1.0, pucker: 0.0 });
      else if ("ou".includes(lo)) seq.push({ ch, viseme: "OO", jaw: 0.34, closure: 0.0, pucker: 0.78 });
      else if ("a".includes(lo)) seq.push({ ch, viseme: "AA", jaw: 0.74, closure: 0.0, pucker: 0.0 });
      else if ("ei".includes(lo)) seq.push({ ch, viseme: "EE", jaw: 0.28, closure: 0.0, pucker: 0.0 });
      else seq.push({ ch, viseme: "MID", jaw: 0.24, closure: 0.12, pucker: 0.0 });
    }
  }
  return seq;
}

export function buildSharedVisemeTrack({ words = [], durationSec = 5.0, fps = 30 } = {}) {
  const cues = [];
  let prevEnd = 0;
  for (const w of words) {
    const start = Number(w.start) || 0;
    const end = Math.max(start + 0.04, Number(w.end) || start + 0.1);
    if (start - prevEnd > 0.14) {
      cues.push({ start: Number(prevEnd.toFixed(3)), end: Number(start.toFixed(3)), viseme: "SIL_REST", jaw: 0.0, closure: 0.0, pucker: 0.0, word: "" });
    }
    const cls = wordToVisemeClass(w.text || w.word || "");
    const step = (end - start) / Math.max(1, cls.length);
    for (let i = 0; i < cls.length; i++) {
      cues.push({
        start: Number((start + i * step).toFixed(3)),
        end: Number((start + (i + 1) * step).toFixed(3)),
        ...cls[i],
        word: w.text || w.word || "",
        confidence: typeof w.score === "number" ? Number(w.score.toFixed(3)) : null,
      });
    }
    prevEnd = end;
  }
  if (durationSec > prevEnd + 0.05) {
    cues.push({ start: Number(prevEnd.toFixed(3)), end: Number(durationSec.toFixed(3)), viseme: "SIL_REST", jaw: 0.0, closure: 0.0, pucker: 0.0, word: "" });
  }
  return {
    fps,
    durationSec: Number(durationSec.toFixed(3)),
    acousticPhonemeVerified: false,
    method: "whisperx_ctc_word_plus_hindi_g2p_coarticulation_v15",
    cueCount: cues.length,
    bilabialCount: cues.filter((c) => c.viseme === "MBP").length,
    silenceCount: cues.filter((c) => c.viseme === "SIL_REST").length,
    cues,
  };
}

/**
 * Sample smoothed viseme state at time `t` (cosine coarticulation, deterministic!).
 */
export function sampleVisemeAt(track, t = 0) {
  const tc = Math.max(0, Math.min(track.durationSec || 0, Number(t) || 0));
  const cues = track.cues || [];
  if (!cues.length) return { viseme: "SIL_REST", jaw: 0, closure: 0, pucker: 0 };
  const idx = cues.findIndex((c) => tc >= c.start && tc < c.end);
  const cur = idx >= 0 ? cues[idx] : cues[cues.length - 1];
  const next = idx >= 0 && idx + 1 < cues.length ? cues[idx + 1] : cur;
  const dur = Math.max(0.01, cur.end - cur.start);
  const u = (tc - cur.start) / dur;
  // Smooth blend across last 28% into next cue (coarticulation; keep MBP closure crisp!)
  const blend = cur.viseme === "MBP" ? 0 : u > 0.72 ? 0.5 - 0.5 * Math.cos(((u - 0.72) / 0.28) * Math.PI) : 0;
  return {
    viseme: cur.viseme,
    jaw: Number((cur.jaw * (1 - blend) + next.jaw * blend).toFixed(4)),
    closure: Number((cur.closure * (1 - blend) + next.closure * blend).toFixed(4)),
    pucker: Number((cur.pucker * (1 - blend) + next.pucker * blend).toFixed(4)),
  };
}

export function buildSafeHindiSubtitles({ words = [], speaker = null, maxChars = 38, maxCps = 18 } = {}) {
  const cues = [];
  let buf = [];
  const flush = () => {
    if (!buf.length) return;
    const text = normalizeDevanagari(buf.map((x) => x.text).join(" "));
    const start = Number(buf[0].start);
    const end = Math.max(start + 0.4, Number(buf[buf.length - 1].end));
    const cps = Number((text.length / Math.max(0.1, end - start)).toFixed(1));
    cues.push({
      start: Number(start.toFixed(3)),
      end: Number(end.toFixed(3)),
      speaker,
      text,
      charCount: text.length,
      readingCps: cps,
      readingSpeedOk: cps <= maxCps,
      mobileSafeZone: { bottomMarginPct: 18, maxLines: 2 },
    });
    buf = [];
  };
  for (const w of words) {
    const cleanW = normalizeDevanagari(w.text || w.word || "");
    if (!cleanW) continue;
    const nextText = buf.length ? `${buf.map((x) => x.text).join(" ")} ${cleanW}` : cleanW;
    if (buf.length && nextText.length > maxChars) flush();
    buf.push({ ...w, text: cleanW });
    if (/[।?!]$/.test(cleanW) && buf.length >= 2) flush();
  }
  flush();
  return cues;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const align = JSON.parse(fs.readFileSync("reports/v14_hindi_alignment_report.json", "utf8"));
  const out = align.clips.map((c) => ({
    id: c.id,
    voice: c.voice,
    visemeTrack: buildSharedVisemeTrack({ words: c.whisperxWords, durationSec: c.durationSec, fps: 30 }),
    subtitles: buildSafeHindiSubtitles({ words: c.whisperxWords, speaker: c.voice }),
  }));
  const outPath = path.resolve("reports/v15_audition_visemes_sample.json");
  fs.writeFileSync(outPath, JSON.stringify({ schemaVersion: "15.0.0", source: "reports/v14_hindi_alignment_report.json", acousticPhonemeVerified: false, clips: out.map((o) => ({ id: o.id, voice: o.voice, cueCount: o.visemeTrack.cueCount, bilabialCount: o.visemeTrack.bilabialCount, silenceCount: o.visemeTrack.silenceCount, subtitles: o.subtitles, sampleMidViseme: sampleVisemeAt(o.visemeTrack, 1.5) })) }, null, 2));
  console.log(JSON.stringify({ ok: true, outPath, clips: out.length }));
}
