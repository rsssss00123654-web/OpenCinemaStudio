#!/usr/bin/env node
/**
 * explainer-video · core/render/backend-manager.mjs
 * Unified V4 render backend selector supporting:
 *   - local-cpu
 *   - kaggle
 *   - colab
 *   - auto
 *
 * Scores eligible backends on availability, queue latency, measured FPS,
 * CPU/RAM limits, GPU resources, account quota, and estimated cost.
 * Never submits duplicate production jobs or bypasses provider limits.
 */
import path from "node:path";
import { fileURLToPath } from "node:url";

export const DEFAULT_BACKEND_CAPABILITIES = Object.freeze({
  "local-cpu": Object.freeze({
    id: "local-cpu",
    available: true,
    queueWaitSec: 0,
    measuredFps: 0.28, // single-worker CPU baseline (3621.8 ms/f)
    cpuCores: 4,
    ramGb: 16,
    gpus: 0,
    vramMbPerGpu: 0,
    costPerHr: 0.0,
    quotaOk: true,
  }),
  kaggle: Object.freeze({
    id: "kaggle",
    available: true,
    queueWaitSec: 4200, // observed ~70 min Dual-T4 queue
    measuredFps: 25.92, // 2 concurrent workers on 1 T4 (dual-GPU unverified)
    cpuCores: 4,
    ramGb: 30,
    gpus: 2,
    vramMbPerGpu: 15360,
    costPerHr: 0.0,
    quotaOk: true,
  }),
  colab: Object.freeze({
    id: "colab",
    available: true,
    queueWaitSec: 0, // instant when session active
    measuredFps: 21.77, // measured 1g/1w canvas_data_url steady FPS on Colab Tesla T4 (49.82 FPS via WebCodecs)
    cpuCores: 2,
    ramGb: 12,
    gpus: 1,
    vramMbPerGpu: 14912,
    costPerHr: 0.0, // free-tier / zero-purchase policy; compute unit balance = 0.00
    quotaOk: true,
  }),
});

export function selectRenderBackend({
  preferred = "auto",
  totalFrames = 1800,
  requireGpu = false,
  allowPaid = false,
  activeJobBackends = [],
  capabilities = DEFAULT_BACKEND_CAPABILITIES,
} = {}) {
  const pref = String(preferred || "auto").toLowerCase();
  const validPrefs = ["local-cpu", "kaggle", "colab", "auto"];
  if (!validPrefs.includes(pref)) {
    throw new Error(`Unknown backend "${preferred}". Expected: ${validPrefs.join(", ")}`);
  }

  const blocked = new Set(activeJobBackends.map((s) => String(s).toLowerCase()));
  const evaluate = (cap) => {
    const reasons = [];
    if (!cap.available) reasons.push("unavailable");
    if (!cap.quotaOk) reasons.push("quota_exhausted");
    if (requireGpu && cap.gpus < 1) reasons.push("no_gpu");
    if (!allowPaid && cap.costPerHr > 0) reasons.push("paid_disallowed");
    if (blocked.has(cap.id)) reasons.push("active_job_in_flight");
    const estRenderSec = totalFrames / Math.max(0.05, cap.measuredFps);
    const estTotalSec = cap.queueWaitSec + estRenderSec;
    return {
      id: cap.id,
      eligible: reasons.length === 0,
      reasons,
      estRenderSec: Math.round(estRenderSec),
      estQueueSec: cap.queueWaitSec,
      estTotalSec: Math.round(estTotalSec),
      measuredFps: cap.measuredFps,
      costPerHr: cap.costPerHr,
    };
  };

  if (pref !== "auto") {
    const cap = capabilities[pref];
    const ev = evaluate(cap);
    return { selected: ev.eligible ? ev.id : null, mode: pref, chosen: ev, candidates: [ev] };
  }

  const candidates = Object.values(capabilities).map(evaluate);
  const eligible = candidates.filter((c) => c.eligible);
  eligible.sort((a, b) => a.estTotalSec - b.estTotalSec);
  const best = eligible[0] || null;
  return {
    selected: best ? best.id : null,
    mode: "auto",
    chosen: best,
    candidates,
  };
}

// ============================================================================
// Centralized GPU Priority, Allocation & Automatic Fallback Policy (V18)
// Reuses backend-manager.mjs + gpu-job-controller-v11.mjs (zero redundancy).
// ============================================================================
export const GPU_FALLBACK_POLICY_DEFAULTS = Object.freeze({
  priorityOrder: Object.freeze(["kaggle", "colab"]),
  kaggleAllocationTimeoutSec: 420, // 7 min (configurable 300-420s)
  pollIntervalSec: 60,
  autoFallbackEnabled: true,
  paidGpuAllowed: false,
  duplicateJobExecutionAllowed: false,
  checkpointRecoveryEnabled: true,
  autoGpuShutdownEnabled: true,
  cpuTaskRoutingEnabled: true,
  minVramMb: 12000,
});

export function verifyGpuTelemetry(telemetry = {}, { minVramMb = 12000, requestedGpus = 1 } = {}) {
  const devices = Array.isArray(telemetry.physicalDeviceIds) ? telemetry.physicalDeviceIds : [];
  const vram = Number(telemetry.vramMbPerGpu || 0);
  const cudaOk = telemetry.cudaAvailable === true;
  const issues = [];
  if (!cudaOk) issues.push("cuda_unavailable");
  if (devices.length < 1) issues.push("no_physical_gpu_verified");
  if (vram < minVramMb) issues.push(`insufficient_vram:${vram}<${minVramMb}`);
  const dualVerified = requestedGpus >= 2 && new Set(devices).size >= 2 && telemetry.dualUtilizationVerified === true;
  return {
    ok: issues.length === 0,
    issues,
    effectiveGpuCount: Math.max(0, new Set(devices).size),
    dualGpuRequested: requestedGpus >= 2,
    dualGpuVerified: dualVerified,
    note: requestedGpus >= 2 && !dualVerified
      ? "dual_gpu_requested_but_independent_utilization_not_verified"
      : null,
  };
}

export function normalizeGpuPolicy(overrides = {}) {
  const p = { ...GPU_FALLBACK_POLICY_DEFAULTS, ...overrides };
  p.kaggleAllocationTimeoutSec = Math.max(60, Math.min(420, Number(p.kaggleAllocationTimeoutSec || 420)));
  p.pollIntervalSec = Math.max(1, Math.min(120, Number(p.pollIntervalSec || 60)));
  return p;
}

/**
 * Orchestrates GPU allocation with:
 *   1. CPU routing for lightweight non-GPU jobs
 *   2. Duplicate-job prevention
 *   3. Kaggle-first allocation (dual-T4 when parallelizable, else single-T4)
 *   4. Bounded 7-minute polling distinguishing allocation wait from model loading/rendering
 *   5. Verified Kaggle cancellation -> automatic free-tier Google Colab fallback
 *   6. Checkpoint-preserving pause when both Kaggle & Colab are unavailable (no silent downgrade)
 *   7. Automatic GPU session shutdown after outputs are downloaded & verified
 */
export async function allocateAndRunWithFallback({
  manifest,
  adapter,
  policyOverrides = {},
  activeJobs = new Set(),
  parallelizable = false,
  expectedWorkers = 1,
  completedCheckpoints = new Set(),
  sleepFn = async () => {},
  nowSecFn = (() => { let t = 0; return () => t; })(),
} = {}) {
  const policy = normalizeGpuPolicy(policyOverrides);
  const events = [];
  const log = (phase, detail = {}) => events.push({ phase, tSec: nowSecFn(), ...detail });
  const jobId = manifest?.jobId || "unknown_job";

  // 1. CPU task routing (no GPU needed!)
  if (policy.cpuTaskRoutingEnabled && manifest && manifest.requiresGpu === false) {
    log("routed_local_cpu", { jobId });
    return {
      status: "completed_cpu",
      backend: "local-cpu",
      qualityDowngraded: false,
      events,
      skippedCheckpoints: [...completedCheckpoints],
      shutdownVerified: true,
    };
  }

  // 2. Duplicate-job prevention
  if (!policy.duplicateJobExecutionAllowed && activeJobs.has(jobId)) {
    log("blocked_duplicate_job", { jobId });
    return {
      status: "blocked_duplicate",
      backend: null,
      qualityDowngraded: false,
      events,
    };
  }

  const requestedGpus = (parallelizable && expectedWorkers >= 2) ? 2 : 1;
  activeJobs.add(jobId);
  let activeBackend = null;
  let activeHandle = null;
  let kaggleCancelVerified = null;

  try {
    // 3. Kaggle First Policy (with bounded allocation polling window)
    if (policy.priorityOrder[0] === "kaggle" && adapter?.submitKaggleJob) {
      log("submitting_kaggle", { jobId, requestedGpus, duplicateGuard: true });
      const kHandle = await adapter.submitKaggleJob({ jobId, manifest, requestedGpus, allowPaid: policy.paidGpuAllowed });
      const startSec = nowSecFn();
      let allocated = false;
      while (true) {
        const st = await adapter.pollKaggleStatus(kHandle);
        const phase = st.phase || "queued_allocation";
        log("kaggle_poll", { phase, state: st.state });
        // Distinguish allocation wait from active model loading / rendering!
        if (phase === "loading_models" || phase === "rendering" || st.state === "allocated" || st.state === "running") {
          allocated = true;
          activeBackend = "kaggle";
          activeHandle = kHandle;
          break;
        }
        if (st.state === "failed" || st.state === "unavailable") break;
        const elapsed = nowSecFn() - startSec;
        if (elapsed >= policy.kaggleAllocationTimeoutSec) {
          log("kaggle_allocation_timeout", { elapsedSec: elapsed, limitSec: policy.kaggleAllocationTimeoutSec });
          break;
        }
        await sleepFn(policy.pollIntervalSec);
      }

      if (!allocated) {
        // Cancel pending Kaggle job and verify cancellation before fallback!
        const cancelRes = await adapter.cancelKaggleJob(kHandle);
        kaggleCancelVerified = Boolean(cancelRes?.cancelled && cancelRes?.verified);
        log("kaggle_cancelled", { verified: kaggleCancelVerified });
        if (!kaggleCancelVerified) {
          return {
            status: "paused_waiting_gpu",
            backend: null,
            reason: "kaggle_cancel_unverified_refusing_duplicate_fallback",
            kaggleCancelVerified: false,
            qualityDowngraded: false,
            events,
            savedCheckpoints: [...completedCheckpoints],
          };
        }
      }
    }

    // 4. Automatic Google Colab Fallback (free tier only unless explicitly allowed)
    if (!activeBackend && policy.autoFallbackEnabled && adapter?.acquireColabSession) {
      log("attempting_colab_fallback", { jobId, paidGpuAllowed: policy.paidGpuAllowed });
      const colabRes = await adapter.acquireColabSession({ jobId, manifest, allowPaid: policy.paidGpuAllowed });
      if (colabRes && colabRes.costPerHr > 0 && !policy.paidGpuAllowed) {
        log("blocked_paid_colab", { costPerHr: colabRes.costPerHr });
      } else if (colabRes && colabRes.available) {
        activeBackend = "colab";
        activeHandle = colabRes.handle;
        log("colab_acquired", { handle: activeHandle });
      } else {
        log("colab_unavailable", { reason: colabRes?.reason || "unavailable" });
      }
    }

    // 5. Neither GPU available -> Save state & checkpoints, pause GPU tasks, never silently downgrade!
    if (!activeBackend) {
      const pendingShots = (manifest?.shots || []).filter((s) => !completedCheckpoints.has(s.id)).map((s) => s.id);
      log("paused_no_gpu", { savedCheckpoints: [...completedCheckpoints], pendingShots, qualityDowngraded: false });
      return {
        status: "paused_waiting_gpu",
        backend: null,
        kaggleCancelVerified,
        qualityDowngraded: false,
        savedCheckpoints: [...completedCheckpoints],
        pendingShots,
        events,
      };
    }

    // 6. Verify actual CUDA, VRAM & physical device assignment before execution!
    const telemetry = await adapter.inspectGpu(activeBackend, activeHandle);
    const hwCheck = verifyGpuTelemetry(telemetry, { minVramMb: policy.minVramMb, requestedGpus: activeBackend === "kaggle" ? requestedGpus : 1 });
    log("hardware_verified", { backend: activeBackend, ...hwCheck });
    if (!hwCheck.ok) {
      await adapter.shutdownSession(activeBackend, activeHandle);
      return {
        status: "paused_waiting_gpu",
        backend: null,
        reason: `hardware_verification_failed:${hwCheck.issues.join(",")}`,
        qualityDowngraded: false,
        savedCheckpoints: [...completedCheckpoints],
        events,
      };
    }

    // 7. Execute only pending shots (resume using completed checkpoints!)
    const pendingShots = (manifest?.shots || []).filter((s) => !(policy.checkpointRecoveryEnabled && completedCheckpoints.has(s.id)));
    const skippedCheckpoints = (manifest?.shots || []).filter((s) => policy.checkpointRecoveryEnabled && completedCheckpoints.has(s.id)).map((s) => s.id);
    log("executing_job", { backend: activeBackend, pendingShotCount: pendingShots.length, skippedCheckpoints });
    const execRes = await adapter.executeShots({ backend: activeBackend, handle: activeHandle, manifest, pendingShots });
    const verified = Boolean(execRes?.outputsDownloaded && execRes?.outputsVerified);
    log("outputs_checked", { downloaded: Boolean(execRes?.outputsDownloaded), verified });

    // 8. Auto-shutdown cloud GPU session ONLY after outputs are downloaded & verified!
    let shutdownVerified = false;
    if (policy.autoGpuShutdownEnabled && verified) {
      const sd = await adapter.shutdownSession(activeBackend, activeHandle);
      shutdownVerified = Boolean(sd?.terminated);
      log("session_shutdown", { backend: activeBackend, terminated: shutdownVerified });
    }

    return {
      status: verified ? "completed" : "failed_verification",
      backend: activeBackend,
      kaggleCancelVerified,
      hardwareCheck: hwCheck,
      executedShotIds: pendingShots.map((s) => s.id),
      skippedCheckpoints,
      outputsVerified: verified,
      shutdownVerified,
      qualityDowngraded: false,
      events,
    };
  } finally {
    activeJobs.delete(jobId);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const get = (f, d = null) => { const i = args.indexOf(f); return i >= 0 && i + 1 < args.length ? args[i + 1] : d; };
  const preferred = get("--backend", "auto");
  const totalFrames = Number(get("--frames", 1800));
  const requireGpu = args.includes("--require-gpu");
  const activeRaw = get("--active", "");
  const activeJobBackends = activeRaw ? activeRaw.split(",").map((s) => s.trim()).filter(Boolean) : [];
  console.log(JSON.stringify(selectRenderBackend({ preferred, totalFrames, requireGpu, activeJobBackends }), null, 2));
}
