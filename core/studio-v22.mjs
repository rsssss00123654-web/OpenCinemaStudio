#!/usr/bin/env node
/**
 * explainer-video · core/studio-v22.mjs
 * Unified V22 Hybrid Production Studio CLI extending studio-v15.mjs cleanly!
 * Commands: plan | inspect | estimate | validate | prepare | storyboard | approve | render | resume | qc | export
 * Default: safe dry-run. Live video/render/TTS require explicit authorization.
 */
import fs from "node:fs";
import path from "node:path";
import { runStudioV15 } from "./studio-v15.mjs";
import { GENRE_REGISTRY_V13 } from "./production/genre-registry.mjs";
import { routeProductionV14 } from "./production/universal-router-v14.mjs";
import { routeMotionShotV20, MOTION_BACKENDS_V20 } from "./render/generative/motion-adapter-v20.mjs";
import { LIPSYNC_BACKENDS_V21 } from "./render/generative/lipsync-adapter-v21.mjs";
import { PROP_REGISTRY_V19 } from "./production/prop-registry-v19.mjs";
import { GPU_FALLBACK_POLICY_DEFAULTS } from "./render/backend-manager.mjs";

export const EXTENDED_GENRES_V22 = Object.freeze({
  ...GENRE_REGISTRY_V13,
  motivational:      { arc: ["hook", "struggle", "insight", "action", "rise"], voice: "warm_documentary", renderer: "hybrid", lighting: "golden_hour", shotSec: 3.4, captions: "bold_hi" },
  space_doc:         { arc: ["wonder", "scale", "physics", "discovery", "perspective"], voice: "calm_documentary", renderer: "threejs", lighting: "space_rim", shotSec: 4.8, captions: "clean_hi" },
  cinematic_promo:   { arc: ["tease", "reveal", "energy", "hero", "cta"], voice: "energetic_ad", renderer: "hybrid", lighting: "dramatic_lowkey", shotSec: 2.2, captions: "bold_cta" },
  social_reel:       { arc: ["hook", "beat_1", "beat_2", "payoff"], voice: "sarcastic_comedy", renderer: "hybrid", lighting: "soft_indoor", shotSec: 2.8, captions: "punch_pop" },
  youtube_doc:       { arc: ["hook", "context", "investigation", "evidence", "conclusion"], voice: "serious_investigative", renderer: "hybrid", lighting: "documentary", shotSec: 4.5, captions: "doc_serif" },
  religious_edu:     { arc: ["invocation", "story", "meaning", "reflection"], voice: "historical_storyteller", renderer: "blender", lighting: "golden_hour", shotSec: 5.0, captions: "epic_gold" },
  thriller:          { arc: ["cold_open", "clue", "pursuit", "twist", "cliffhanger"], voice: "suspense_narrator", renderer: "hybrid", lighting: "dramatic_lowkey", shotSec: 3.6, captions: "minimal_dark" },
});

export const DIRECTION_PRESETS_V22 = Object.freeze([
  "documentary_realism", "emotional_drama", "premium_product_film", "high_energy_tech",
  "comedy", "historical_epic", "space_visualization", "educational_motion_graphics",
]);

export const OUTPUT_PROFILES_V22 = Object.freeze({
  FAST:      { aspect: "9:16", targetRes: "720x1280", fps: 24, upscaleNote: "Preview only; not native 1080p/4K." },
  BALANCED:  { aspect: "9:16", targetRes: "1080x1920", fps: 30, upscaleNote: "Do NOT label upscaled 480p I2V footage as native 1080p." },
  CINEMATIC: { aspect: "16:9", targetRes: "1920x1080", fps: 24, upscaleNote: "Preserve native 24fps motion; 4K upscale optional only when justified." },
});

export const UNIFIED_COMMANDS_V22 = Object.freeze([
  "plan", "inspect", "estimate", "validate", "prepare",
  "storyboard", "approve", "render", "resume", "qc", "export",
]);

export function runStudioV22(argv = []) {
  const cmd = argv[0] || "inspect";
  if (["plan", "inspect", "estimate", "validate", "prepare"].includes(cmd)) {
    const base = runStudioV15(argv);
    return { ...base, schemaVersion: "22.0.0", gpuPolicy: GPU_FALLBACK_POLICY_DEFAULTS, totalGenresV22: Object.keys(EXTENDED_GENRES_V22).length };
  }
  if (cmd === "storyboard") {
    return {
      schemaVersion: "22.0.0",
      ok: true,
      dryRunOnly: true,
      directionPresets: DIRECTION_PRESETS_V22,
      sampleMotionRouting: {
        establishing: routeMotionShotV20({ shotType: "static_establishing" }),
        walking: routeMotionShotV20({ shotType: "human_walking" }),
        dialogue: routeMotionShotV20({ shotType: "dialogue_closeup" }),
        diagram: routeMotionShotV20({ shotType: "diagram" }),
      },
      propsAvailable: Object.keys(PROP_REGISTRY_V19),
    };
  }
  if (cmd === "approve") {
    return { schemaVersion: "22.0.0", ok: false, status: "HUMAN_APPROVAL_PENDING", note: "Automated approval forbidden; explicit user review required." };
  }
  if (cmd === "render" || cmd === "export") {
    return { schemaVersion: "22.0.0", ok: false, refused: true, status: "BLOCKED", reason: "live_render_and_export_disabled_awaiting_explicit_human_authorization" };
  }
  if (cmd === "resume") {
    return { schemaVersion: "22.0.0", ok: true, dryRunOnly: true, checkpointRecoveryEnabled: GPU_FALLBACK_POLICY_DEFAULTS.checkpointRecoveryEnabled, gpuPriority: GPU_FALLBACK_POLICY_DEFAULTS.priorityOrder };
  }
  if (cmd === "qc") {
    return {
      schemaVersion: "22.0.0",
      ok: true,
      status: "STATIC_ONLY_VERIFIED",
      motionBackends: Object.values(MOTION_BACKENDS_V20).map((b) => ({ id: b.id, status: b.status })),
      lipsyncBackends: Object.values(LIPSYNC_BACKENDS_V21).map((b) => ({ id: b.id, status: b.status })),
      voiceApproval: "HUMAN_LISTENING_APPROVED (Brian, Alice, Chris, George — 0 credits consumed)",
      note: "Never treats approval of a still image as approval of future generated animation.",
    };
  }
  return { ok: false, error: `unknown_command:${cmd}`, validCommands: UNIFIED_COMMANDS_V22 };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  console.log(JSON.stringify(runStudioV22(process.argv.slice(2)), null, 2));
}
