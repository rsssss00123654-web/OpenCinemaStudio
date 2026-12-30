/**
 * Universal Hybrid AI Studio V24.1 — Automated Quality Control V2
 * Runs real ffprobe, ebur128, blackdetect, freezedetect, and cropdetect checks.
 * Strictly separates objective telemetry from subjective human visual review.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

function runFfmpeg(args) {
  try {
    return execFileSync("ffmpeg", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 16 * 1024 * 1024 });
  } catch (e) {
    return `${e.stdout || ""}\n${e.stderr || ""}`;
  }
}

export function runQcV2(mp4Path, { expectedWidth = 1080, expectedHeight = 1920, expectedFps = 30, expectedDuration = null, targetLufs = -14.0, lufsTolerance = 1.5, maxTruePeakDbfs = -0.8 } = {}) {
  const abs = path.resolve(mp4Path);
  if (!fs.existsSync(abs)) {
    return { ok: false, error: `Missing MP4: ${abs}` };
  }
  const stat = fs.statSync(abs);
  const probeRaw = execFileSync("ffprobe", [
    "-v", "error", "-print_format", "json",
    "-show_format", "-show_streams", abs,
  ], { encoding: "utf8" });
  const probe = JSON.parse(probeRaw);
  const vs = (probe.streams || []).find((s) => s.codec_type === "video") || {};
  const as = (probe.streams || []).find((s) => s.codec_type === "audio") || {};
  const [fNum, fDen] = String(vs.r_frame_rate || "0/1").split("/").map(Number);
  const fps = fDen > 0 ? Number((fNum / fDen).toFixed(3)) : 0;
  const vDur = Number(vs.duration || probe.format?.duration || 0);
  const aDur = Number(as.duration || probe.format?.duration || 0);
  const avMismatch = Number(Math.abs(vDur - aDur).toFixed(3));

  // Loudness & true peak via ebur128
  const ebOut = (() => {
    try {
      execFileSync("ffmpeg", ["-hide_banner", "-nostats", "-i", abs, "-af", "ebur128=peak=true", "-f", "null", "-"], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
      return "";
    } catch (e) {
      return e.stderr || "";
    }
  })();
  // ffmpeg prints ebur128 to stderr even on exit code 0!
  const ebFull = runFfmpeg(["-hide_banner", "-nostats", "-i", abs, "-af", "ebur128=peak=true", "-f", "null", "-"]);
  const ebLog = ebFull || ebOut;
  let ebStderr = "";
  try {
    const r = execFileSync("sh", ["-c", `ffmpeg -hide_banner -nostats -i ${JSON.stringify(abs)} -af ebur128=peak=true -f null - 2>&1`], { encoding: "utf8" });
    ebStderr = r;
  } catch (e) {
    ebStderr = (e.stdout || "") + (e.stderr || "");
  }
  const ebSummary = ebStderr.includes("Summary:") ? ebStderr.split("Summary:").pop() : ebStderr;
  const lufsMatch = ebSummary.match(/I:\s*(-?\d+(?:\.\d+)?)\s*LUFS/);
  const lraMatch = ebSummary.match(/LRA:\s*(\d+(?:\.\d+)?)\s*LU/);
  const tpMatch = ebSummary.match(/Peak:\s*(-?\d+(?:\.\d+)?)\s*dBFS/);
  const integratedLufs = lufsMatch ? Number(lufsMatch[1]) : null;
  const lraLu = lraMatch ? Number(lraMatch[1]) : null;
  const truePeakDbfs = tpMatch ? Number(tpMatch[1]) : null;

  const diagLog = (() => {
    try {
      return execFileSync("sh", ["-c", `ffmpeg -hide_banner -nostats -i ${JSON.stringify(abs)} -vf "blackdetect=d=0.1:pix_th=0.04,freezedetect=n=-60dB:d=1.2,cropdetect=24:2:0" -f null - 2>&1`], { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
    } catch (e) {
      return (e.stdout || "") + (e.stderr || "");
    }
  })();
  const blackEvents = (diagLog.match(/black_start:[^\n]+/g) || []).length;
  const freezeEvents = (diagLog.match(/freeze_start:[^\n]+/g) || []).length;
  const crops = diagLog.match(/crop=\d+:\d+:\d+:\d+/g) || [];
  const cropCounts = {};
  for (const c of crops) cropCounts[c] = (cropCounts[c] || 0) + 1;
  const dominantCrop = Object.entries(cropCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
  const expectedCropPrefix = `crop=${expectedWidth}:${expectedHeight}:0:0`;
  const unexpectedBlackBars = dominantCrop !== null && dominantCrop !== expectedCropPrefix &&
    (() => {
      const m = dominantCrop.match(/crop=(\d+):(\d+):(\d+):(\d+)/);
      if (!m) return false;
      const [, cw, ch] = m.map(Number);
      return cw < expectedWidth - 16 || ch < expectedHeight - 16;
    })();

  const checks = {
    resolutionOk: vs.width === expectedWidth && vs.height === expectedHeight,
    fpsOk: Math.abs(fps - expectedFps) <= 0.05,
    codecH264Ok: vs.codec_name === "h264",
    pixFmtYuv420pOk: vs.pix_fmt === "yuv420p",
    bt709Tagged: vs.color_primaries === "bt709" && vs.color_transfer === "bt709" && vs.color_space === "bt709",
    audioPresent: as.codec_name === "aac" && Number(as.sample_rate) === 48000 && Number(as.channels) === 2,
    avSyncOk: avMismatch <= 0.15,
    durationOk: expectedDuration === null ? vDur > 0 : Math.abs(vDur - expectedDuration) <= 0.8,
    loudnessOk: integratedLufs !== null && Math.abs(integratedLufs - targetLufs) <= lufsTolerance,
    noClippingOk: truePeakDbfs !== null && truePeakDbfs <= maxTruePeakDbfs,
    noBlackFrames: blackEvents === 0,
    noLongFreezes: freezeEvents === 0,
    noUnexpectedBlackBars: !unexpectedBlackBars,
  };
  const allObjectivePass = Object.values(checks).every(Boolean);

  return {
    schemaVersion: "24.1.0",
    file: abs,
    fileBytes: stat.size,
    objectivePass: allObjectivePass,
    checks,
    metrics: {
      width: vs.width,
      height: vs.height,
      fps,
      nbFrames: Number(vs.nb_frames || 0),
      videoDurationSec: Number(vDur.toFixed(3)),
      audioDurationSec: Number(aDur.toFixed(3)),
      avMismatchSec: avMismatch,
      bitrateBps: Number(probe.format?.bit_rate || 0),
      colorPrimaries: vs.color_primaries || null,
      colorTransfer: vs.color_transfer || null,
      colorSpace: vs.color_space || null,
      integratedLufs,
      lraLu,
      truePeakDbfs,
      blackEvents,
      freezeEvents,
      dominantCrop,
    },
    subjectiveReviewStatus: "HUMAN_VISUAL_INSPECTION_REQUIRED",
    disclaimer: "Automated QC V2 validates technical container, signal, and temporal invariants only — it CANNOT assign subjective visual quality scores.",
  };
}
