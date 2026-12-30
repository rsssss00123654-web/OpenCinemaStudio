/**
 * Universal Hybrid AI Studio V24.1 — Universal Visual Director & Incremental Build Graph
 * Shot-level routing across FLUX.2, LTX, Three.js, Blender, HyperFrames/MG, ECharts, 2.5D Parallax, FFmpeg.
 */
import fs from "node:fs";
import { computeFingerprint } from "../cache/content-cache-v24-1.mjs";

export const QUALITY_PROFILES = Object.freeze({
  FAST: {
    id: "FAST",
    textureMaxPx: 512,
    postprocessing: "minimal",
    maxGenerativeShots: 1,
    allowBlenderHero: false,
    shadowMapSize: 512,
    crf: 21,
    preset: "veryfast",
    targetWarmSec30s: [120, 240],
  },
  BALANCED: {
    id: "BALANCED",
    textureMaxPx: 1024,
    postprocessing: "moderate",
    maxGenerativeShots: 2,
    allowBlenderHero: false,
    shadowMapSize: 1024,
    crf: 18,
    preset: "fast",
    targetWarmSec30s: [240, 420],
  },
  CINEMATIC: {
    id: "CINEMATIC",
    textureMaxPx: 2048,
    postprocessing: "filmic",
    maxGenerativeShots: 3,
    allowBlenderHero: true,
    shadowMapSize: 2048,
    crf: 16,
    preset: "medium",
    targetWarmSec30s: [420, 720],
  },
});

export const VISUAL_STYLE_SPEC_DEFAULT = Object.freeze({
  palette: {
    bgDeep: "#070b12",
    graphite: "#131b28",
    silver: "#d8e1ec",
    muted: "#90a2ba",
    accent: "#3b9eff",
    accentBright: "#6fc8ff",
    gold: "#d8b467",
    copper: "#c87d55",
  },
  exposure: 1.15,
  contrast: 1.06,
  saturation: 1.06,
  highlightRolloff: "ACESFilmic",
  shadowFloor: 0.03,
  grainStrength: 0.015,
  sharpness: 0.35,
  typography: {
    display: "Inter, DejaVu Sans, sans-serif",
    hindi: "Noto Sans Devanagari, Inter, sans-serif",
    mono: "JetBrains Mono, DejaVu Sans Mono, monospace",
  },
  transitionDefault: "clean_cut_with_micro_fade",
});

export const CAMERA_MODES = Object.freeze([
  "macro_closeup",
  "slow_dolly",
  "orbit_reveal",
  "rack_focus",
  "top_down",
  "crane_motion",
  "exploded_view",
  "guided_walkthrough",
  "establishing",
  "comparison",
  "over_the_shoulder",
  "tracking",
  "static_explanatory",
  "detail_insert",
  "match_cut",
  "low_angle_macro",
]);

/**
 * V24.2 Adaptive Worker Selection grounded in measured benchmarks:
 * - CPU SwiftShader saturates 4 vCPUs inside 1 Chromium process (1w: 0.81fps vs 2w: 0.41fps).
 * - Verified Tesla T4 hardware GPU scales cleanly at 2 workers (25.92fps on V4 benchmark).
 */
export function computeAdaptiveWorkers({ isHardwareGpu = false, vramMb = 0, cpuCount = 4 } = {}) {
  if (!isHardwareGpu) return 1;
  if (vramMb >= 14000 && cpuCount >= 4) return 2;
  if (vramMb >= 10000) return 2;
  return 1;
}

/**
 * Selects the fastest, lowest-cost engine that satisfies accuracy & photorealism constraints.
 */
export function routeOptimalEngine(shot = {}, profile = QUALITY_PROFILES.BALANCED) {
  if (shot.preferredEngine) return shot.preferredEngine;
  if (shot.requiresFactualGeometry || shot.requiresExactMath) {
    if (shot.kind === "chart") return "echarts";
    if (shot.kind === "comparison" || shot.kind === "matrix" || shot.kind === "diagram") return "hyperframes_mg";
    return "threejs";
  }
  if (shot.requiresPhotorealMotion && profile.maxGenerativeShots > 0) return "flux2+ltx";
  if (shot.requiresPhotorealStill) return shot.hasDepthMotion ? "parallax_25d" : "flux2_still";
  if (shot.heroBlenderJustified && profile.allowBlenderHero) return "blender_cycles";
  return "threejs";
}

export function buildShotManifest(shot, { styleSpec = VISUAL_STYLE_SPEC_DEFAULT, profile = "BALANCED", width = 1080, height = 1920, fps = 30, rendererVersion = "three@0.170.0" } = {}) {
  const prof = typeof profile === "string" ? (QUALITY_PROFILES[profile] || QUALITY_PROFILES.BALANCED) : profile;
  const engine = routeOptimalEngine(shot, prof);
  const start = Number(shot.start ?? 0);
  const end = Number(shot.end ?? start + (shot.durationSec ?? 3));
  const durationSec = Number((end - start).toFixed(3));
  const manifestCore = {
    id: shot.id,
    narrativePurpose: shot.narrativePurpose || "explain",
    visualSubject: shot.visualSubject || shot.id,
    start,
    end,
    durationSec,
    voRange: shot.voRange || [start, end],
    scriptSegment: shot.scriptSegment || "",
    engine,
    camera: {
      mode: CAMERA_MODES.includes(shot.camera?.mode) ? shot.camera.mode : "static_explanatory",
      movement: shot.camera?.movement || "smooth_ease_in_out",
      dof: Boolean(shot.camera?.dof && !shot.requiresExactMath),
      focusTarget: shot.camera?.focusTarget || [0, 0, 0],
    },
    lighting: shot.lighting || "dark_tech_docu",
    materials: shot.materials || [],
    composition: {
      aspect: width < height ? "9:16" : width > height ? "16:9" : "1:1",
      safeProfile: shot.composition?.safeProfile || (width < height ? "youtube_shorts_9x16" : "youtube_16x9"),
      subjectOccupancyTarget: shot.composition?.subjectOccupancyTarget || [0.32, 0.72],
    },
    assetRefs: shot.assetRefs || [],
    accuracy: {
      factualRequired: Boolean(shot.requiresFactualGeometry || shot.requiresExactMath),
      conceptualDisclaimer: shot.conceptualDisclaimer || null,
      claims: shot.claims || [],
    },
    transition: shot.transition || { type: styleSpec.transitionDefault, durationSec: 0.12 },
    qualityProfile: prof.id,
    resolution: [width, height],
    fps,
    seed: shot.seed ?? 0,
    rendererVersion,
    styleHash: computeFingerprint(styleSpec, "24.1.0").slice(0, 12),
    regenerationRules: {
      invalidateOnVoChange: true,
      invalidateOnScriptChange: true,
      invalidateOnAssetChange: true,
      allowOverlayOnlyRebuild: true,
      allowRegradeOnly: true,
    },
  };
  const cacheFingerprint = computeFingerprint(manifestCore, "24.1.0");
  return { ...manifestCore, cacheFingerprint };
}

/**
 * Dependency-aware incremental build planner.
 * Determines exact minimal actions: reuse | render-shot | rebuild-overlays | regrade | replace-vo.
 */
export function planIncrementalBuild(prevShots = [], nextShots = [], { existingFiles = new Map(), forceMode = null } = {}) {
  const prevById = new Map(prevShots.map((s) => [s.id, s]));
  const plan = [];
  for (const next of nextShots) {
    const prev = prevById.get(next.id);
    const outPath = existingFiles.get(next.id);
    const hasFile = Boolean(outPath && fs.existsSync(outPath));
    if (forceMode === "overlays_only") {
      plan.push({ id: next.id, action: "rebuild_overlays_only", reason: "requested_overlays_only", reuseBaseVideo: hasFile });
      continue;
    }
    if (forceMode === "vo_only") {
      plan.push({ id: next.id, action: "replace_vo_only", reason: "requested_vo_only", reuseBaseVideo: hasFile });
      continue;
    }
    if (!prev || !hasFile) {
      plan.push({ id: next.id, action: "render_shot", reason: !prev ? "new_shot" : "missing_output", engine: next.engine });
      continue;
    }
    if (prev.cacheFingerprint === next.cacheFingerprint) {
      plan.push({ id: next.id, action: "reuse_cached", reason: "fingerprint_match", engine: next.engine, outputPath: outPath });
      continue;
    }
    // Check if ONLY styleHash changed -> regrade only
    const prevNoStyle = { ...prev, styleHash: null, cacheFingerprint: null };
    const nextNoStyle = { ...next, styleHash: null, cacheFingerprint: null };
    if (computeFingerprint(prevNoStyle) === computeFingerprint(nextNoStyle)) {
      plan.push({ id: next.id, action: "regrade_shot", reason: "style_only_change", reuseBaseVideo: true });
    } else {
      plan.push({ id: next.id, action: "render_shot", reason: "dependency_changed", engine: next.engine });
    }
  }
  const reuseCount = plan.filter((p) => p.action === "reuse_cached").length;
  return {
    totalShots: plan.length,
    reuseCount,
    regenerateCount: plan.length - reuseCount,
    cacheReuseRatio: plan.length ? Number((reuseCount / plan.length).toFixed(4)) : 0,
    actions: plan,
  };
}
