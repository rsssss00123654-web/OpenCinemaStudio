import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { planColabWorkers, prepareColabJob } from "../render/colab/colab-runner.mjs";
import { selectRenderBackend } from "../render/backend-manager.mjs";

test("planColabWorkers caps workers cleanly for 2 vCPU Colab T4 host", () => {
  const plan = planColabWorkers({ profile: "gpu-cinematic", cpuCores: 2, ramGb: 12, vramMb: 14912 });
  assert.equal(plan.backend, "colab");
  assert.equal(plan.workers, 1);
  assert.equal(plan.dualGpuVerified, false);
  assert.deepEqual(plan.gpuAssignments, [0]);
});

test("prepareColabJob creates dry-run secret-scanned package reusing V4 modules", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ev-colab-dry-"));
  const res = prepareColabJob({
    projectDir: "projects/jet-engine-hindi",
    outDir: tmp,
    profile: "gpu-fast",
    session: "explainer-gpu",
    extraIncludes: ["projects/asml-euv-hindi/screens.js"],
  });
  assert.equal(res.ok, true);
  assert.equal(res.mode, "dry-run");
  assert.ok(fs.existsSync(res.package.archivePath));
  assert.ok(res.sharedModules.includes("core/render/kaggle/nvidia-icd-bootstrap.py"));
  fs.rmSync(tmp, { recursive: true, force: true });
});

test("backend-manager selects fastest eligible backend, avoids duplicates and paid tiers", () => {
  const auto = selectRenderBackend({ preferred: "auto", totalFrames: 1800, requireGpu: true });
  assert.equal(auto.selected, "colab");

  const noColab = selectRenderBackend({ preferred: "auto", totalFrames: 1800, activeJobBackends: ["colab"] });
  assert.equal(noColab.selected, "kaggle");

  const paidBlocked = selectRenderBackend({
    preferred: "auto",
    totalFrames: 1800,
    allowPaid: false,
    capabilities: {
      colab: { id: "colab", available: true, queueWaitSec: 0, measuredFps: 30, cpuCores: 2, ramGb: 12, gpus: 1, vramMbPerGpu: 14912, costPerHr: 1.32, quotaOk: true },
      "local-cpu": { id: "local-cpu", available: true, queueWaitSec: 0, measuredFps: 0.28, cpuCores: 4, ramGb: 16, gpus: 0, vramMbPerGpu: 0, costPerHr: 0, quotaOk: true },
    },
  });
  assert.equal(paidBlocked.selected, "local-cpu");
});
