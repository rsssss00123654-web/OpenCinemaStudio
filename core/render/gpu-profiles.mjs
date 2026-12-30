/**
 * explainer-video · core/render/gpu-profiles.mjs
 * V4 rendering backend & quality profiles (existing CPU default untouched!).
 */
export const GPU_PROFILES = Object.freeze({
  "cpu-safe": Object.freeze({
    id: "cpu-safe",
    backend: "local-cpu",
    gpuMode: "local-cpu",
    label: "CPU Safe (Default)",
    textureMaxPx: 1024,
    enableShadows: false,
    enablePostprocessing: false,
    enableVfx: false,
    enablePbr: true,
    enableHdri: true,
    antialias: true,
    workers: 1,
    maxWorkersPerGpu: 1,
    autoSelectWorkers: true,
    chunkSize: 30,
    captureMode: "playwright_screenshot",
    preferredCaptureFallback: "playwright_screenshot",
    encodeMode: "jpeg_fallback",
    encodeFallback: "jpeg_fallback",
    segmentFrames: 180,
    colorSpace: "bt709",
    verifyHardwareWebgl: false,
    allowCdpCapture: true,
    allowWebCodecs: false,
    allowNvenc: false,
    jpegQuality: 90,
    checkpointEveryFrames: 30,
  }),
  "gpu-fast": Object.freeze({
    id: "gpu-fast",
    backend: "kaggle-three-gpu",
    gpuMode: "single-t4",
    label: "GPU Fast (Single T4 Preview)",
    textureMaxPx: 1024,
    enableShadows: true,
    enablePostprocessing: false,
    enableVfx: false,
    enablePbr: true,
    enableHdri: true,
    antialias: true,
    workers: 2,
    maxWorkersPerGpu: 4,
    autoSelectWorkers: true,
    chunkSize: 90,
    captureMode: "async_cdp_writer",
    preferredCaptureFallback: "playwright_screenshot",
    encodeMode: "webcodecs_mp4",
    encodeFallback: "ffmpeg_nvenc",
    segmentFrames: 180,
    colorSpace: "bt709",
    verifyHardwareWebgl: true,
    allowCdpCapture: true,
    allowWebCodecs: true,
    allowNvenc: true,
    jpegQuality: 88,
    checkpointEveryFrames: 90,
  }),
  "gpu-cinematic": Object.freeze({
    id: "gpu-cinematic",
    backend: "kaggle-three-gpu",
    gpuMode: "dual-t4",
    label: "GPU Cinematic (Recommended for Kaggle T4)",
    textureMaxPx: 2048,
    enableShadows: true,
    enablePostprocessing: true,
    enableVfx: true,
    enablePbr: true,
    enableHdri: true,
    antialias: true,
    workers: 2,
    maxWorkersPerGpu: 4,
    autoSelectWorkers: true,
    chunkSize: 60,
    captureMode: "async_cdp_writer",
    preferredCaptureFallback: "playwright_screenshot",
    encodeMode: "webcodecs_mp4",
    encodeFallback: "ffmpeg_nvenc",
    segmentFrames: 180,
    colorSpace: "bt709",
    verifyHardwareWebgl: true,
    allowCdpCapture: true,
    allowWebCodecs: true,
    allowNvenc: true,
    jpegQuality: 92,
    checkpointEveryFrames: 60,
  }),
  "gpu-ultra": Object.freeze({
    id: "gpu-ultra",
    backend: "hybrid-three-blender-gpu",
    gpuMode: "dual-t4",
    label: "GPU Ultra (Selective Blender Hero Shots)",
    textureMaxPx: 4096,
    enableShadows: true,
    enablePostprocessing: true,
    enableVfx: true,
    enablePbr: true,
    enableHdri: true,
    antialias: true,
    workers: 2,
    maxWorkersPerGpu: 2,
    autoSelectWorkers: true,
    chunkSize: 30,
    captureMode: "cdp_capture_screenshot",
    preferredCaptureFallback: "playwright_screenshot",
    encodeMode: "ffmpeg_nvenc",
    encodeFallback: "jpeg_fallback",
    segmentFrames: 120,
    colorSpace: "bt709",
    verifyHardwareWebgl: true,
    allowCdpCapture: true,
    allowWebCodecs: false,
    allowNvenc: true,
    jpegQuality: 95,
    checkpointEveryFrames: 30,
  }),
});

export const V10_RENDER_PROFILES = Object.freeze({
  "character-cinematic": Object.freeze({
    id: "character-cinematic", backend: "colab-three-gpu", gpuMode: "single-t4",
    label: "V10 Character Cinematic (Skin/Eyes/Soft Shadows)", textureMaxPx: 2048,
    enableShadows: true, enablePostprocessing: true, enableVfx: false, enablePbr: true, enableHdri: true,
    antialias: true, workers: 1, maxWorkersPerGpu: 2, autoSelectWorkers: false, chunkSize: 60,
    captureMode: "canvas_data_url", preferredCaptureFallback: "playwright_screenshot",
    encodeMode: "webcodecs_mp4", encodeFallback: "ffmpeg_nvenc", segmentFrames: 360, colorSpace: "bt709",
    verifyHardwareWebgl: true, allowCdpCapture: true, allowWebCodecs: true, allowNvenc: true, jpegQuality: 92, checkpointEveryFrames: 60,
  }),
  "blender-eevee": Object.freeze({
    id: "blender-eevee", backend: "blender-4.5-lts", gpuMode: "egl-gpu-required",
    label: "V10 Blender 4.5 LTS Eevee Next", textureMaxPx: 2048,
    enableShadows: true, enablePostprocessing: false, enableVfx: false, enablePbr: true, enableHdri: true,
    antialias: true, workers: 1, maxWorkersPerGpu: 1, autoSelectWorkers: false, chunkSize: 30,
    captureMode: "png_sequence", preferredCaptureFallback: "png_sequence",
    encodeMode: "ffmpeg_nvenc", encodeFallback: "libx264", segmentFrames: 120, colorSpace: "bt709",
    verifyHardwareWebgl: false, allowCdpCapture: false, allowWebCodecs: false, allowNvenc: true, jpegQuality: 95, checkpointEveryFrames: 10,
  }),
  "blender-cycles": Object.freeze({
    id: "blender-cycles", backend: "blender-4.5-lts", gpuMode: "cuda-or-cpu",
    label: "V10 Blender 4.5 LTS Cycles (AgX)", textureMaxPx: 4096,
    enableShadows: true, enablePostprocessing: false, enableVfx: false, enablePbr: true, enableHdri: true,
    antialias: true, workers: 1, maxWorkersPerGpu: 1, autoSelectWorkers: false, chunkSize: 12,
    captureMode: "png_sequence", preferredCaptureFallback: "png_sequence",
    encodeMode: "ffmpeg_nvenc", encodeFallback: "libx264", segmentFrames: 60, colorSpace: "bt709",
    verifyHardwareWebgl: false, allowCdpCapture: false, allowWebCodecs: false, allowNvenc: true, jpegQuality: 95, checkpointEveryFrames: 4,
  }),
  "hybrid-cinematic": Object.freeze({
    id: "hybrid-cinematic", backend: "hybrid-three-blender-ffmpeg", gpuMode: "auto-per-shot",
    label: "V10 Hybrid (Three.js + Blender Hero + FFmpeg Composite)", textureMaxPx: 2048,
    enableShadows: true, enablePostprocessing: true, enableVfx: true, enablePbr: true, enableHdri: true,
    antialias: true, workers: 1, maxWorkersPerGpu: 2, autoSelectWorkers: true, chunkSize: 60,
    captureMode: "canvas_data_url", preferredCaptureFallback: "playwright_screenshot",
    encodeMode: "webcodecs_mp4", encodeFallback: "ffmpeg_nvenc", segmentFrames: 360, colorSpace: "bt709",
    verifyHardwareWebgl: true, allowCdpCapture: true, allowWebCodecs: true, allowNvenc: true, jpegQuality: 92, checkpointEveryFrames: 60,
  }),
});

export function listGpuProfiles() {
  return Object.values(GPU_PROFILES);
}

export function listAllRenderProfiles() {
  return [...Object.values(GPU_PROFILES), ...Object.values(V10_RENDER_PROFILES)];
}

export function resolveGpuProfile(name = "cpu-safe") {
  const key = String(name || "cpu-safe").trim().toLowerCase();
  const p = GPU_PROFILES[key] || V10_RENDER_PROFILES[key];
  if (!p) throw new Error(`Unknown GPU profile "${name}". Expected: ${[...Object.keys(GPU_PROFILES), ...Object.keys(V10_RENDER_PROFILES)].join(", ")}`);
  return p;
}

/**
 * Computes a RAM/VRAM-safe worker allocation plan for local or Kaggle hosts.
 * Never overclaims dual-GPU separation unless `dualGpuIsolated === true`.
 */
export function recommendWorkerPlan({
  profile = "gpu-cinematic",
  gpus = 1,
  dualGpuIsolated = false,
  ramGb = 16,
  vramMbPerGpu = 15360,
  sceneVramMb = 320,
  workerRamMb = 1400,
} = {}) {
  const p = typeof profile === "string" ? resolveGpuProfile(profile) : profile;
  if (p.backend === "local-cpu") {
    const safe = Math.max(1, Math.min(p.workers, Math.floor((ramGb * 1024 * 0.7) / workerRamMb)));
    return { profileId: p.id, activeGpus: 0, workers: safe, gpuAssignments: [], dualGpuVerified: false, captureMode: p.captureMode };
  }
  const activeGpus = gpus >= 2 && dualGpuIsolated ? 2 : 1;
  const maxByRam = Math.max(1, Math.floor((ramGb * 1024 * 0.8) / workerRamMb));
  const maxByVramPerGpu = Math.max(1, Math.floor((vramMbPerGpu * 0.8) / Math.max(128, sceneVramMb)));
  const maxByProfile = activeGpus * p.maxWorkersPerGpu;
  const workers = Math.max(1, Math.min(maxByRam, activeGpus * maxByVramPerGpu, maxByProfile));
  const gpuAssignments = Array.from({ length: workers }, (_, i) => (activeGpus === 2 ? i % 2 : 0));
  return {
    profileId: p.id,
    activeGpus,
    workers,
    workersPerGpu: Math.ceil(workers / activeGpus),
    gpuAssignments,
    dualGpuVerified: activeGpus === 2,
    captureMode: p.captureMode,
    chunkSize: p.chunkSize,
  };
}
