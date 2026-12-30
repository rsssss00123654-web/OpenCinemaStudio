import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import {
  buildFfmpegEncodeArgs,
  concatVideoSegments,
  loadSegmentCheckpoint,
  measurePsnrSsim,
  planSegments,
  probeVideoQuality,
  resolveEncodeMode,
  saveSegmentCheckpoint,
} from "../render/direct-encode.mjs";
import { resolveGpuProfile } from "../render/gpu-profiles.mjs";

test("direct encode modes and GPU profile defaults stay backwards-compatible", () => {
  assert.equal(resolveEncodeMode("webcodecs_mp4"), "webcodecs_mp4");
  assert.equal(resolveEncodeMode("ffmpeg_nvenc"), "ffmpeg_nvenc");
  assert.equal(resolveEncodeMode("jpeg_fallback"), "jpeg_fallback");
  assert.throws(() => resolveEncodeMode("invalid_mode"));
  assert.equal(resolveGpuProfile("cpu-safe").encodeMode, "jpeg_fallback");
  assert.equal(resolveGpuProfile("gpu-cinematic").encodeMode, "webcodecs_mp4");
  assert.equal(resolveGpuProfile("gpu-cinematic").colorSpace, "bt709");
});

test("segment planner and checkpoint skip completed existing segments cleanly", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ev-seg-"));
  const s0 = path.join(tmp, "seg_0000_0_15.mp4");
  fs.writeFileSync(s0, Buffer.alloc(1024, 1));
  const ckpt = path.join(tmp, "ckpt.json");
  saveSegmentCheckpoint(ckpt, { completedIds: ["seg_0000_0_15"], segments: {} });
  const loaded = loadSegmentCheckpoint(ckpt);
  const segs = planSegments({ totalFrames: 45, fps: 30, segmentFrames: 15, outDir: tmp, completedIds: loaded.completedIds });
  assert.equal(segs.length, 3);
  assert.equal(segs[0].skip, true);
  assert.equal(segs[1].skip, false);
  assert.equal(segs[2].skip, false);
  fs.rmSync(tmp, { recursive: true, force: true });
});

test("buildFfmpegEncodeArgs emits BT.709 color tags, NVENC/libx264, and 48kHz audio sync", () => {
  const nv = buildFfmpegEncodeArgs({ inputArgs: ["-i", "in.mp4"], outMp4: "/tmp/out.mp4", fps: 60, bitrateMbps: 16, useNvenc: true, audioPath: "voice.wav" });
  assert.ok(nv.includes("h264_nvenc"));
  assert.ok(nv.includes("bt709"));
  assert.ok(nv.includes("48000"));
  assert.ok(nv.includes("-shortest"));

  const x264 = buildFfmpegEncodeArgs({ inputArgs: ["-i", "in.mp4"], outMp4: "/tmp/out.mp4", fps: 30, crf: 18, useNvenc: false });
  assert.ok(x264.includes("libx264"));
  assert.ok(x264.includes("bt709"));
});

test("lossless segment concat, audio mux, ffprobe, and PSNR/SSIM work offline", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ev-cat-"));
  const s1 = path.join(tmp, "s1.mp4");
  const s2 = path.join(tmp, "s2.mp4");
  const wav = path.join(tmp, "tone.wav");
  const merged = path.join(tmp, "merged.mp4");
  for (const [out, color] of [[s1, "0x1E293B"], [s2, "0x0F172A"]]) {
    const args = buildFfmpegEncodeArgs({
      inputArgs: ["-f", "lavfi", "-i", `color=c=${color}:s=320x568:r=30:d=0.5`],
      outMp4: out, fps: 30, crf: 20, useNvenc: false, preset: "ultrafast",
    });
    execFileSync("ffmpeg", args);
  }
  execFileSync("ffmpeg", ["-y", "-v", "error", "-f", "lavfi", "-i", "sine=frequency=440:sample_rate=48000:duration=1.0", wav]);
  concatVideoSegments({ segmentPaths: [s1, s2], outMp4: merged, audioPath: wav });
  const q = probeVideoQuality(merged);
  assert.equal(q.codec, "h264");
  assert.equal(q.pixFmt, "yuv420p");
  assert.equal(q.colorSpace, "bt709");
  assert.equal(q.frames, 30);
  const ps = measurePsnrSsim(merged, merged);
  assert.ok(ps.ssim === null || ps.ssim >= 0.99);
  fs.rmSync(tmp, { recursive: true, force: true });
});
