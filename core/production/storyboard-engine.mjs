#!/usr/bin/env node
/**
 * explainer-video · core/production/storyboard-engine.mjs
 * Deterministic V5 Script & Storyboard Planner supporting Hindi, English & Hinglish.
 * Generates structured production specs (research outline, hook, scenes, assets,
 * camera cues, motion graphics, voice direction, SFX/BGM, coverage manifest, QA checklist).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const LANG_CONFIG = {
  hi: { label: "Conversational Hindi (natural English technical terms)", wordsPerSec: 2.35, voiceEngine: "elevenlabs", voiceId: "Xb7hH8MSUJpSbSDYk0k2", voiceName: "Alice", languageCode: "hi" },
  hinglish: { label: "Natural Hinglish (Roman Hindi + English)", wordsPerSec: 2.5, voiceEngine: "elevenlabs", voiceId: "Xb7hH8MSUJpSbSDYk0k2", voiceName: "Alice", languageCode: "hi" },
  en: { label: "Conversational Documentary English", wordsPerSec: 2.55, voiceEngine: "elevenlabs", voiceId: "Xb7hH8MSUJpSbSDYk0k2", voiceName: "Alice", languageCode: "en" },
};

export function createStoryboardTemplate({
  topic,
  lang = "hi",
  durationSec = 60,
  aspect = "9:16",
  style = "industrial-documentary",
  fps = 60,
  scenes = null,
} = {}) {
  const lKey = LANG_CONFIG[lang] ? lang : "hi";
  const lc = LANG_CONFIG[lKey];
  const isPortrait = aspect === "9:16";
  const targetWords = Math.round(durationSec * lc.wordsPerSec);

  const defaultScenes = scenes || [
    { id: "hook", label: "Opening Hook", startFrac: 0.0, endFrac: 0.14, camera: "dollyIn", motion: "titleSequence + cornerBrackets", sfx: "sub_drop" },
    { id: "reveal", label: "Hero Subject Reveal & Cutaway", startFrac: 0.14, endFrac: 0.28, camera: "orbit", motion: "lowerThird", sfx: "whoosh" },
    { id: "mechanism_1", label: "Primary Mechanism", startFrac: 0.28, endFrac: 0.44, camera: "macroClose", motion: "leaderCallout + metricCard", sfx: "radar_ping" },
    { id: "mechanism_2", label: "Energy / Core Process", startFrac: 0.44, endFrac: 0.62, camera: "tracking", motion: "leaderCallout", sfx: "riser" },
    { id: "payoff", label: "System Integration & Exploded View", startFrac: 0.62, endFrac: 0.82, camera: "crane", motion: "explodedView + metricCard", sfx: "click" },
    { id: "finale", label: "Cinematic Conclusion", startFrac: 0.82, endFrac: 1.0, camera: "orbit", motion: "titleSequence", sfx: "chime" },
  ];

  const builtScenes = defaultScenes.map((s, idx) => {
    const start = +(s.start ?? s.startFrac * durationSec).toFixed(2);
    const end = +(s.end ?? s.endFrac * durationSec).toFixed(2);
    return {
      index: idx + 1,
      id: s.id,
      label: s.label,
      start,
      end,
      durationSec: +(end - start).toFixed(2),
      narration: s.narration || `[WRITE ${lKey.toUpperCase()} SPOKEN LINE FOR ${s.label}]`,
      visual: s.visual || `Subject-locked 3D visualization directly depicting ${s.label}.`,
      assetsRequired: s.assetsRequired || [],
      camera: s.camera || "orbit",
      motionGraphics: s.motion || "kineticCaptions",
      sfx: s.sfx || "click",
      caveats: s.caveats || [],
    };
  });

  return {
    schemaVersion: 5,
    createdAt: new Date().toISOString(),
    topic,
    language: lKey,
    languageDirection: lc.label,
    targetDurationSec: durationSec,
    targetWordBudget: targetWords,
    aspect,
    resolution: isPortrait ? "1080x1920" : "1920x1080",
    fps,
    style,
    voiceDirection: {
      provider: lc.voiceEngine,
      voiceName: lc.voiceName,
      voiceId: lc.voiceId,
      languageCode: lc.languageCode,
      tone: "Warm, confident, curious documentary narrator with natural breathing rhythm and unhurried pacing.",
    },
    musicDirection: {
      bgmStyle: "editorial_pulse",
      duckDb: -9,
      targetIntegratedLufs: -14,
      maxTruePeakDbtp: -1.0,
    },
    scenes: builtScenes,
    qaChecklist: [
      "Every spoken sentence has a directly matching visual (zero decorative filler).",
      "No unverified proprietary geometry presented as exact manufacturer CAD.",
      "False-color visualizations clearly labeled.",
      "Hindi Devanagari typography checked for clipping and safe areas.",
      "Final mixed audio measured around -14 LUFS and <= -1.0 dBTP.",
      "All external 3D/PBR/HDRI assets recorded in asset_license_manifest.json.",
    ],
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const get = (f, d = null) => { const i = args.indexOf(f); return i >= 0 && i + 1 < args.length ? args[i + 1] : d; };
  const topic = get("--topic", "How a High-Bypass Turbofan Works");
  const lang = get("--lang", "hi");
  const duration = Number(get("--duration", 60));
  const aspect = get("--aspect", "9:16");
  const out = get("--out");
  const sb = createStoryboardTemplate({ topic, lang, durationSec: duration, aspect });
  if (out) {
    fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
    fs.writeFileSync(out, JSON.stringify(sb, null, 2));
    console.log(JSON.stringify({ ok: true, out: path.resolve(out), scenes: sb.scenes.length }));
  } else {
    console.log(JSON.stringify(sb, null, 2));
  }
}
