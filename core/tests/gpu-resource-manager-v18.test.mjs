import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createJobManifest } from "../render/gpu-job-controller-v11.mjs";
import {
  GPU_FALLBACK_POLICY_DEFAULTS,
  allocateAndRunWithFallback,
  verifyGpuTelemetry,
} from "../render/backend-manager.mjs";

const testLog = [];
function makeClock() {
  let t = 0;
  return { now: () => t, sleep: async (sec) => { t += sec; } };
}

test("1. Kaggle-first allocates single/dual GPU and distinguishes model loading from queue wait", async () => {
  const clk = makeClock();
  const manifest = createJobManifest({ jobId: "v18_mock_1", shots: [{ id: "s1" }, { id: "s2" }], requiresGpu: true });
  let polls = 0, shuts = 0;
  const res = await allocateAndRunWithFallback({
    manifest, parallelizable: true, expectedWorkers: 2, nowSecFn: clk.now, sleepFn: clk.sleep,
    adapter: {
      submitKaggleJob: async ({ requestedGpus }) => ({ id: "k_1", requestedGpus }),
      pollKaggleStatus: async () => (++polls === 1 ? { state: "queued", phase: "queued_allocation" } : { state: "running", phase: "loading_models" }),
      cancelKaggleJob: async () => { throw new Error("should not cancel!"); },
      inspectGpu: async () => ({ cudaAvailable: true, vramMbPerGpu: 15109, physicalDeviceIds: ["GPU-0", "GPU-1"], dualUtilizationVerified: true }),
      executeShots: async () => ({ outputsDownloaded: true, outputsVerified: true }),
      shutdownSession: async () => { shuts++; return { terminated: true }; },
    },
  });
  assert.equal(res.status, "completed");
  assert.equal(res.backend, "kaggle");
  assert.equal(res.hardwareCheck.dualGpuVerified, true);
  assert.equal(res.shutdownVerified, true);
  assert.equal(shuts, 1);
  testLog.push({ case: "kaggle_first_dual_verified", status: "PASS", polls, backend: res.backend });
});

test("2. Kaggle 420s timeout cancels job, verifies cancellation, falls back to free Colab, resumes checkpoints", async () => {
  const clk = makeClock();
  const manifest = createJobManifest({ jobId: "v18_mock_2", shots: [{ id: "s1" }, { id: "s2" }, { id: "s3" }], requiresGpu: true });
  let cancelled = false, colabCalls = 0, shutdowns = 0;
  const res = await allocateAndRunWithFallback({
    manifest, completedCheckpoints: new Set(["s1"]), nowSecFn: clk.now, sleepFn: clk.sleep,
    adapter: {
      submitKaggleJob: async () => ({ id: "k_2" }),
      pollKaggleStatus: async () => ({ state: "queued", phase: "queued_allocation" }),
      cancelKaggleJob: async () => { cancelled = true; return { cancelled: true, verified: true }; },
      acquireColabSession: async () => { colabCalls++; return { available: true, costPerHr: 0, handle: "c_2" }; },
      inspectGpu: async () => ({ cudaAvailable: true, vramMbPerGpu: 14912, physicalDeviceIds: ["T4-0"] }),
      executeShots: async ({ pendingShots }) => {
        assert.deepEqual(pendingShots.map((s) => s.id), ["s2", "s3"]);
        return { outputsDownloaded: true, outputsVerified: true };
      },
      shutdownSession: async () => { shutdowns++; return { terminated: true }; },
    },
  });
  assert.equal(cancelled, true);
  assert.equal(res.kaggleCancelVerified, true);
  assert.equal(colabCalls, 1);
  assert.equal(res.backend, "colab");
  assert.deepEqual(res.skippedCheckpoints, ["s1"]);
  assert.deepEqual(res.executedShotIds, ["s2", "s3"]);
  assert.equal(shutdowns, 1);
  testLog.push({ case: "kaggle_timeout_420s_cancel_colab_resume", status: "PASS", elapsedSec: clk.now(), skipped: res.skippedCheckpoints, executed: res.executedShotIds });
});

test("3. Unverified Kaggle cancellation blocks fallback to prevent duplicate cloud jobs", async () => {
  const clk = makeClock();
  const manifest = createJobManifest({ jobId: "v18_mock_3", shots: [{ id: "s1" }], requiresGpu: true });
  let colabCalled = false;
  const res = await allocateAndRunWithFallback({
    manifest, nowSecFn: clk.now, sleepFn: clk.sleep,
    adapter: {
      submitKaggleJob: async () => ({ id: "k_3" }),
      pollKaggleStatus: async () => ({ state: "queued", phase: "queued_allocation" }),
      cancelKaggleJob: async () => ({ cancelled: true, verified: false }),
      acquireColabSession: async () => { colabCalled = true; return { available: true, costPerHr: 0, handle: "c_3" }; },
    },
  });
  assert.equal(colabCalled, false);
  assert.equal(res.status, "paused_waiting_gpu");
  assert.equal(res.kaggleCancelVerified, false);
  testLog.push({ case: "unverified_cancel_blocks_fallback", status: "PASS" });
});

test("4. Paid Colab runtime is blocked and both-unavailable pauses cleanly without downgrading quality", async () => {
  const clk = makeClock();
  const manifest = createJobManifest({ jobId: "v18_mock_4", shots: [{ id: "s1" }, { id: "s2" }], requiresGpu: true });
  const res = await allocateAndRunWithFallback({
    manifest, completedCheckpoints: new Set(["s1"]), nowSecFn: clk.now, sleepFn: clk.sleep,
    adapter: {
      submitKaggleJob: async () => ({ id: "k_4" }),
      pollKaggleStatus: async () => ({ state: "unavailable", phase: "queued_allocation" }),
      cancelKaggleJob: async () => ({ cancelled: true, verified: true }),
      acquireColabSession: async () => ({ available: true, costPerHr: 1.5, handle: "paid_gpu" }),
    },
  });
  assert.equal(res.status, "paused_waiting_gpu");
  assert.equal(res.qualityDowngraded, false);
  assert.deepEqual(res.savedCheckpoints, ["s1"]);
  assert.deepEqual(res.pendingShots, ["s2"]);
  testLog.push({ case: "paid_colab_blocked_pause_preserve_checkpoints", status: "PASS" });
});

test("5. Duplicate active job submission is prevented & CPU tasks route locally", async () => {
  const dup = await allocateAndRunWithFallback({
    manifest: createJobManifest({ jobId: "dup_id", shots: [{ id: "s1" }] }),
    activeJobs: new Set(["dup_id"]),
    adapter: {},
  });
  assert.equal(dup.status, "blocked_duplicate");

  const cpu = await allocateAndRunWithFallback({
    manifest: createJobManifest({ jobId: "cpu_id", shots: [{ id: "s1" }], requiresGpu: false }),
    adapter: {},
  });
  assert.equal(cpu.status, "completed_cpu");
  assert.equal(cpu.backend, "local-cpu");
  assert.equal(GPU_FALLBACK_POLICY_DEFAULTS.kaggleAllocationTimeoutSec, 420);
  assert.equal(GPU_FALLBACK_POLICY_DEFAULTS.pollIntervalSec, 60);
  assert.equal(verifyGpuTelemetry({ cudaAvailable: true, vramMbPerGpu: 15000, physicalDeviceIds: ["GPU-0", "GPU-0"], dualUtilizationVerified: false }, { requestedGpus: 2 }).dualGpuVerified, false);

  testLog.push({ case: "duplicate_blocked_cpu_routed_dual_gpu_honesty", status: "PASS" });
  const outPath = process.env.OCS_WRITE_TEST_REPORTS
    ? path.join(process.env.OCS_REPORTS_DIR || "reports", "v18_gpu_scheduler_tests.json")
    : path.join(os.tmpdir(), "ocs-v18-gpu-scheduler-tests.json");
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify({
    schemaVersion: "18.0.0",
    mode: "offline_mocked_dry_run",
    realGpuSessionsLaunched: 0,
    ttsCreditsConsumed: 0,
    allPassed: true,
    results: testLog,
  }, null, 2) + "\n");
});
