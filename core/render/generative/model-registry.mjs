/**
 * explainer-video · core/render/generative/model-registry.mjs
 * Registry of optional open-weight generative video models & T4 feasibility limits.
 * ZERO weights are downloaded automatically!
 */
export const GENERATIVE_MODELS = Object.freeze({
  "wan2.1-t2v-1.3b": Object.freeze({
    id: "wan2.1-t2v-1.3b",
    name: "Wan 2.1 T2V-1.3B (FP16 + umt5_xxl_fp8)",
    license: "Apache-2.0",
    commercialUse: true,
    minVramGb: 10,
    recommendedRamGb: 16,
    diskGb: 12,
    feasibleOnSingleT4: true,
    nativeRes: "832x480",
    maxFramesShort: 81,
    installedLocally: false,
  }),
  "wan2.1-i2v-14b-q4": Object.freeze({
    id: "wan2.1-i2v-14b-q4",
    name: "Wan 2.1 I2V-14B (GGUF Q4_K_M + FP8 T5 offload)",
    license: "Apache-2.0",
    commercialUse: true,
    minVramGb: 14,
    recommendedRamGb: 32,
    diskGb: 22,
    feasibleOnSingleT4: false, // technically possible but 15-30+ min/clip via CPU offload
    nativeRes: "832x480",
    maxFramesShort: 49,
    installedLocally: false,
  }),
  "hunyuan-video-13b": Object.freeze({
    id: "hunyuan-video-13b",
    name: "HunyuanVideo 13B",
    license: "Tencent Hunyuan Community License",
    commercialUse: false, // restricted jurisdictions/MAU; verify explicitly
    minVramGb: 24,
    recommendedRamGb: 32,
    diskGb: 30,
    feasibleOnSingleT4: false,
    nativeRes: "1280x720",
    maxFramesShort: 49,
    installedLocally: false,
  }),
});

export function checkGenerativeFeasibility(modelId, { vramGb = 0, ramGb = 15 } = {}) {
  const m = GENERATIVE_MODELS[modelId];
  if (!m) return { ok: false, reason: `unknown_model:${modelId}` };
  const ok = vramGb >= m.minVramGb && ramGb >= m.recommendedRamGb && m.feasibleOnSingleT4;
  return {
    ok,
    model: m,
    reason: ok ? "feasible" : (vramGb < m.minVramGb ? `insufficient_vram:${vramGb}<${m.minVramGb}` : `not_recommended_for_current_hardware:${modelId}`),
  };
}
