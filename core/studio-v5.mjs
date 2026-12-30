#!/usr/bin/env node
/**
 * explainer-video · core/studio-v5.mjs
 * Unified V5 Single-Command Production Controller.
 *
 * Accepts:
 *   --topic, --lang (hi|en|hinglish), --duration, --aspect (9:16|16:9),
 *   --fps (30|60), --style, --profile (cpu-safe|gpu-fast|gpu-cinematic|gpu-ultra),
 *   --voice (alice|fola|edge), --backend (auto|colab|kaggle|local-cpu),
 *   --encode-mode (webcodecs_mp4|ffmpeg_nvenc|jpeg_fallback),
 *   --project-dir, --mode (dry-run|plan)
 *
 * Defaults to safe dry-run (never submits paid/billable jobs silently).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createStoryboardTemplate } from "./production/storyboard-engine.mjs";
import { resolveGpuProfile } from "./render/gpu-profiles.mjs";
import { selectRenderBackend } from "./render/backend-manager.mjs";
import { resolveEncodeMode } from "./render/direct-encode.mjs";

const VOICE_MAP = {
  alice: { engine: "elevenlabs", model: "eleven_v4", voiceId: "Xb7hH8MSUJpSbSDYk0k2", label: "ElevenLabs V4 Alice" },
  fola:  { engine: "gemini", model: "gemini-3.8-flash-tts", voice: "Fola", label: "Gemini 3.8 Flash Fola" },
  edge:  { engine: "edge", model: "edge-tts", voice: "auto", label: "Edge TTS zero-key fallback" },
};

export function planV5Production({
  topic,
  lang = "hi",
  durationSec = 60,
  aspect = "9:16",
  fps = 60,
  style = "industrial-documentary",
  profile = "gpu-cinematic",
  voice = "alice",
  backend = "auto",
  encodeMode = "webcodecs_mp4",
  projectDir = null,
} = {}) {
  const gpuProfile = resolveGpuProfile(profile);
  const totalFrames = Math.round(durationSec * fps);
  const backendDecision = selectRenderBackend({ preferred: backend, totalFrames, requireGpu: profile.startsWith("gpu-") });
  const resolvedEncode = resolveEncodeMode(encodeMode);
  const voiceCfg = VOICE_MAP[String(voice).toLowerCase()] || VOICE_MAP.alice;
  const storyboard = createStoryboardTemplate({ topic, lang, durationSec, aspect, style, fps });

  const plan = {
    schemaVersion: 5,
    mode: "dry-run-plan",
    topic,
    language: lang,
    aspect,
    resolution: aspect === "9:16" ? "1080x1920" : "1920x1080",
    fps,
    durationSec,
    totalFrames,
    style,
    profile: gpuProfile,
    voice: voiceCfg,
    backendDecision,
    encodeMode: resolvedEncode,
    stages: [
      "1. Topic research & factual verification",
      "2. Storyboard & voice-first script",
      `3. Narration (${voiceCfg.label}) + word timestamps`,
      "4. Asset discovery, CC0/PD license manifest & GLB optimization",
      "5. Deterministic 3D scene + VFX + editorial motion graphics",
      "6. Multi-layer audio mix & two-pass -14 LUFS mastering",
      `7. Render on ${backendDecision.selected || "none"} (${resolvedEncode})`,
      "8. Lossless segment concat + 48kHz AAC mux",
      "9. Automated QC gate (frame count, A/V sync, loudness, PSNR/SSIM, licenses)",
    ],
    storyboard,
  };

  if (projectDir) {
    const abs = path.resolve(projectDir);
    fs.mkdirSync(abs, { recursive: true });
    fs.writeFileSync(path.join(abs, "v5_production_plan.json"), JSON.stringify(plan, null, 2));
    fs.writeFileSync(path.join(abs, "storyboard.json"), JSON.stringify(storyboard, null, 2));
  }
  return plan;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const get = (f, d = null) => { const i = args.indexOf(f); return i >= 0 && i + 1 < args.length ? args[i + 1] : d; };
  const topic = get("--topic", "How a Jet Engine Generates Thrust");
  const plan = planV5Production({
    topic,
    lang: get("--lang", "hi"),
    durationSec: Number(get("--duration", 60)),
    aspect: get("--aspect", "9:16"),
    fps: Number(get("--fps", 60)),
    style: get("--style", "industrial-documentary"),
    profile: get("--profile", "gpu-cinematic"),
    voice: get("--voice", "alice"),
    backend: get("--backend", "auto"),
    encodeMode: get("--encode-mode", "webcodecs_mp4"),
    projectDir: get("--project-dir"),
  });
  console.log(JSON.stringify({
    ok: true,
    topic: plan.topic,
    resolution: plan.resolution,
    fps: plan.fps,
    totalFrames: plan.totalFrames,
    backend: plan.backendDecision.selected,
    voice: plan.voice.label,
    encodeMode: plan.encodeMode,
    stages: plan.stages.length,
  }, null, 2));
}
