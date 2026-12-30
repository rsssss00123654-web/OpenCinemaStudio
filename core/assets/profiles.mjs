/**
 * explainer-video · core/assets/profiles.mjs
 * Optional, backwards-compatible Visual Quality Profiles for CPU rendering.
 * Does NOT change existing project defaults unless explicitly selected.
 */

export const QUALITY_PROFILES = Object.freeze({
  fast: Object.freeze({
    id: "fast",
    label: "Fast Preview",
    description: "Simplified geometry, lightweight lighting, 512px textures for quick drafts.",
    textureSize: "1k",
    hdriSize: "1k",
    maxTexturePx: 512,
    simplifyRatio: 0.45,
    simplifyError: 0.02,
    useMeshoptCompression: false,
    usePolyHavenTextures: false,
    useHdriEnvironment: false,
    useCsgCutaway: false,
    enableShadows: false,
    antialias: false,
    jpegQuality: 84,
    pixelRatio: 1,
    recommendedWorkers: 4,
    maxLights: 2,
    segmentScale: 0.6,
  }),
  cinematic: Object.freeze({
    id: "cinematic",
    label: "Cinematic (Recommended)",
    description: "Detailed subject-specific Sculta/CSG models, cached 1K PBR + HDRI, Theatre.js camera rig, CPU-balanced.",
    textureSize: "1k",
    hdriSize: "1k",
    maxTexturePx: 1024,
    simplifyRatio: 0.85,
    simplifyError: 0.005,
    useMeshoptCompression: true,
    usePolyHavenTextures: true,
    useHdriEnvironment: true,
    useCsgCutaway: true,
    enableShadows: false,
    antialias: true,
    jpegQuality: 90,
    pixelRatio: 1,
    recommendedWorkers: 4,
    maxLights: 4,
    segmentScale: 1.0,
  }),
  ultra: Object.freeze({
    id: "ultra",
    label: "Ultra Quality",
    description: "Higher-detail assets & 2K textures/HDRI where visibly justified. Benchmark CPU/RAM before full render.",
    textureSize: "2k",
    hdriSize: "2k",
    maxTexturePx: 2048,
    simplifyRatio: 1.0,
    simplifyError: 0.001,
    useMeshoptCompression: true,
    usePolyHavenTextures: true,
    useHdriEnvironment: true,
    useCsgCutaway: true,
    enableShadows: true,
    antialias: true,
    jpegQuality: 94,
    pixelRatio: 1,
    recommendedWorkers: 2,
    maxLights: 6,
    segmentScale: 1.35,
  }),
});

export const DEFAULT_PROFILE_ID = "cinematic";

export function resolveQualityProfile(name = DEFAULT_PROFILE_ID) {
  const key = String(name || DEFAULT_PROFILE_ID).trim().toLowerCase();
  const profile = QUALITY_PROFILES[key];
  if (!profile) {
    throw new Error(`Unknown quality profile "${name}". Expected one of: ${Object.keys(QUALITY_PROFILES).join(", ")}.`);
  }
  return profile;
}
