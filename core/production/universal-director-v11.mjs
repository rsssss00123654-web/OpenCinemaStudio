/**
 * explainer-video · core/production/universal-director-v11.mjs
 * Prompt -> structured multi-backend production plan for 19 distinct video genres.
 * Supports 9:16, 16:9, 1:1, 4:5 with genre-matched narrative arcs, audio profiles,
 * camera language, and shot-level routing (Three.js, Blender, HyperFrames, FFmpeg, optional GenAI).
 */

export const SUPPORTED_ASPECTS = Object.freeze({
  "9:16": { width: 1080, height: 1920, safeTop: 140, safeBottom: 280 },
  "16:9": { width: 1920, height: 1080, safeTop: 64,  safeBottom: 110 },
  "1:1":  { width: 1080, height: 1080, safeTop: 72,  safeBottom: 130 },
  "4:5":  { width: 1080, height: 1350, safeTop: 96,  safeBottom: 170 },
});

export const GENRE_BLUEPRINTS_V11 = Object.freeze({
  comedy_3d:         { beats: ["hook", "setup", "conflict", "escalation", "punchline", "cta"], audio: "comedy",      renderer: "threejs",     pacingSec: 3.4, camStyle: "whip_reaction" },
  cinematic_short:   { beats: ["hook", "setup", "conflict", "reveal", "resolution"],           audio: "cinematic",   renderer: "hybrid",      pacingSec: 4.5, camStyle: "dolly_slow" },
  educational:       { beats: ["hook", "setup", "explanation", "example", "reveal", "cta"],    audio: "education",   renderer: "threejs",     pacingSec: 4.2, camStyle: "clean_orbit" },
  historical_doc:    { beats: ["hook", "context", "escalation", "turning_point", "resolution"],audio: "documentary", renderer: "hybrid",      pacingSec: 4.8, camStyle: "ken_burns_dolly" },
  science_explainer: { beats: ["hook", "paradox", "mechanism", "scale_reveal", "resolution"],  audio: "documentary", renderer: "threejs",     pacingSec: 4.0, camStyle: "macro_cutaway" },
  cartoon_story:     { beats: ["hook", "setup", "mischief", "twist", "punchline"],             audio: "comedy",      renderer: "threejs",     pacingSec: 3.5, camStyle: "dynamic_medium" },
  horror_story:      { beats: ["hook", "unease", "escalation", "scare", "lingering_end"],      audio: "horror",      renderer: "hybrid",      pacingSec: 5.0, camStyle: "slow_creep" },
  emotional_story:   { beats: ["hook", "bond", "loss", "turning_point", "resolution"],         audio: "cinematic",   renderer: "hybrid",      pacingSec: 4.8, camStyle: "intimate_closeup" },
  kids_education:    { beats: ["hook", "question", "playful_demo", "recap", "cta"],            audio: "education",   renderer: "threejs",     pacingSec: 3.6, camStyle: "bright_wide" },
  product_ad:        { beats: ["hook", "problem", "hero_reveal", "benefit", "cta"],            audio: "ad",          renderer: "hybrid",      pacingSec: 2.5, camStyle: "macro_sweep" },
  wedding_invite:    { beats: ["opening", "couple_reveal", "date_venue", "blessing"],          audio: "cinematic",   renderer: "hyperframes", pacingSec: 4.2, camStyle: "elegant_glide" },
  news_explainer:    { beats: ["headline", "what_happened", "why_it_matters", "outlook"],      audio: "documentary", renderer: "hyperframes", pacingSec: 3.8, camStyle: "editorial_cut" },
  motivational:      { beats: ["hook", "struggle", "shift", "triumph", "cta"],                 audio: "cinematic",   renderer: "hybrid",      pacingSec: 3.6, camStyle: "rising_crane" },
  faceless_youtube:  { beats: ["hook", "setup", "escalation", "reveal", "cta"],                audio: "documentary", renderer: "threejs",     pacingSec: 4.0, camStyle: "variety_mix" },
  instagram_reel:    { beats: ["hook", "value_1", "value_2", "twist", "cta"],                  audio: "reel",        renderer: "threejs",     pacingSec: 2.8, camStyle: "punchy_cuts" },
  infographic:       { beats: ["hook", "metric_1", "comparison", "insight", "cta"],            audio: "education",   renderer: "hyperframes", pacingSec: 3.8, camStyle: "locked_grid" },
  data_viz:          { beats: ["hook", "baseline", "trend", "anomaly", "conclusion"],          audio: "education",   renderer: "hyperframes", pacingSec: 4.0, camStyle: "data_pan" },
  tech_demo:         { beats: ["hook", "architecture", "walkthrough", "benchmark", "cta"],     audio: "education",   renderer: "threejs",     pacingSec: 4.0, camStyle: "ui_and_cad" },
  music_viz:         { beats: ["intro", "build", "drop", "bridge", "outro"],                   audio: "reel",        renderer: "threejs",     pacingSec: 3.0, camStyle: "beat_reactive" },
});

export function buildUniversalProductionPlan({
  prompt = "",
  genre = "educational",
  aspect = "9:16",
  durationSec = 60,
  language = "hi",
  hasBlenderGpu = false,
  allowGenerative = false,
} = {}) {
  const bp = GENRE_BLUEPRINTS_V11[genre] || GENRE_BLUEPRINTS_V11.educational;
  const dims = SUPPORTED_ASPECTS[aspect] || SUPPORTED_ASPECTS["9:16"];
  const nBeats = bp.beats.length;
  const beatDur = Number((durationSec / nBeats).toFixed(2));

  const shots = bp.beats.map((beat, i) => {
    const start = Number((i * beatDur).toFixed(2));
    const end = Number((i === nBeats - 1 ? durationSec : (i + 1) * beatDur).toFixed(2));
    let shotRenderer = bp.renderer;
    if (bp.renderer === "hybrid") {
      shotRenderer = (i === 0 || beat === "hero_reveal" || beat === "reveal") && hasBlenderGpu
        ? "blender_cycles_gpu"
        : (allowGenerative && beat === "unease" ? "generative_optional" : "threejs");
    }
    return {
      id: `shot_${String(i + 1).padStart(2, "0")}_${beat}`,
      beat,
      start,
      end,
      durationSec: Number((end - start).toFixed(2)),
      renderer: shotRenderer,
      cameraPreset: i === 0 ? "closeup" : i % 3 === 1 ? "medium" : i % 3 === 2 ? "two_shot" : "reaction",
      camStyle: bp.camStyle,
      purpose: `${genre}:${beat}`,
    };
  });

  return {
    schemaVersion: "11.0.0",
    prompt,
    genre,
    language,
    aspect,
    dimensions: dims,
    durationSec,
    audioProfile: bp.audio,
    beatPacingSec: bp.pacingSec,
    shots,
    compositor: "ffmpeg_cfr_bt709",
    fullRenderTriggered: false,
  };
}
