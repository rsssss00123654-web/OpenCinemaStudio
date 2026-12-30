/**
 * explainer-video · core/render/hybrid-renderer.mjs
 * Coordinates hybrid per-shot render plans combining Three.js, Blender 4.5 LTS,
 * optional generative B-roll, and FFmpeg CFR/BT.709 compositing.
 */
import { validateHybridShotManifest, summarizeHybridPlan } from "./hybrid-blender.mjs";
import { routeShotList } from "../production/shot-router.mjs";
import { gatherStudioCapabilities } from "../production/backend-capabilities.mjs";

export function buildHybridProductionPlan(shots = [], { includeBlenderProbe = true } = {}) {
  const caps = gatherStudioCapabilities({ includeBlenderProbe });
  const routing = routeShotList(shots, caps);
  const mapped = shots.map((s, i) => ({
    ...s,
    renderer: s.renderer || (routing.decisions[i].renderer.startsWith("blender_cycles") ? "blender_cycles" : routing.decisions[i].renderer === "generative_optional" ? "archival_image" : routing.decisions[i].renderer),
  }));
  const validation = validateHybridShotManifest(mapped);
  return {
    ok: validation.ok,
    capabilities: caps,
    routing,
    summary: summarizeHybridPlan(mapped),
    validation,
    ffmpegNormalization: {
      fps: "60/1",
      fpsMode: "cfr",
      pixFmt: "yuv420p",
      colorSpace: "bt709",
      colorRange: "tv",
      audioSampleRate: 48000,
    },
  };
}
