#!/usr/bin/env node
/**
 * explainer-video · core/render/direct-encode.mjs
 * Direct video encoding orchestration, lossless segment remux/concat,
 * FFmpeg NVENC alternative, checkpoint recovery, and ffprobe/PSNR/SSIM QA.
 *
 * Preserves existing JPEG rendering pipeline as explicit fallback (`jpeg_fallback`).
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";

export const DIRECT_ENCODE_MODES = Object.freeze([
  "webcodecs_mp4",
  "ffmpeg_nvenc",
  "jpeg_fallback",
]);

export function resolveEncodeMode(mode = "jpeg_fallback") {
  const m = String(mode || "jpeg_fallback").trim().toLowerCase();
  if (!DIRECT_ENCODE_MODES.includes(m)) {
    throw new Error(`Unknown encode mode "${mode}". Expected: ${DIRECT_ENCODE_MODES.join(", ")}`);
  }
  return m;
}

/**
 * Plans independently encoded video segments for checkpoint/resume recovery.
 * Skips segments whose IDs are already marked completed (and whose files exist on disk).
 */
export function planSegments({
  totalFrames,
  fps = 30,
  segmentFrames = null,
  outDir,
  completedIds = new Set(),
} = {}) {
  const segLen = Math.max(1, segmentFrames ?? fps * 6); // default 6-second independent segments
  const absDir = path.resolve(outDir);
  const doneSet = completedIds instanceof Set ? completedIds : new Set(completedIds);
  const segments = [];
  let idx = 0;
  for (let start = 0; start < totalFrames; start += segLen) {
    const end = Math.min(totalFrames, start + segLen);
    const id = `seg_${String(idx).padStart(4, "0")}_${start}_${end}`;
    const mp4Path = path.join(absDir, `${id}.mp4`);
    const h264Path = path.join(absDir, `${id}.h264`);
    const alreadyDone = doneSet.has(id) && fs.existsSync(mp4Path) && fs.statSync(mp4Path).size > 256;
    segments.push({ id, index: idx, startFrame: start, endFrame: end, frameCount: end - start, mp4Path, h264Path, skip: alreadyDone });
    idx++;
  }
  return segments;
}

export function saveSegmentCheckpoint(checkpointPath, state) {
  fs.mkdirSync(path.dirname(path.resolve(checkpointPath)), { recursive: true });
  fs.writeFileSync(checkpointPath, JSON.stringify({
    updatedAt: new Date().toISOString(),
    ...state,
  }, null, 2));
}

export function loadSegmentCheckpoint(checkpointPath) {
  if (!checkpointPath || !fs.existsSync(checkpointPath)) {
    return { completedIds: [], segments: {}, failed: {} };
  }
  try {
    return JSON.parse(fs.readFileSync(checkpointPath, "utf8"));
  } catch {
    return { completedIds: [], segments: {}, failed: {} };
  }
}

/**
 * Probes actual elementary H.264 color range & matrix before remuxing
 * so we NEVER stamp limited-range tags onto full-range (`yuvj420p` / `pc`) pixels.
 */
export function probeRawStreamColor(h264Path) {
  try {
    const raw = execFileSync("ffprobe", [
      "-v", "error", "-select_streams", "v:0",
      "-show_entries", "stream=pix_fmt,color_range,color_space,color_primaries,color_transfer",
      "-of", "json", path.resolve(h264Path),
    ], { encoding: "utf8" });
    const s = JSON.parse(raw).streams?.[0] || {};
    return {
      pixFmt: s.pix_fmt || null,
      colorRange: s.color_range || null,
      colorSpace: s.color_space || null,
      colorPrimaries: s.color_primaries || null,
      colorTransfer: s.color_transfer || null,
      isFullRange: s.color_range === "pc" || s.pix_fmt === "yuvj420p",
    };
  } catch {
    return { isFullRange: false, pixFmt: null, colorRange: null };
  }
}

/**
 * Remuxes a raw Annex-B `.h264` elementary stream into an MP4 container.
 * - Preserves TRUE pixel range (`pc` vs `tv`) with zero re-encode by default (`normalizeToTvRange=false`).
 * - When `normalizeToTvRange=true` and input is full-range (`yuvj420p`/`pc`), performs a genuine
 *   pixel-domain `pc -> tv` BT.709 conversion (never mislabels full-range pixels as limited!).
 */
export function remuxAnnexBToMp4({ h264Path, outMp4, fps = 30, tagBt709 = true, normalizeToTvRange = false, crf = 18 } = {}) {
  fs.mkdirSync(path.dirname(path.resolve(outMp4)), { recursive: true });
  const srcColor = probeRawStreamColor(h264Path);
  const fullRangeFlag = srcColor.isFullRange ? 1 : 0;

  if (normalizeToTvRange && srcColor.isFullRange) {
    // Genuine pixel-domain full (0..255) -> limited TV (16..235) BT.709 conversion
    execFileSync("ffmpeg", [
      "-y", "-v", "error", "-fflags", "+genpts", "-r", String(fps), "-i", path.resolve(h264Path),
      "-vf", "scale=in_range=full:out_range=limited:in_color_matrix=bt709:out_color_matrix=bt709,format=yuv420p",
      "-c:v", "libx264", "-preset", "fast", "-crf", String(crf),
      "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv",
      "-movflags", "+faststart", path.resolve(outMp4),
    ], { stdio: ["ignore", "pipe", "pipe"] });
    return { ok: true, outMp4: path.resolve(outMp4), sizeBytes: fs.statSync(outMp4).size, rangeAction: "converted_pc_to_tv", sourceColor: srcColor };
  }

  const baseArgs = [
    "-y", "-v", "error",
    "-fflags", "+genpts",
    "-r", String(fps),
    "-i", path.resolve(h264Path),
    "-c:v", "copy",
  ];
  // Match actual pixel range & transfer (13 = sRGB/IEC 61966-2-1 when full-range Chromium canvas)
  const trc = srcColor.colorTransfer === "iec61966-2-1" ? 13 : 1;
  const bsfArgs = tagBt709
    ? ["-bsf:v", `h264_metadata=colour_primaries=1:transfer_characteristics=${trc}:matrix_coefficients=1:video_full_range_flag=${fullRangeFlag}`]
    : [];
  const tailArgs = ["-movflags", "+faststart", path.resolve(outMp4)];
  try {
    execFileSync("ffmpeg", [...baseArgs, ...bsfArgs, ...tailArgs], { stdio: ["ignore", "pipe", "pipe"] });
  } catch {
    execFileSync("ffmpeg", [...baseArgs, ...tailArgs], { stdio: ["ignore", "pipe", "pipe"] });
  }
  return { ok: true, outMp4: path.resolve(outMp4), sizeBytes: fs.statSync(outMp4).size, rangeAction: srcColor.isFullRange ? "preserved_pc" : "preserved_tv", sourceColor: srcColor };
}

/**
 * Losslessly concatenates independently encoded MP4 segments (`-c:v copy`)
 * and optionally muxes 48 kHz stereo AAC audio keeping exact A/V sync.
 */
export function concatVideoSegments({ segmentPaths, outMp4, audioPath = null } = {}) {
  if (!segmentPaths || segmentPaths.length === 0) throw new Error("No video segments supplied for concat.");
  for (const sp of segmentPaths) {
    if (!fs.existsSync(sp) || fs.statSync(sp).size < 256) {
      throw new Error(`Missing or corrupt segment: ${sp}`);
    }
  }
  fs.mkdirSync(path.dirname(path.resolve(outMp4)), { recursive: true });
  const listPath = `${path.resolve(outMp4)}.concat.txt`;
  fs.writeFileSync(listPath, segmentPaths.map((p) => `file '${path.resolve(p).replace(/'/g, "'\\''")}'`).join("\n") + "\n");
  try {
    const args = ["-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", listPath];
    if (audioPath) args.push("-i", path.resolve(audioPath));
    args.push("-c:v", "copy");
    if (audioPath) {
      args.push("-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2", "-shortest");
    }
    args.push("-movflags", "+faststart", path.resolve(outMp4));
    execFileSync("ffmpeg", args, { stdio: ["ignore", "pipe", "pipe"] });
  } finally {
    if (fs.existsSync(listPath)) fs.unlinkSync(listPath);
  }
  return { ok: true, outMp4: path.resolve(outMp4), segmentCount: segmentPaths.length, sizeBytes: fs.statSync(outMp4).size };
}

export function buildFfmpegEncodeArgs({
  inputArgs,
  outMp4,
  fps = 30,
  bitrateMbps = null,
  crf = 18,
  useNvenc = true,
  preset = null,
  audioPath = null,
} = {}) {
  const args = ["-y", "-v", "error", ...inputArgs];
  if (audioPath) args.push("-i", path.resolve(audioPath));
  if (useNvenc) {
    args.push("-c:v", "h264_nvenc", "-preset", preset || "p4", "-rc", bitrateMbps ? "vbr" : "constqp");
    if (bitrateMbps) args.push("-b:v", `${bitrateMbps}M`, "-maxrate", `${Math.round(bitrateMbps * 1.4)}M`, "-bufsize", `${bitrateMbps * 2}M`);
    else args.push("-cq", String(crf));
  } else {
    args.push("-c:v", "libx264", "-preset", preset || "medium");
    if (bitrateMbps) args.push("-b:v", `${bitrateMbps}M`, "-maxrate", `${Math.round(bitrateMbps * 1.4)}M`, "-bufsize", `${bitrateMbps * 2}M`);
    else args.push("-crf", String(crf));
  }
  args.push(
    "-r", String(fps),
    "-pix_fmt", "yuv420p",
    "-colorspace", "bt709",
    "-color_primaries", "bt709",
    "-color_trc", "bt709",
    "-color_range", "tv",
  );
  if (audioPath) args.push("-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2", "-shortest");
  args.push("-movflags", "+faststart", path.resolve(outMp4));
  return args;
}

export function probeVideoQuality(mp4Path) {
  const raw = execFileSync("ffprobe", [
    "-v", "error",
    "-select_streams", "v:0",
    "-count_frames",
    "-show_entries", "stream=codec_name,profile,pix_fmt,width,height,r_frame_rate,nb_read_frames,duration,bit_rate,color_space,color_primaries,color_transfer,color_range",
    "-show_entries", "format=bit_rate,duration,size",
    "-of", "json",
    path.resolve(mp4Path),
  ], { encoding: "utf8" });
  const data = JSON.parse(raw);
  const v = data.streams?.[0] || {};
  const f = data.format || {};
  return {
    codec: v.codec_name || null,
    profile: v.profile || null,
    pixFmt: v.pix_fmt || null,
    width: Number(v.width || 0),
    height: Number(v.height || 0),
    frameRate: v.r_frame_rate || null,
    frames: Number(v.nb_read_frames || 0),
    durationSec: Number(v.duration || f.duration || 0),
    bitRateBps: Number(v.bit_rate || f.bit_rate || 0),
    colorSpace: v.color_space || null,
    colorPrimaries: v.color_primaries || null,
    colorTransfer: v.color_transfer || null,
    colorRange: v.color_range || null,
    sizeBytes: Number(f.size || fs.statSync(mp4Path).size),
  };
}

export function measurePsnrSsim(testPath, refPath) {
  const runFilter = (filt, re) => {
    const res = spawnSync("ffmpeg", [
      "-v", "info", "-i", path.resolve(testPath), "-i", path.resolve(refPath),
      "-lavfi", filt, "-f", "null", "-",
    ], { encoding: "utf8" });
    const txt = `${res.stdout || ""}\n${res.stderr || ""}`;
    const m = txt.match(re);
    return m ? Number(m[1]) : null;
  };
  return {
    psnrDb: runFilter("psnr", /average:([0-9.]+)/),
    ssim: runFilter("ssim", /All:([0-9.]+)/),
  };
}
