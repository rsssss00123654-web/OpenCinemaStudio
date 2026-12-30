/**
 * explainer-video · core/render/hybrid-blender.mjs
 * V7 Optional Hybrid Rendering Architecture coordinator.
 *
 * Allows combining the best renderer per shot in a single deterministic film:
 *   - threejs          (3D mechanical/scientific scenes)
 *   - glsl_raymarch    (relativity, lensing, volumetric plasma)
 *   - blender_cycles   (optional offline photoreal hero shots when Blender GPU/CPU is appropriate)
 *   - archival_image   (licensed NASA/ESA/EHT observational photography with Ken Burns motion)
 *   - editorial_motion (HTML5 Canvas diagrams, animated clocks, typography)
 *   - ffmpeg_composite (lossless CFR mastering & layered audio muxing)
 *
 * Keeps existing Three.js / WebCodecs / Colab / Kaggle / CPU pipeline completely unchanged!
 */
import { execFileSync } from "node:child_process";

export const HYBRID_RENDERERS = Object.freeze([
  "threejs",
  "glsl_raymarch",
  "blender_cycles",
  "blender_eevee",
  "archival_image",
  "editorial_motion",
  "ffmpeg_composite",
]);

export function probeLocalBlender() {
  try {
    const out = execFileSync("blender", ["--version"], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    const first = (out || "").split("\n")[0].trim();
    const m = first.match(/Blender\s+([0-9.]+)/i);
    return { installed: true, version: m ? m[1] : first, banner: first };
  } catch {
    return { installed: false, version: null, banner: null };
  }
}

export function validateHybridShotManifest(shots = []) {
  const issues = [];
  for (let i = 0; i < shots.length; i++) {
    const s = shots[i];
    if (!s.id) issues.push(`Shot[${i}] missing id`);
    if (!HYBRID_RENDERERS.includes(s.renderer)) {
      issues.push(`Shot[${s.id || i}] unknown renderer "${s.renderer}"`);
    }
    if (typeof s.start !== "number" || typeof s.end !== "number" || s.end <= s.start) {
      issues.push(`Shot[${s.id || i}] invalid start/end range`);
    }
  }
  return { ok: issues.length === 0, count: shots.length, issues };
}

export function summarizeHybridPlan(shots = []) {
  const counts = {};
  for (const s of shots) {
    counts[s.renderer] = (counts[s.renderer] || 0) + 1;
  }
  return { totalShots: shots.length, byRenderer: counts };
}
