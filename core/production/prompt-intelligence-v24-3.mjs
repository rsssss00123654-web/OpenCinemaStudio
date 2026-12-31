/**
 * Universal Hybrid AI Studio V24.3 — Prompt Intelligence & Multi-Engine Compiler
 * Transforms a topic + brief into an 18-part production plan and engine-specific configs
 * for FLUX.2, LTX-Video, Three.js, Blender, HyperFrames/MG, MapLibre, ElevenLabs, FFmpeg.
 * NEVER sends text-to-image prose directly to deterministic 3D/map engines!
 */
import { computeFingerprint } from "../cache/content-cache-v24-1.mjs";

export const GENRE_TEMPLATES = Object.freeze({
  historical_documentary: { palette: "warm_sepia_slate", lighting: "historical", pace: "measured", voiceTone: "solemn documentary narrator" },
  science_explainer: { palette: "deep_cobalt_graphite_silver", lighting: "dark_tech_docu", pace: "curious_clear", voiceTone: "warm confident science creator" },
  product_advertisement: { palette: "obsidian_titanium_accent", lighting: "product_reveal", pace: "crisp_confident", voiceTone: "modern minimal voice" },
  educational_video: { palette: "slate_ivory_cyan", lighting: "scientific_lab", pace: "steady_accessible", voiceTone: "friendly clear educator" },
  emotional_short_film: { palette: "warm_amber_teal", lighting: "character_closeup", pace: "intimate_paused", voiceTone: "expressive natural actor" },
  village_story: { palette: "terracotta_morning_gold", lighting: "natural_daylight", pace: "warm_grounded", voiceTone: "conversational storyteller" },
  travel_documentary: { palette: "coastal_blue_warm_sand", lighting: "outdoor_docu", pace: "sweeping_breathed", voiceTone: "evocative travel host" },
});

/**
 * Compiles a structured shot specification into separate engine-native payloads.
 */
export function compileShotPromptsV243(shot, { visualBible = {}, fps = 30, resolution = [1080, 1920], rendererVersion = "v24.3" } = {}) {
  const paletteDesc = visualBible.paletteDescription || "restrained natural documentary color palette";
  const engine = shot.engine;

  const base = {
    shotId: shot.id,
    narrativeIntent: shot.narrativeIntent,
    durationSec: Number((shot.end - shot.start).toFixed(3)),
    narrationSegment: shot.narrationSegment || "",
    subject: shot.subject,
    environment: shot.environment,
    visualAction: shot.visualAction,
    cameraAngle: shot.cameraAngle,
    cameraMovement: shot.cameraMovement,
    lens: shot.lens || "35mm cinema lens",
    composition: shot.composition,
    lighting: shot.lighting,
    materials: shot.materials || [],
    atmosphere: shot.atmosphere || "clean natural air",
    referenceImages: shot.referenceImages || [],
    continuityConstraints: shot.continuityConstraints || visualBible.continuityRules || [],
    engine,
    assetDependencies: shot.assetDependencies || [],
    seed: shot.seed ?? 243001,
    qualityProfile: shot.qualityProfile || "BALANCED",
    acceptanceCriteria: shot.acceptanceCriteria || ["physically plausible", "clear subject hierarchy", "no unwanted text"],
    // V24.4 Prompt Intelligence V2 additions (strictly backwards-compatible)
    factualContent: shot.factualContent || "",
    physicalStructure: shot.physicalStructure || "",
    referenceAssets: shot.referenceAssets || [],
    objectScale: shot.objectScale || "",
    surfaceCharacteristics: shot.surfaceCharacteristics || "",
    depthCues: shot.depthCues || "",
    subjectMotion: shot.subjectMotion || "",
    backgroundMotion: shot.backgroundMotion || "",
    repairRules: shot.repairRules || { maxRetries: 2, allowedLayers: ["prompts", "geometry", "materials", "lighting", "composition", "editing"] },
    promptVersion: shot.promptVersion || "v24.6.0",
    revisionReason: shot.revisionReason || null,
    // V24.6 explicit deterministic-text & scientific separation
    zeroAiTextEnforcement: shot.zeroAiTextEnforcement !== false,
    scientificConstraints: shot.scientificConstraints || [],
    cameraTrajectory: shot.cameraTrajectory || shot.cameraMovement || "controlled_push_in",
    temporalConsistency: shot.temporalConsistency || "locked_geometry_and_lighting",
    startEndComposition: shot.startEndComposition || null,
  };

  // Engine-specific compiled payload (strict separation!)
  const enginePayloads = {};

  if (engine === "flux2" || engine === "flux2+ltx" || engine === "parallax_25d") {
    const fluxParts = [
      `Photorealistic documentary photograph of ${shot.subject}`,
      `in ${shot.environment}`,
      shot.visualAction ? `showing ${shot.visualAction}` : "",
      shot.cameraAngle ? `${shot.cameraAngle}` : "",
      shot.lens ? `shot on ${shot.lens}` : "",
      shot.composition ? `composition: ${shot.composition}` : "",
      shot.lighting ? `lighting: ${shot.lighting}` : "",
      shot.materials?.length ? `materials: ${shot.materials.join(", ")}` : "",
      shot.atmosphere ? `atmosphere: ${shot.atmosphere}` : "",
      `color palette: ${paletteDesc}`,
      `natural imperfections, authentic physical scale, zero text, zero logos, zero watermarks`,
    ].filter(Boolean);
    // Note: FLUX.2-klein-4B distilled uses cfg=1.0 (no separate negative prompt!)
    enginePayloads.flux2 = {
      model: "black-forest-labs/FLUX.2-klein-4B",
      width: shot.genSize?.[0] ?? 576,
      height: shot.genSize?.[1] ?? 1024,
      steps: 4,
      guidanceScale: 1.0,
      usesSeparateNegativePrompt: false,
      positivePrompt: fluxParts.join(", "),
      seed: shot.seed ?? 243001,
      referenceImages: shot.referenceImages || [],
    };
  }

  if (engine === "ltx" || engine === "flux2+ltx") {
    // Note: LTX-Video 0.9.8 distilled supports separate negative prompt + image conditioning!
    enginePayloads.ltx = {
      model: "Lightricks/LTX-Video/ltxv-2b-0.9.8-distilled.safetensors",
      width: shot.ltxSize?.[0] ?? 512,
      height: shot.ltxSize?.[1] ?? 768,
      numFrames: shot.ltxFrames ?? 97,
      fps: 24,
      steps: 8,
      guidanceScale: 1.0,
      usesSeparateNegativePrompt: true,
      motionPrompt: `${shot.motionInstruction || shot.cameraMovement}. Trajectory: ${base.cameraTrajectory}. Temporal consistency: ${base.temporalConsistency}. Stable geometry of ${shot.subject}, consistent ${shot.environment}, controlled speed, no sudden rotation or warping.`,
      negativePrompt: (shot.negativeConstraints || [
        "text", "watermark", "logo", "subtitles", "warped geometry", "flicker",
        "shaky handheld jitter", "cartoon CGI look", "deformed equipment", "unrealistic lasers",
      ]).join(", "),
      seed: shot.ltxSeed ?? ((shot.seed ?? 243001) + 100),
    };
  }

  if (engine === "threejs" || engine === "threejs_cutaway") {
    // Strictly structured scene parameters — NO T2I prose!
    enginePayloads.threejs = {
      sceneId: shot.threeSceneId || shot.id,
      lightingPreset: shot.lightingPreset || "dark_tech_docu",
      cameraTrack: {
        type: shot.cameraMovement,
        from: shot.cameraFrom || [0, 2, 10],
        to: shot.cameraTo || [0, 1.4, 7],
        target: shot.cameraTarget || [0, 0, 0],
        fov: shot.fov || 36,
      },
      materialPresets: shot.materialPresets || [],
      geometryParts: shot.geometryParts || [],
      deterministicSeed: shot.seed ?? 243001,
      resolution,
      fps,
    };
  }

  if (engine === "blender") {
    enginePayloads.blender = {
      availableLocalEngine: "BLENDER_EEVEE",
      cyclesNote: "Verify CYCLES availability before requesting Cycles path tracing; local apt Blender 5.0.1 exposes BLENDER_EEVEE only.",
      sceneBlend: shot.assetDependencies?.[0] || null,
      resolution,
      samples: 64,
    };
  }

  if (engine === "hyperframes_mg" || shot.overlayText) {
    enginePayloads.hyperframes_mg = {
      titleText: shot.overlayText || null,
      calloutLabels: shot.calloutLabels || [],
      safeZone: resolution[0] < resolution[1] ? "youtube_shorts_9x16" : "youtube_16x9",
      deterministicTextOnly: true,
    };
  }

  if (engine === "maplibre") {
    enginePayloads.maplibre = {
      centerCoords: shot.centerCoords || [72.8777, 19.076],
      zoom: shot.zoom ?? 2.2,
      pitch: shot.pitch ?? 30,
      routesDisclaimer: shot.routesDisclaimer || "Illustrative routes only — not verified active cable paths.",
    };
  }

  enginePayloads.elevenlabs = {
    modelId: "eleven_v4",
    narrationText: shot.narrationSegment || "",
    languageCode: "hi",
    accelerateSpeech: false,
  };

  enginePayloads.ffmpeg = {
    resolution,
    fps,
    colorSpace: "bt709",
    cropBarsIfDetected: true,
    transition: shot.transition || { type: "clean_cut", durationSec: 0 },
  };

  const cacheFingerprint = computeFingerprint({ base, enginePayloads, rendererVersion }, "24.3.0");
  return { ...base, enginePayloads, cacheFingerprint };
}

/**
 * Generates an 18-part documentary production blueprint for ANY supported genre.
 */
export function buildDocumentaryBlueprintV243({ topic, genre = "science_explainer", audience, narrativeAngle, hooks = [], selectedHook, verifiedFacts = [], researchQuestions = [], shots = [], soundDesign = {}, editingRules = [], visualBible = {} }) {
  const tmpl = GENRE_TEMPLATES[genre] || GENRE_TEMPLATES.science_explainer;
  const compiledShots = shots.map((s) => compileShotPromptsV243(s, { visualBible }));
  return {
    schemaVersion: "24.3.0",
    topic,
    genre,
    templateDefaults: tmpl,
    audienceAnalysis: audience || `General mobile-first viewers interested in ${topic}`,
    narrativeAngle: narrativeAngle || `Visual discovery answering how ${topic} works`,
    researchQuestions,
    verifiedFacts,
    candidateHooks: hooks,
    selectedHook: selectedHook || hooks[0] || "",
    storyStructure: ["hook", "curiosity_question", "progressive_revelation", "physical_explanation", "memorable_ending"],
    voiceoverScreenplay: shots.map((s) => ({ shotId: s.id, text: s.narrationSegment || "" })),
    visualStorytellingPlan: shots.map((s) => ({ shotId: s.id, intent: s.narrativeIntent, engine: s.engine })),
    shotBreakdown: compiledShots,
    soundDesign,
    editingInstructions: editingRules,
    acceptanceCriteria: ["scientifically accurate", "visually coherent across engines", "natural narration pacing", "no unintended text/black bars"],
  };
}
