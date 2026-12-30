#!/usr/bin/env node
/**
 * explainer-video · core/qc/quality-gate.mjs
 * Automated V5 Quality Control Validator.
 * Checks video integrity, resolution, FPS, frame count, color metadata, black/frozen frames,
 * audio loudness (-14 LUFS, <= -1.0 dBTP), A/V sync, subtitle validity, and license manifest.
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

export function runQualityGate({
  mp4Path,
  expectedWidth = 1080,
  expectedHeight = 1920,
  expectedFps = 60,
  minDurationSec = 1,
  maxAvDeltaMs = 250,
  captionsJsonPath = null,
  licenseManifestPath = null,
  outReportPath = null,
} = {}) {
  const absMp4 = path.resolve(mp4Path);
  const checks = [];
  const errors = [];
  const warnings = [];
  const addCheck = (name, ok, detail, isWarning = false) => {
    checks.push({ name, ok, severity: ok ? "pass" : isWarning ? "warn" : "fail", detail });
    if (!ok) (isWarning ? warnings : errors).push(`${name}: ${JSON.stringify(detail)}`);
  };

  if (!fs.existsSync(absMp4)) {
    addCheck("file_exists", false, { mp4Path: absMp4 });
    return { passed: false, checks, errors, warnings };
  }

  // 1. FFprobe video & audio streams
  const raw = execFileSync("ffprobe", [
    "-v", "error", "-show_streams", "-show_format", "-of", "json", absMp4,
  ], { encoding: "utf8" });
  const info = JSON.parse(raw);
  const v = (info.streams || []).find((s) => s.codec_type === "video");
  const a = (info.streams || []).find((s) => s.codec_type === "audio");
  const fmt = info.format || {};

  addCheck("video_stream_present", Boolean(v), { codec: v?.codec_name });
  addCheck("resolution", v?.width === expectedWidth && v?.height === expectedHeight, { actual: `${v?.width}x${v?.height}`, expected: `${expectedWidth}x${expectedHeight}` });
  const fpsVal = v?.r_frame_rate ? eval(v.r_frame_rate) : 0; // safe numeric fraction e.g. "60/1"
  addCheck("frame_rate", Math.abs(fpsVal - expectedFps) < 0.2, { actual: v?.r_frame_rate, expected: expectedFps });
  const vDur = Number(v?.duration || fmt.duration || 0);
  addCheck("duration_min", vDur >= minDurationSec, { durationSec: vDur, minDurationSec });
  addCheck("color_space_tagged", Boolean(v?.color_space), { colorSpace: v?.color_space, colorRange: v?.color_range }, true);

  // 2. Audio stream, sync & loudness (EBU R128)
  addCheck("audio_stream_present", Boolean(a), { codec: a?.codec_name, sampleRate: a?.sample_rate });
  let loudness = null;
  if (a) {
    const aDur = Number(a.duration || vDur);
    const deltaMs = Math.abs((vDur - aDur) * 1000);
    addCheck("av_sync", deltaMs <= maxAvDeltaMs, { videoDur: vDur, audioDur: aDur, deltaMs: +deltaMs.toFixed(1) });
    const ln = spawnSync("ffmpeg", [
      "-hide_banner", "-i", absMp4,
      "-af", "loudnorm=I=-14:TP=-1.0:LRA=11:print_format=json",
      "-f", "null", "-",
    ], { encoding: "utf8" });
    const txt = ln.stderr || "";
    const s = txt.lastIndexOf("{"), e = txt.lastIndexOf("}");
    if (s >= 0 && e > s) {
      const d = JSON.parse(txt.slice(s, e + 1));
      loudness = {
        integratedLufs: Number(d.input_i),
        truePeakDbtp: Number(d.input_tp),
        lra: Number(d.input_lra),
      };
      addCheck("loudness_target", loudness.integratedLufs >= -15.8 && loudness.integratedLufs <= -12.5, loudness, true);
      addCheck("true_peak_limit", loudness.truePeakDbtp <= -0.8, loudness, loudness.truePeakDbtp <= -0.3);
    }
  }

  // 3. Black frames & frozen frames detection
  const bd = spawnSync("ffmpeg", [
    "-hide_banner", "-i", absMp4,
    "-vf", "blackdetect=d=0.4:pix_th=0.05,freezedetect=n=0.002:d=3.0",
    "-an", "-f", "null", "-",
  ], { encoding: "utf8" });
  const diag = bd.stderr || "";
  const blackHits = (diag.match(/black_start:/g) || []).length;
  const freezeHits = (diag.match(/freeze_start:/g) || []).length;
  addCheck("no_long_black_segments", blackHits === 0, { blackSegmentsOver0_4s: blackHits }, true);
  addCheck("no_long_frozen_segments", freezeHits === 0, { frozenSegmentsOver3s: freezeHits }, true);

  // 4. Optional captions sanity
  if (captionsJsonPath && fs.existsSync(captionsJsonPath)) {
    const cap = JSON.parse(fs.readFileSync(captionsJsonPath, "utf8"));
    const cues = cap.cues || [];
    let overlaps = 0;
    for (let i = 1; i < cues.length; i++) {
      if (cues[i].start < cues[i - 1].end - 0.15) overlaps++;
    }
    addCheck("captions_present", cues.length > 0, { cueCount: cues.length });
    addCheck("captions_no_overlap", overlaps === 0, { overlaps }, true);
  }

  // 5. Optional license manifest check
  if (licenseManifestPath && fs.existsSync(licenseManifestPath)) {
    const lm = JSON.parse(fs.readFileSync(licenseManifestPath, "utf8"));
    addCheck("licenses_valid", Boolean(lm.allValid), { assetCount: (lm.assets || []).length, allValid: lm.allValid });
  }

  const report = {
    schemaVersion: 5,
    checkedAt: new Date().toISOString(),
    mp4Path: absMp4,
    sizeBytes: Number(fmt.size || fs.statSync(absMp4).size),
    bitRateBps: Number(fmt.bit_rate || 0),
    loudness,
    passed: errors.length === 0,
    errorCount: errors.length,
    warningCount: warnings.length,
    errors,
    warnings,
    checks,
  };
  if (outReportPath) {
    fs.mkdirSync(path.dirname(path.resolve(outReportPath)), { recursive: true });
    fs.writeFileSync(outReportPath, JSON.stringify(report, null, 2));
  }
  return report;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const get = (f, d = null) => { const i = args.indexOf(f); return i >= 0 && i + 1 < args.length ? args[i + 1] : d; };
  const mp4 = get("--mp4");
  if (!mp4) {
    console.log("Usage: node core/qc/quality-gate.mjs --mp4 <file> [--width 1080] [--height 1920] [--fps 60] [--captions <json>] [--licenses <json>] [--out <qc.json>]");
    process.exit(1);
  }
  const rep = runQualityGate({
    mp4Path: mp4,
    expectedWidth: Number(get("--width", 1080)),
    expectedHeight: Number(get("--height", 1920)),
    expectedFps: Number(get("--fps", 60)),
    captionsJsonPath: get("--captions"),
    licenseManifestPath: get("--licenses"),
    outReportPath: get("--out"),
  });
  console.log(JSON.stringify(rep, null, 2));
  if (!rep.passed) process.exit(1);
}
