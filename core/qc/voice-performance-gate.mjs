/**
 * explainer-video · core/qc/voice-performance-gate.mjs
 * Creative gate for voice acting manifests (separates objective checks from human listening!).
 */
import { evaluateDialogueManifest } from "../audio/dialogue-quality-gate.mjs";

export function checkVoicePerformance(manifest = {}) {
  const base = evaluateDialogueManifest(manifest);
  const issues = [...base.issues];
  const warnings = [...base.warnings];
  if (manifest.engine === "edge_tts" && manifest.genre && ["family_drama", "emotional_story", "short_film"].includes(manifest.genre)) {
    warnings.push("edge_tts_used_for_cinematic_drama_prefer_elevenlabs_v4");
  }
  return {
    gate: "voice_performance",
    ok: issues.length === 0,
    issues,
    warnings,
    requiresHumanListening: true,
    note: "Naturalness and emotional conviction require actual human listening — never fabricated.",
  };
}
