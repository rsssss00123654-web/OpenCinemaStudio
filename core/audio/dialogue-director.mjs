#!/usr/bin/env node
/**
 * explainer-video · core/audio/dialogue-director.mjs
 * V8 Reusable Multi-Character Dialogue & Lip-Sync Pipeline.
 *
 * - Supports distinct ElevenLabs V4 Hindi voice IDs per character (cached per line+voice!).
 * - Runs Rhubarb Lip Sync v1.14.0 (`-r phonetic`) on each spoken WAV to generate
 *   deterministic Preston Blair viseme cues (A, B, C, D, E, F, G, H, X).
 * - Preserves comedic pauses (`pause_after`) with ZERO speech acceleration.
 * - Outputs combined 48 kHz mono dialogue WAV, timeline.json, captions.json,
 *   captions.srt, lipsync.json, and character cost receipt.
 *
 * Never prints, logs, or exposes API keys.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

export const DEFAULT_VOICES = Object.freeze({
  year2026: { voiceId: "JBFqnCBsd6RMkjVDRZzb", name: "George", stability: 0.42, style: 0.35, accent: "#60A5FA", label: "2026" },
  year2027: { voiceId: "iP95p4xoKVk53GoZ742B", name: "Chris",  stability: 0.30, style: 0.48, accent: "#FBBF24", label: "2027" },
  rohan:    { voiceId: "nPczCjzI2devNBz1zQrb", name: "Brian",  stability: 0.36, style: 0.42, accent: "#FB7185", label: "रोहन" },
});

export function findRhubarbBin() {
  const candidates = [
    process.env.RHUBARB_BIN,
    path.join(os.homedir(), ".local/tools/rhubarb/Rhubarb-Lip-Sync-1.14.0-Linux/rhubarb"),
    "rhubarb",
  ].filter(Boolean);
  for (const bin of candidates) {
    try {
      execFileSync(bin, ["--version"], { stdio: ["ignore", "pipe", "pipe"] });
      return bin;
    } catch { /* next */ }
  }
  return null;
}

export function runRhubarbLipSync(wavPath, { rhubarbBin = findRhubarbBin(), recognizer = "phonetic" } = {}) {
  if (!rhubarbBin) return { ok: false, cues: [], reason: "rhubarb not installed" };
  try {
    const raw = execFileSync(rhubarbBin, ["-f", "json", "-r", recognizer, path.resolve(wavPath)], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      maxBuffer: 8 * 1024 * 1024,
    });
    const parsed = JSON.parse(raw);
    return { ok: true, recognizer, cues: parsed.mouthCues || [] };
  } catch (err) {
    return { ok: false, cues: [], reason: String(err.message || err) };
  }
}

function formatSrtTime(sec) {
  const ms = Math.max(0, Math.round(sec * 1000));
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const r = ms % 1000;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")},${String(r).padStart(3, "0")}`;
}

export function probeAudioDuration(wavPath) {
  const out = execFileSync("ffprobe", [
    "-v", "error", "-show_entries", "format=duration",
    "-of", "default=noprint_wrappers=1:nokey=1", path.resolve(wavPath),
  ], { encoding: "utf8" }).trim();
  return Number(out) || 0;
}

/**
 * Generates multi-character dialogue audio, lip-sync visemes, timeline & captions.
 */
export function buildDialogueTimeline({
  scriptPath,
  outDir,
  pythonBin = ".venv/bin/python",
  model = "eleven_v4",
  languageCode = "hi",
  leadIn = 0.25,
  tailPad = 1.8,
} = {}) {
  const spec = JSON.parse(fs.readFileSync(scriptPath, "utf8"));
  const absOut = path.resolve(outDir);
  const lineDir = path.join(absOut, "lines");
  const cacheDir = path.join(absOut, "tts_cache");
  fs.mkdirSync(lineDir, { recursive: true });
  fs.mkdirSync(cacheDir, { recursive: true });

  const rhubarbBin = findRhubarbBin();
  const timelineLines = [];
  const allCaptionCues = [];
  const allLipsync = {}; // { speaker: [{ start, end, value, lineId }] }
  const concatEntries = [];
  let cursor = leadIn;
  let totalChars = 0;
  let totalApiCalls = 0;

  // Create tiny silence helper WAVs (48 kHz mono PCM)
  const makeSilence = (sec, file) => {
    execFileSync("ffmpeg", [
      "-y", "-v", "error", "-f", "lavfi", "-i", "anullsrc=r=48000:cl=mono",
      "-t", sec.toFixed(4), "-c:a", "pcm_s16le", file,
    ], { stdio: ["ignore", "pipe", "pipe"] });
    return file;
  };
  if (leadIn > 0.01) {
    concatEntries.push(makeSilence(leadIn, path.join(lineDir, "_lead.wav")));
  }

  for (let i = 0; i < spec.lines.length; i++) {
    const ln = spec.lines[i];
    const spk = ln.speaker;
    const voiceCfg = spec.voices?.[spk] || DEFAULT_VOICES[spk];
    if (!voiceCfg) throw new Error(`Missing voice config for speaker "${spk}"`);

    const lineId = ln.id || `line_${String(i + 1).padStart(2, "0")}_${spk}`;
    const rawWav = path.join(lineDir, `${lineId}.wav`);
    const normWav = path.join(lineDir, `${lineId}_48k.wav`);
    const capJson = path.join(lineDir, `${lineId}.captions.json`);
    const receiptJson = path.join(lineDir, `${lineId}.receipt.json`);

    // Generate spoken line with speaker's distinct ElevenLabs V4 voice (cached!)
    const out = execFileSync(pythonBin, [
      "core/audio/elevenlabs_tts.py",
      "--text", ln.text,
      "--model", model,
      "--voice-id", voiceCfg.voiceId,
      "--language-code", languageCode,
      "--stability", String(voiceCfg.stability ?? 0.36),
      "--style", String(voiceCfg.style ?? 0.40),
      "--cache-dir", cacheDir,
      "--out-wav", rawWav,
      "--out-json", capJson,
      "--out-receipt", receiptJson,
    ], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();

    try {
      const parsed = JSON.parse(out.split("\n").pop());
      totalChars += parsed.usage?.character_cost || 0;
      totalApiCalls += parsed.api_calls || 0;
    } catch { /* ignore */ }

    // Normalize line WAV to 48 kHz mono PCM16 for crisp concatenation & Rhubarb
    execFileSync("ffmpeg", [
      "-y", "-v", "error", "-i", rawWav, "-ar", "48000", "-ac", "1", "-c:a", "pcm_s16le", normWav,
    ], { stdio: ["ignore", "pipe", "pipe"] });

    const dur = probeAudioDuration(normWav);
    const start = cursor;
    const end = start + dur;

    // Run Rhubarb Lip Sync (-r phonetic for Hindi audio!)
    const ls = runRhubarbLipSync(normWav, { rhubarbBin, recognizer: "phonetic" });
    if (!allLipsync[spk]) allLipsync[spk] = [];
    for (const c of ls.cues) {
      allLipsync[spk].push({
        start: Number((start + c.start).toFixed(3)),
        end: Number((start + c.end).toFixed(3)),
        value: c.value,
        lineId,
      });
    }

    // Shift word-level captions into global dialogue timeline
    let lineWords = [];
    if (fs.existsSync(capJson)) {
      const cd = JSON.parse(fs.readFileSync(capJson, "utf8"));
      for (const cue of cd.cues || []) {
        for (const w of cue.words || []) {
          lineWords.push({
            text: w.text,
            start: Number((start + Number(w.start)).toFixed(3)),
            end: Number((start + Number(w.end)).toFixed(3)),
          });
        }
      }
    }
    if (!lineWords.length) {
      const toks = ln.text.split(/\s+/).filter(Boolean);
      const step = dur / Math.max(1, toks.length);
      lineWords = toks.map((w, k) => ({ text: w, start: Number((start + k * step).toFixed(3)), end: Number((start + (k + 1) * step).toFixed(3)) }));
    }
    allCaptionCues.push({
      id: lineId,
      speaker: spk,
      speakerLabel: voiceCfg.label || spk,
      accent: voiceCfg.accent || "#FBBF24",
      start: Number(start.toFixed(3)),
      end: Number(end.toFixed(3)),
      text: ln.text,
      words: lineWords,
    });

    timelineLines.push({
      id: lineId,
      scene: ln.scene,
      speaker: spk,
      voiceName: voiceCfg.name,
      voiceId: voiceCfg.voiceId,
      emotion: ln.emotion || "neutral",
      text: ln.text,
      start: Number(start.toFixed(3)),
      end: Number(end.toFixed(3)),
      duration: Number(dur.toFixed(3)),
      lipsyncCues: ls.cues.length,
      lipsyncOk: ls.ok,
    });

    concatEntries.push(normWav);
    const gap = Number(ln.pause_after ?? 0.35);
    if (gap > 0.01) {
      concatEntries.push(makeSilence(gap, path.join(lineDir, `_gap_${i}.wav`)));
    }
    cursor = end + gap;
  }

  if (tailPad > 0.01) {
    concatEntries.push(makeSilence(tailPad, path.join(lineDir, "_tail.wav")));
    cursor += tailPad;
  }

  // Concatenate all lines + comedic pauses cleanly into dialogue.wav
  const listFile = path.join(lineDir, "concat.txt");
  fs.writeFileSync(listFile, concatEntries.map((f) => `file '${f.replace(/'/g, "'\\''")}'`).join("\n") + "\n");
  const outWav = path.join(absOut, "dialogue.wav");
  execFileSync("ffmpeg", [
    "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", listFile,
    "-ar", "48000", "-ac", "1", "-c:a", "pcm_s16le", outWav,
  ], { stdio: ["ignore", "pipe", "pipe"] });

  const totalDur = Number(probeAudioDuration(outWav).toFixed(3));
  const timeline = { schemaVersion: 8, duration: totalDur, model_id: model, language_code: languageCode, lines: timelineLines, scenes: spec.scenes || [] };
  const captions = { schemaVersion: 8, duration: totalDur, cues: allCaptionCues };
  const lipsync = { schemaVersion: 8, tool: rhubarbBin ? "rhubarb-1.14.0 (phonetic)" : "fallback-energy", bySpeaker: allLipsync };

  fs.writeFileSync(path.join(absOut, "timeline.json"), JSON.stringify(timeline, null, 2));
  fs.writeFileSync(path.join(absOut, "captions.json"), JSON.stringify(captions, null, 2));
  fs.writeFileSync(path.join(absOut, "lipsync.json"), JSON.stringify(lipsync, null, 2));

  const srt = allCaptionCues.map((c, idx) =>
    `${idx + 1}\n${formatSrtTime(c.start)} --> ${formatSrtTime(c.end)}\n[${c.speakerLabel}] ${c.text}\n`
  ).join("\n");
  fs.writeFileSync(path.join(absOut, "captions.srt"), srt);

  const receipt = {
    ok: true,
    duration: totalDur,
    lineCount: timelineLines.length,
    totalApiCalls,
    totalCharacters: totalChars,
    rhubarbUsed: Boolean(rhubarbBin),
    outWav,
  };
  fs.writeFileSync(path.join(absOut, "receipt.json"), JSON.stringify(receipt, null, 2));
  return receipt;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const get = (f, d = null) => { const i = args.indexOf(f); return i >= 0 && i + 1 < args.length ? args[i + 1] : d; };
  const scriptPath = get("--script");
  const outDir = get("--out");
  if (!scriptPath || !outDir) {
    console.error("Usage: node core/audio/dialogue-director.mjs --script <dialogue.json> --out <dir>");
    process.exit(1);
  }
  const res = buildDialogueTimeline({
    scriptPath,
    outDir,
    leadIn: Number(get("--lead-in", 0.25)),
    tailPad: Number(get("--tail-pad", 1.8)),
  });
  console.log(JSON.stringify(res, null, 2));
}
