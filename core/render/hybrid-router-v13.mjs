/**
 * explainer-video · core/render/hybrid-router-v13.mjs
 * Shot-level renderer router across Three.js, Blender, HyperFrames, Manim, ECharts,
 * MapLibre, optional ComfyUI, optional MuseTalk/LivePortrait, and FFmpeg compositing.
 */
import { GENRE_REGISTRY_V13 } from "../production/genre-registry.mjs";

export function selectBackendV13({ shot = {}, genre = "scientific_explainer", available = ["threejs", "blender", "ffmpeg"] } = {}) {
  const g = GENRE_REGISTRY_V13[genre] || GENRE_REGISTRY_V13.scientific_explainer;
  const want = shot.preferredRenderer || g.renderer || "threejs";
  const has = (b) => available.includes(b);

  if (want === "hybrid") {
    return has("blender") && shot.isHero ? { backend: "blender", reason: "hero_cinematic_shot" } : { backend: "threejs", reason: "hybrid_default_threejs" };
  }
  if (has(want)) return { backend: want, reason: `genre_preferred_${want}` };
  // Explicit honest fallback report — never silent!
  return { backend: has("threejs") ? "threejs" : "ffmpeg", reason: `fallback_from_unavailable_${want}`, silentFallback: false };
}
