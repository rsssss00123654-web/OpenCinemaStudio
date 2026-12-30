/**
 * explainer-video · core/render/cinematic-profiles-v14.mjs
 * Renderer-independent genre-aware cinematic profiles for Three.js, Blender Cycles/AgX,
 * camera shot grammar, and color pipeline consistency (never one-size-fits-all!).
 */
export const CINEMATIC_PROFILES_V14 = Object.freeze({
  documentary_drama: {
    threejs: { toneMapping: "ACESFilmicToneMapping", exposure: 1.0, bloom: 0.08, contactShadows: true, envMapIntensity: 0.9 },
    blender: { engine: "CYCLES", viewTransform: "AgX", look: "Medium High Contrast", denoise: true, dofFstop: 2.8, softShadows: true },
    camera:  { focalMm: 50, shotGrammar: ["establishing", "two_shot", "ots_reverse", "reaction_closeup", "insert"], eyelineLock: true },
  },
  comedy_dialogue: {
    threejs: { toneMapping: "ACESFilmicToneMapping", exposure: 1.08, bloom: 0.05, contactShadows: true, envMapIntensity: 1.05 },
    blender: { engine: "CYCLES", viewTransform: "AgX", look: "None", denoise: true, dofFstop: 4.0, softShadows: true },
    camera:  { focalMm: 35, shotGrammar: ["medium_two_shot", "whip_reaction", "snap_closeup", "wide_payoff"], eyelineLock: true },
  },
  scientific_tech: {
    threejs: { toneMapping: "ACESFilmicToneMapping", exposure: 1.05, bloom: 0.16, contactShadows: true, envMapIntensity: 1.2 },
    blender: { engine: "CYCLES", viewTransform: "AgX", look: "High Contrast", denoise: true, dofFstop: 5.6, softShadows: true },
    camera:  { focalMm: 45, shotGrammar: ["establishing", "orbit", "cutawayReveal", "macroClose", "scaleTransition"], eyelineLock: false },
  },
  historical_epic: {
    threejs: { toneMapping: "ACESFilmicToneMapping", exposure: 0.95, bloom: 0.12, contactShadows: true, envMapIntensity: 0.85 },
    blender: { engine: "CYCLES", viewTransform: "AgX", look: "Punchy", denoise: true, dofFstop: 2.4, softShadows: true },
    camera:  { focalMm: 65, shotGrammar: ["low_angle_wide", "slow_dolly_in", "profile_closeup", "map_transition"], eyelineLock: true },
  },
});
