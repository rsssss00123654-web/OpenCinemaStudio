#!/usr/bin/env node
/**
 * explainer-video · core/render/colab/colab-runner.mjs
 * Modular Google Colab GPU rendering orchestrator reusing V4 modules:
 *   - core/render/kaggle/package-job.mjs
 *   - core/render/kaggle/nvidia-icd-bootstrap.py
 *   - core/render/kaggle/capture-pipeline.py
 *   - core/render/kaggle/adaptive-pool.py
 *   - core/render/kaggle/merge-frames.mjs
 *   - core/render/gpu-profiles.mjs
 *
 * Defaults to safe `--mode dry-run` (never allocates or starts billable runtimes silently).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { resolveGpuProfile, recommendWorkerPlan } from "../gpu-profiles.mjs";
import { packageRenderJob } from "../kaggle/package-job.mjs";
import { mergeFramesToMp4, validateFrameSequence } from "../kaggle/merge-frames.mjs";
import { downloadFromColab, execColabFile, getColabStatus, getColabUsage, stopColabSession, uploadToColab } from "./colab-client.mjs";

export function planColabWorkers({ profile = "gpu-cinematic", cpuCores = 2, ramGb = 12, vramMb = 14912, sceneVramMb = 320 } = {}) {
  const p = typeof profile === "string" ? resolveGpuProfile(profile) : profile;
  // Measured on Colab Standard T4 (2 vCPU): 1 worker = 21.77 FPS vs 2 workers = 15.39 FPS (CPU saturated at 100%).
  const cpuCap = Math.max(1, cpuCores <= 2 ? 1 : Math.floor(cpuCores / 2));
  const base = recommendWorkerPlan({ profile: p, gpus: 1, dualGpuIsolated: false, ramGb, vramMbPerGpu: vramMb, sceneVramMb });
  return {
    ...base,
    backend: "colab",
    workers: Math.min(base.workers, cpuCap),
    workersPerGpu: Math.min(base.workers, cpuCap),
    gpuAssignments: Array.from({ length: Math.min(base.workers, cpuCap) }, () => 0),
    cpuCores,
    ramGb,
    note: `Sized from measured Colab ${cpuCores} vCPU benchmark (1 worker optimal on 2 vCPU).`,
  };
}

export function prepareColabJob({
  projectDir,
  outDir,
  profile = "gpu-fast",
  session = "explainer-gpu",
  extraIncludes = [],
  totalFrames = 120,
  fps = 30,
  encodeMode = "webcodecs_mp4",
  segmentFrames = 180,
} = {}) {
  const p = resolveGpuProfile(profile);
  const absOut = path.resolve(outDir);
  fs.mkdirSync(absOut, { recursive: true });
  const pkg = packageRenderJob({
    projectDir,
    outDir: path.join(absOut, "package"),
    extraIncludes,
    jobConfig: {
      backend: "colab",
      session,
      profileId: p.id,
      totalFrames,
      fps,
      captureMode: p.captureMode,
      encodeMode,
      segmentFrames,
      colorSpace: p.colorSpace || "bt709",
    },
  });
  return {
    ok: true,
    mode: "dry-run",
    session,
    profile: p,
    encodeMode,
    segmentFrames,
    workerPlan: planColabWorkers({ profile: p }),
    package: pkg,
    sharedModules: [
      "core/render/kaggle/nvidia-icd-bootstrap.py",
      "core/render/kaggle/capture-pipeline.py",
      "core/render/kaggle/adaptive-pool.py",
      "core/runtime/webcodecs-encoder.js",
      "core/render/direct-encode.mjs",
    ],
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const get = (f, d = null) => { const i = args.indexOf(f); return i >= 0 && i + 1 < args.length ? args[i + 1] : d; };
  const mode = get("--mode", "dry-run");
  const session = get("--session", "explainer-gpu");

  if (mode === "dry-run") {
    const project = get("--project", "projects/jet-engine-hindi");
    const out = get("--out", "projects/jet-engine-v3-benchmark/colab_dry_run");
    const profile = get("--profile", "gpu-fast");
    const extraRaw = get("--extra", "projects/asml-euv-hindi/screens.js");
    console.log(JSON.stringify(prepareColabJob({
      projectDir: project,
      outDir: out,
      profile,
      session,
      extraIncludes: extraRaw ? extraRaw.split(",").map((s) => s.trim()).filter(Boolean) : [],
    }), null, 2));
  } else if (mode === "status") {
    console.log(getColabStatus(session));
    console.log(getColabUsage());
  } else if (mode === "upload") {
    const local = get("--local");
    const remote = get("--remote");
    if (!local || !remote) { console.error("Missing --local or --remote"); process.exit(1); }
    console.log(uploadToColab(local, remote, { session }));
  } else if (mode === "exec") {
    const file = get("--file");
    if (!file) { console.error("Missing --file"); process.exit(1); }
    console.log(execColabFile(file, { session, timeoutSec: Number(get("--timeout", 300)) }));
  } else if (mode === "download") {
    const remote = get("--remote");
    const local = get("--local");
    if (!remote || !local) { console.error("Missing --remote or --local"); process.exit(1); }
    console.log(downloadFromColab(remote, local, { session }));
  } else if (mode === "collect") {
    const remote = get("--remote");
    const out = get("--out");
    const expected = Number(get("--expected", 0));
    if (!remote || !out) { console.error("Missing --remote or --out"); process.exit(1); }
    console.log(downloadFromColab(remote, path.join(out, "frames.tar.gz"), { session }));
    if (expected > 0) {
      const val = validateFrameSequence(path.join(out, "frames"), expected);
      console.log(JSON.stringify({ validation: val }, null, 2));
      const audio = get("--audio");
      const outMp4 = get("--out-mp4");
      if (val.ok && outMp4) {
        console.log(JSON.stringify(mergeFramesToMp4({ framesDir: path.join(out, "frames"), audioPath: audio, outMp4 }), null, 2));
      }
    }
  } else if (mode === "stop") {
    console.log(stopColabSession(session));
  } else {
    console.error(`Unknown mode: ${mode}. Expected: dry-run | status | upload | exec | download | collect | stop`);
    process.exit(1);
  }
}
