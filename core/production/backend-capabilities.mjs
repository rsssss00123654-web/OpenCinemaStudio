/**
 * explainer-video · core/production/backend-capabilities.mjs
 * Aggregates local CPU, Three.js ANGLE Vulkan, Blender 4.5 LTS, Colab, Kaggle,
 * and optional generative video capabilities without mutating existing defaults.
 */
import { DEFAULT_BACKEND_CAPABILITIES } from "../render/backend-manager.mjs";
import { probeBlenderCapabilities } from "../render/blender/blender-client.mjs";
import { detectLocalComfyUI } from "../render/generative/comfyui-client.mjs";

export function gatherStudioCapabilities({ includeBlenderProbe = true } = {}) {
  const blender = includeBlenderProbe ? probeBlenderCapabilities() : { ok: false, reason: "skipped" };
  const comfy = detectLocalComfyUI();
  return {
    threejs: { version: "0.170.0", backends: DEFAULT_BACKEND_CAPABILITIES },
    blender: {
      installed: Boolean(blender.installed),
      ok: Boolean(blender.ok),
      version: blender.blender || null,
      python: blender.python || null,
      numpy: blender.numpy || null,
      mpfbEnabled: Boolean(blender.mpfb?.[1]),
      rigifyEnabled: Boolean(blender.rigify?.[1]),
      gltfEnabled: Boolean(blender.gltf?.[1]),
      hasCuda: Boolean(blender.hasCuda),
      hasOptix: Boolean(blender.hasOptix),
      binary: blender.binary || null,
    },
    generative: {
      installed: comfy.installed,
      reason: comfy.reason,
      paidAllowed: false,
    },
  };
}
