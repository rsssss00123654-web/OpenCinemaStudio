#!/usr/bin/env node
/**
 * explainer-video · core/render/kaggle/merge-frames.mjs
 * Validates downloaded frame sequences (zero missing, corrupt, or duplicate frames)
 * and muxes frames + local audio into final H.264 MP4 via FFmpeg.
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

export function validateFrameSequence(framesDir, expectedFrames, pattern = /^f_(\d+)\.(jpg|jpeg|png)$/i) {
  const entries = fs.readdirSync(framesDir);
  const seen = new Map();
  const duplicates = [];
  const tiny = [];

  for (const name of entries) {
    const m = name.match(pattern);
    if (!m) continue;
    const idx = Number(m[1]);
    const full = path.join(framesDir, name);
    const sz = fs.statSync(full).size;
    if (sz < 256) tiny.push({ name, bytes: sz });
    if (seen.has(idx)) duplicates.push(idx);
    else seen.set(idx, name);
  }

  const missing = [];
  for (let i = 0; i < expectedFrames; i++) {
    if (!seen.has(i)) missing.push(i);
  }
  return {
    ok: missing.length === 0 && duplicates.length === 0 && tiny.length === 0,
    foundCount: seen.size,
    expectedFrames,
    missingCount: missing.length,
    missingSample: missing.slice(0, 20),
    duplicates,
    corruptOrTiny: tiny,
  };
}

export function mergeFramesToMp4({ framesDir, audioPath = null, outMp4, fps = 30, crf = 18, preset = "medium", ext = "jpg", pad = 5 }) {
  fs.mkdirSync(path.dirname(path.resolve(outMp4)), { recursive: true });
  const args = [
    "-y", "-v", "error",
    "-framerate", String(fps),
    "-i", path.join(framesDir, `f_%0${pad}d.${ext}`),
  ];
  if (audioPath) args.push("-i", path.resolve(audioPath));
  args.push("-c:v", "libx264", "-preset", preset, "-crf", String(crf), "-pix_fmt", "yuv420p");
  if (audioPath) args.push("-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2", "-shortest");
  args.push("-movflags", "+faststart", path.resolve(outMp4));
  execFileSync("ffmpeg", args);
  return { ok: true, outMp4: path.resolve(outMp4), sizeBytes: fs.statSync(outMp4).size };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const get = (f, d = null) => { const i = args.indexOf(f); return i >= 0 && i + 1 < args.length ? args[i + 1] : d; };
  const framesDir = get("--frames");
  const expected = Number(get("--expected", 0));
  const out = get("--out");
  const audio = get("--audio");
  const fps = Number(get("--fps", 30));
  if (!framesDir || !expected) {
    console.log("Usage: node core/render/kaggle/merge-frames.mjs --frames <dir> --expected <n> [--audio <wav>] [--out <mp4>] [--fps 30]");
    process.exit(1);
  }
  const val = validateFrameSequence(framesDir, expected);
  console.log(JSON.stringify({ validation: val }, null, 2));
  if (!val.ok) process.exit(1);
  if (out) console.log(JSON.stringify(mergeFramesToMp4({ framesDir, audioPath: audio, outMp4: out, fps }), null, 2));
}
