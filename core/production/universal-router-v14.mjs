/**
 * explainer-video · core/production/universal-router-v14.mjs
 * Complete V14 genre-to-backend production router with honest missing-capability
 * reporting — NEVER silently falls back to an inappropriate backend or asset.
 */
export const GENRE_BACKEND_REQUIREMENTS_V14 = Object.freeze({
  scientific_explainer: { primary: ["threejs", "blender"],       optional: ["hyperframes"],     readyStatus: "VERIFIED" },
  engineering_anim:     { primary: ["threejs", "blender"],       optional: ["hyperframes"],     readyStatus: "VERIFIED" },
  comedy:               { primary: ["elevenlabs_approved", "blender"], optional: ["hyperframes"], readyStatus: "STATIC-ONLY VERIFIED" },
  family_drama:         { primary: ["elevenlabs_approved", "blender"], optional: ["hyperframes"], readyStatus: "STATIC-ONLY VERIFIED" },
  emotional_story:      { primary: ["elevenlabs_approved", "blender"], optional: ["hyperframes"], readyStatus: "STATIC-ONLY VERIFIED" },
  historical_doc:       { primary: ["blender", "maplibre"],      optional: ["hyperframes"],     readyStatus: "STATIC-ONLY VERIFIED" },
  geopolitics:          { primary: ["maplibre", "hyperframes"],  optional: ["echarts"],         readyStatus: "STATIC-ONLY VERIFIED" },
  finance_markets:      { primary: ["echarts", "hyperframes"],   optional: ["motion_canvas"],   readyStatus: "VERIFIED" },
  mathematics:          { primary: ["threejs", "manim"],         optional: ["motion_canvas"],   readyStatus: "PARTIAL_MANIM_BLOCKED" },
  educational_lecture:  { primary: ["hyperframes", "motion_canvas"], optional: ["threejs"],     readyStatus: "STATIC-ONLY VERIFIED" },
  product_ad:           { primary: ["blender", "hyperframes"],   optional: ["threejs"],         readyStatus: "STATIC-ONLY VERIFIED" },
  news:                 { primary: ["hyperframes", "echarts"],   optional: ["maplibre"],        readyStatus: "STATIC-ONLY VERIFIED" },
  software_tutorial:    { primary: ["hyperframes", "threejs"],   optional: ["motion_canvas"],   readyStatus: "VERIFIED" },
  nature_doc:           { primary: ["threejs", "blender"],       optional: ["comfyui"],         readyStatus: "OPTIONAL_GENAI_PENDING_GPU" },
  talking_head:         { primary: ["hyperframes"],              optional: ["musetalk", "liveportrait"], readyStatus: "OPTIONAL_GENAI_PENDING_GPU" },
});

export function routeProductionV14({ genre = "scientific_explainer", availableBackends = ["threejs", "blender", "hyperframes", "echarts", "maplibre", "motion_canvas", "elevenlabs_approved", "opentimelineio", "pyscenedetect", "whisperx"] } = {}) {
  const req = GENRE_BACKEND_REQUIREMENTS_V14[genre];
  if (!req) return { ok: false, genre, reason: "genre_not_in_v14_matrix", missing: [], silentFallback: false };
  const missing = req.primary.filter((b) => !availableBackends.includes(b));
  return {
    ok: missing.length === 0,
    genre,
    selectedBackends: req.primary.filter((b) => availableBackends.includes(b)),
    optionalBackends: req.optional,
    missingRequired: missing,
    readyStatus: missing.length === 0 ? req.readyStatus : "BLOCKED_MISSING_BACKEND",
    silentFallback: false,
  };
}
