#!/usr/bin/env node
/**
 * explainer-video · core/build-film.mjs
 * One-Command End-to-End Film Pipeline:
 * 1. Runs dual-aspect (or target-aspect) Readcheck QA on the HTML scene.
 * 2. Extracts window.EXPLAINER_META (duration, narration, events, bgm).
 * 3. Generates neural TTS + word-aligned .srt captions (if narration is defined & --with-voice is set)
 *    and mixes procedural Foley SFX + sidechain-ducked BGM to -14 LUFS WAV.
 *    Warns when the offline voice replaced the neural one; --require-voice stops the build instead.
 * 4. Renders deterministic H.264 MP4 + optional animated WebP + static poster.
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { startStaticServer, REPO_ROOT, isDirectCliRun, resolvePythonBin } from "./render/server.mjs";
import { launchHeadlessBrowser, resolveTargetUrl } from "./render/browser.mjs";
import { runReadcheck } from "./render/readcheck.mjs";
import { renderExplainer } from "./render/render-video.mjs";

const VOICE_OFFSET = 0.25; // seconds before the voice starts, used for the mix and the .srt when the narration is one text

function resolveGeminiPythonBin() {
  const venvUnix = path.join(REPO_ROOT, ".venv", "bin", "python");
  const venvWin = path.join(REPO_ROOT, ".venv", "Scripts", "python.exe");
  if (fs.existsSync(venvUnix)) return venvUnix;
  if (fs.existsSync(venvWin)) return venvWin;
  return resolvePythonBin();
}

export async function buildCompleteFilm({
  target,
  aspect = "16:9",
  fps = 30,
  outMp4,
  outWebp = null,
  outPoster = null,
  withVoice = true,
  ttsEngine = "elevenlabs",
  geminiVoice = "Fola",
  geminiModel = "gemini-3.8-flash-tts",
  geminiStyle = null,
  geminiTemperature = 1.0,
  elevenlabsVoiceId = "Xb7hH8MSUJpSbSDYk0k2",
  elevenlabsModel = "eleven_v4",
  elevenlabsLang = "hi",
  ttsCacheDir = null,
  bgmOverride = null,
  skipQa = false,
  requireVoice = false,
} = {}) {
  const browser = await launchHeadlessBrowser();
  try {
    if (!skipQa) {
      const qa = await runReadcheck({ target, aspects: [aspect], samples: 6, browserInstance: browser });
      if (!qa.passed) {
        throw new Error(`Readcheck QA failed for ${target} (${aspect}):\n` + JSON.stringify(qa.aspects[aspect].issues, null, 2));
      }
    }

    // Inspect scene metadata
    const resolved = resolveTargetUrl(target, "", REPO_ROOT);
    const srv = await startStaticServer({ rootDir: REPO_ROOT, extraMount: resolved.extraMount });
    let meta;
    try {
      const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
      const page = await ctx.newPage();
      const extraQ = resolved.extraQuery ? `&${resolved.extraQuery}` : "";
      await page.goto(`${srv.baseUrl}${resolved.urlPath}?aspect=${encodeURIComponent(aspect)}&capture=1${extraQ}`, {
        waitUntil: "networkidle",
      });
      await page.waitForFunction(() => window.READY === true, null, { timeout: 12000 });
      meta = await page.evaluate(() => ({
        ...(window.EXPLAINER_META || {}),
        duration: window.DUR || (window.EXPLAINER_META && window.EXPLAINER_META.duration) || 12,
        events: window.EV || (window.EXPLAINER_META && window.EXPLAINER_META.events) || [],
      }));
      await ctx.close();
    } finally {
      await srv.close();
    }

    const tmpWork = fs.mkdtempSync(path.join(os.tmpdir(), "explainer-film-"));
    let mixWav = null;
    try {
      let voiceWav = null;
      let voice = null;
      const timedLines = Boolean(meta.narration) && typeof meta.narration !== "string"; // [{ at, text }]
      const voiceOffset = timedLines ? 0 : VOICE_OFFSET;
      if (withVoice && meta.narration && meta.narration.length !== 0) {
        voiceWav = path.join(tmpWork, "voice.wav");
        const outSrt = path.join(tmpWork, "captions.srt");
        const normalizedEngine = String(ttsEngine || "elevenlabs").toLowerCase();
        if (!["edge", "gemini", "elevenlabs"].includes(normalizedEngine)) {
          throw new Error(`Unsupported --tts-engine "${ttsEngine}". Expected "gemini", "elevenlabs", or "edge".`);
        }
        const pyBin = normalizedEngine === "gemini" ? resolveGeminiPythonBin() : resolvePythonBin();
        let speech = ["--text", meta.narration];
        if (timedLines) {
          const linesPath = path.join(tmpWork, "lines.json");
          fs.writeFileSync(linesPath, JSON.stringify(meta.narration));
          speech = ["--lines-file", linesPath, ...(normalizedEngine === "elevenlabs" ? [] : ["--film-duration", String(meta.duration)])];
        }
        const ttsScript =
          normalizedEngine === "gemini"
            ? path.join(REPO_ROOT, "core/audio/gemini_tts.py")
            : normalizedEngine === "elevenlabs"
              ? path.join(REPO_ROOT, "core/audio/elevenlabs_tts.py")
              : path.join(REPO_ROOT, "core/audio/tts_align.py");
        const ttsArgs =
          normalizedEngine === "gemini"
            ? [
                ttsScript,
                "--srt-offset",
                String(voiceOffset),
                ...speech,
                "--model",
                geminiModel,
                "--voice",
                geminiVoice,
                "--temperature",
                String(geminiTemperature),
                ...(geminiStyle ? ["--style", geminiStyle] : []),
                ...(ttsCacheDir ? ["--cache-dir", ttsCacheDir] : []),
                "--out-wav",
                voiceWav,
                "--out-srt",
                outSrt,
                ...(ttsCacheDir ? [] : ["--overwrite"]),
              ]
            : normalizedEngine === "elevenlabs"
              ? [
                  ttsScript,
                  "--srt-offset",
                  String(voiceOffset),
                  ...speech,
                  "--model",
                  elevenlabsModel,
                  "--voice-id",
                  elevenlabsVoiceId,
                  "--language-code",
                  elevenlabsLang,
                  ...(timedLines ? ["--voice-first"] : []),
                  ...(ttsCacheDir ? ["--cache-dir", ttsCacheDir] : []),
                  "--out-wav",
                  voiceWav,
                  "--out-srt",
                  outSrt,
                  ...(ttsCacheDir ? [] : ["--overwrite"]),
                ]
              : [
                  ttsScript,
                  "--srt-offset",
                  String(voiceOffset),
                  ...speech,
                  "--lang",
                  meta.lang || "en",
                  "--out-wav",
                  voiceWav,
                  "--out-srt",
                  outSrt,
                ];
        const ttsOut = execFileSync(
          pyBin,
          ttsArgs,
          { stdio: ["ignore", "pipe", "inherit"], encoding: "utf-8" } // warnings go straight to the user
        );
        voice = JSON.parse(ttsOut.trim().split("\n").pop());
      }
      if (requireVoice && !["edge-tts", "gemini-tts", "elevenlabs-tts"].includes(voice?.engine)) {
        throw new Error(`--require-voice: ${voice ? `no neural voice. ${voice.fallbackReason}` : "no voice was made (no narration, or --no-voice)"}`);
      }
      if (voice?.cues && outMp4) {
        fs.mkdirSync(path.dirname(path.resolve(outMp4)), { recursive: true });
        fs.copyFileSync(path.join(tmpWork, "captions.srt"), outMp4.replace(/\.mp4$/i, ".srt"));
      }

      if (outMp4) {
        mixWav = path.join(tmpWork, "mix.wav");
        const eventsPath = path.join(tmpWork, "events.json");
        fs.writeFileSync(eventsPath, JSON.stringify(meta.events || []));
        const mixArgs = [
          path.join(REPO_ROOT, "core/audio/mix_master.py"),
          "--duration",
          String(meta.duration),
          "--bgm",
          bgmOverride || meta.bgm || "editorial_pulse",
          "--events-json",
          eventsPath,
          "--out",
          mixWav,
        ];
        if (voiceWav && fs.existsSync(voiceWav)) {
          mixArgs.push("--voice", voiceWav, "--voice-offset", String(voiceOffset));
        }
        execFileSync(resolvePythonBin(), mixArgs, { stdio: "pipe" });
      }

      const res = await renderExplainer({
        target,
        aspect,
        fps,
        duration: meta.duration,
        outMp4,
        outWebp,
        outPoster,
        audioPath: mixWav,
        browserInstance: browser,
      });

      return {
        ok: true,
        id: meta.id,
        duration: meta.duration,
        aspect,
        voiceEngine: voice ? voice.engine : null,
        voice: voice ? voice.voice : null,
        outMp4,
        outWebp,
        outPoster,
      };
    } finally {
      fs.rmSync(tmpWork, { recursive: true, force: true });
    }
  } finally {
    await browser.close();
  }
}

if (isDirectCliRun(import.meta.url)) {
  const args = process.argv.slice(2);
  if (!args.length || args.includes("--help")) {
    console.log(`Usage: node core/build-film.mjs <style-or-html> --out <film.mp4> [--aspect 16:9|9:16] [--fps 30] [--no-voice | --require-voice] [--tts-engine elevenlabs|gemini|edge] [--elevenlabs-voice-id Xb7hH8MSUJpSbSDYk0k2] [--elevenlabs-model eleven_v4] [--elevenlabs-lang hi] [--gemini-voice Fola] [--gemini-model gemini-3.8-flash-tts] [--gemini-style "..."] [--gemini-temperature 1.0] [--cache-dir <dir>] [--webp <preview.webp>] [--poster <poster.webp>]`);
    process.exit(0);
  }
  const getOpt = (f, d = null) => {
    const i = args.indexOf(f);
    return i >= 0 && i + 1 < args.length ? args[i + 1] : d;
  };
  buildCompleteFilm({
    target: args[0],
    aspect: getOpt("--aspect", "16:9"),
    fps: Number(getOpt("--fps", "30")),
    outMp4: getOpt("--out"),
    outWebp: getOpt("--webp"),
    outPoster: getOpt("--poster"),
    withVoice: !args.includes("--no-voice"),
    ttsEngine: getOpt("--tts-engine", "elevenlabs"),
    geminiVoice: getOpt("--gemini-voice", "Fola"),
    geminiModel: getOpt("--gemini-model", "gemini-3.8-flash-tts"),
    geminiStyle: getOpt("--gemini-style"),
    geminiTemperature: Number(getOpt("--gemini-temperature", "1.0")),
    elevenlabsVoiceId: getOpt("--elevenlabs-voice-id", "Xb7hH8MSUJpSbSDYk0k2"),
    elevenlabsModel: getOpt("--elevenlabs-model", "eleven_v4"),
    elevenlabsLang: getOpt("--elevenlabs-lang", "hi"),
    ttsCacheDir: getOpt("--cache-dir"),
    bgmOverride: getOpt("--bgm"),
    skipQa: args.includes("--skip-qa"),
    requireVoice: args.includes("--require-voice"),
  })
    .then((r) => console.log(JSON.stringify(r)))
    .catch((e) => {
      console.error("Build failed:", e.message);
      process.exit(1);
    });
}
