#!/usr/bin/env node
/**
 * OpenCinemaStudio · core/scripts/validate-env.mjs
 * Safe, zero-secret environment & dependency validator (`npm run doctor`).
 * Distinguishes required core dependencies from optional GPU/AI tools.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { getPaths, resolveCredentialStatus } from "../config/paths.mjs";
import { resolveBlenderBinary } from "../render/blender/blender-client.mjs";

function probeCmd(cmd, args = ["--version"]) {
  try {
    const out = execFileSync(cmd, args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 5000 });
    return { ok: true, version: out.trim().split(/\r?\n/)[0].slice(0, 80) };
  } catch {
    return { ok: false, version: null };
  }
}

function hasPkg(name) {
  return fs.existsSync(path.join(getPaths().repoRoot, "node_modules", name, "package.json"));
}

export function validateEnvironment({ checkGpu = false } = {}) {
  const paths = getPaths();
  const nodeMajor = Number(process.versions.node.split(".")[0]);
  const pkg = JSON.parse(fs.readFileSync(path.join(paths.repoRoot, "package.json"), "utf8"));
  const requiredPkgs = Object.keys(pkg.dependencies || {});
  const missingPkgs = requiredPkgs.filter((p) => !hasPkg(p));

  const ffmpeg = probeCmd("ffmpeg", ["-version"]);
  const ffprobe = probeCmd("ffprobe", ["-version"]);
  const python3 = probeCmd("python3", ["--version"]);
  const blenderBin = resolveBlenderBinary();
  const kaggleBin = [
    path.join(os.homedir(), ".kaggle-env/bin/kaggle"),
    "kaggle",
  ].find((p) => p === "kaggle" ? probeCmd("kaggle", ["--version"]).ok : fs.existsSync(p)) || null;
  const colabBin = [
    path.join(os.homedir(), ".local/bin/colab"),
    "colab",
  ].find((p) => p === "colab" ? probeCmd("colab", ["--version"]).ok : fs.existsSync(p)) || null;

  const credentials = {
    elevenlabs: resolveCredentialStatus("ELEVENLABS_API_KEY", "elevenlabs.key"),
    gemini: resolveCredentialStatus("GEMINI_API_KEY", "gemini.key"),
  };

  let gpu = null;
  if (checkGpu) {
    gpu = probeCmd("nvidia-smi", ["--query-gpu=name,memory.total", "--format=csv,noheader"]);
  }

  const coreOk = nodeMajor >= 18 && missingPkgs.length === 0 && ffmpeg.ok && ffprobe.ok;
  return {
    ok: coreOk,
    platform: `${process.platform}-${process.arch}`,
    node: process.versions.node,
    cpus: os.cpus().length,
    memoryGb: Number((os.totalmem() / (1024 ** 3)).toFixed(1)),
    required: {
      nodeGte18: nodeMajor >= 18,
      npmDependenciesInstalled: missingPkgs.length === 0,
      missingPackages: missingPkgs,
      ffmpeg: ffmpeg.ok,
      ffmpegVersion: ffmpeg.version,
      ffprobe: ffprobe.ok,
    },
    optional: {
      python3: python3.ok ? python3.version : false,
      blender: blenderBin || false,
      kaggleCli: Boolean(kaggleBin),
      colabCli: Boolean(colabBin),
      gpuCheck: checkGpu ? gpu : "skipped (pass --gpu to probe nvidia-smi)",
    },
    credentials,
    paths,
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const checkGpu = process.argv.includes("--gpu");
  const report = validateEnvironment({ checkGpu });
  console.log(JSON.stringify(report, null, 2));
  process.exit(report.ok ? 0 : 1);
}
