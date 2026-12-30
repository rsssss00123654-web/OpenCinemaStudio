/**
 * explainer-video · core/render/gpu-job-controller-v11.mjs
 * Provider-neutral distributed GPU job queue & manifest manager.
 * Central Google Cloud VM controller dispatching shot-level jobs to Kaggle / Colab workers.
 * Never treats dual Tesla T4 GPUs as a unified 30 GB VRAM device; enforces quotas & retries.
 */
import crypto from "node:crypto";

export function createJobManifest({
  jobId = `v11_${Date.now()}`,
  provider = "colab",
  shots = [],
  requiresGpu = true,
  maxRetries = 2,
  timeoutSec = 600,
  allowPaid = false,
} = {}) {
  if (allowPaid) throw new Error("Paid GPU execution blocked unless explicitly approved outside manifest default.");
  const normalizedShots = shots.map((s, idx) => ({
    id: s.id || `shot_${idx}`,
    renderer: s.renderer || "threejs",
    frames: Number(s.frames || 90),
    workerSlot: idx, // independent single-GPU worker slot (never assumes unified 30 GB VRAM)
    status: "pending",
    attempts: 0,
    maxRetries,
    checkpointPath: `checkpoints/${s.id || `shot_${idx}`}.done`,
  }));
  const digest = crypto.createHash("sha256").update(JSON.stringify({ jobId, provider, normalizedShots })).digest("hex").slice(0, 16);
  return {
    schemaVersion: "11.0.0",
    jobId,
    provider,
    digest,
    requiresGpu,
    unifiedMultiGpuVram: false,
    timeoutSec,
    status: "queued",
    shots: normalizedShots,
    createdAt: new Date().toISOString(),
  };
}

export function transitionShotState(manifest, shotId, event, detail = {}) {
  const shot = manifest.shots.find((s) => s.id === shotId);
  if (!shot) throw new Error(`Unknown shotId: ${shotId}`);
  if (event === "start") {
    shot.status = "running";
    shot.attempts += 1;
    shot.lastHeartbeatAt = new Date().toISOString();
  } else if (event === "heartbeat") {
    shot.lastHeartbeatAt = new Date().toISOString();
  } else if (event === "complete") {
    shot.status = "completed";
    shot.outputSha256 = detail.sha256 || null;
  } else if (event === "fail") {
    shot.lastError = detail.error || "unknown_error";
    shot.status = shot.attempts <= shot.maxRetries ? "retry_pending" : "failed";
  }
  const done = manifest.shots.every((s) => s.status === "completed");
  const failed = manifest.shots.some((s) => s.status === "failed");
  manifest.status = done ? "completed" : failed ? "failed" : "in_progress";
  return manifest;
}
