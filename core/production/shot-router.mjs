/**
 * explainer-video · core/production/shot-router.mjs
 * Routes each shot to the best renderer (Three.js, Blender Cycles/Eevee, optional generative,
 * or FFmpeg composite) using capabilities, license constraints, and zero-paid-default policy.
 */
export function routeShot(shot = {}, caps = {}) {
  const type = String(shot.type || "explainer").toLowerCase();
  const requireDeterminism = shot.deterministic !== false;
  const allowGenerative = shot.allowGenerative === true && caps?.generative?.installed === true;

  if (["diagram", "exploded_cad", "motion_graphics", "scientific_explainer", "education"].includes(type)) {
    return { shotId: shot.id, renderer: "threejs", reason: "fast_deterministic_educational_graphics" };
  }
  if (["cinematic_hero_character", "complex_lighting_hero", "macro_material_hero"].includes(type)) {
    if (caps?.blender?.ok && (caps.blender.hasCuda || shot.allowCpuCycles)) {
      return {
        shotId: shot.id,
        renderer: caps.blender.hasCuda ? "blender_cycles_gpu" : "blender_cycles_cpu",
        reason: caps.blender.hasCuda ? "blender_gpu_available" : "blender_cpu_hero_approved",
      };
    }
    return { shotId: shot.id, renderer: "threejs", reason: "blender_gpu_unavailable_fallback_threejs" };
  }
  if (["atmospheric_broll"].includes(type) && !requireDeterminism && allowGenerative) {
    return { shotId: shot.id, renderer: "generative_optional", reason: "explicitly_enabled_non_deterministic_broll" };
  }
  if (type === "composite") {
    return { shotId: shot.id, renderer: "ffmpeg_composite", reason: "layer_mux_normalization" };
  }
  return { shotId: shot.id, renderer: "threejs", reason: "default_deterministic_engine" };
}

export function routeShotList(shots = [], caps = {}) {
  const decisions = shots.map((s) => routeShot(s, caps));
  const byRenderer = {};
  for (const d of decisions) byRenderer[d.renderer] = (byRenderer[d.renderer] || 0) + 1;
  return { totalShots: shots.length, byRenderer, decisions };
}
