/**
 * explainer-video · core/render/blender/blender-runner.mjs
 * Deterministic background Blender render orchestrator with checkpoint/resume,
 * transparent PNG support, GPU/CPU reporting, and explicit frame validation.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { probeBlenderCapabilities, runBlenderPython } from "./blender-client.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SCENE_BUILDER = path.join(__dirname, "scene-builder.py");
const EXPORT_CHAR = path.join(__dirname, "export-character.py");

export function renderBlenderScene({
  specJsonPath,
  outDir,
  profile = "blender-cycles",
  frames = [1],
  transparent = false,
  resume = true,
  blenderPath = null,
  timeoutMs = 300000,
} = {}) {
  const caps = probeBlenderCapabilities(blenderPath);
  if (!caps.ok) throw new Error(`Blender unavailable: ${caps.reason || "probe failed"}`);
  fs.mkdirSync(outDir, { recursive: true });

  const todo = [];
  for (const f of frames) {
    const dest = path.join(outDir, `frame_${String(f).padStart(4, "0")}.png`);
    if (resume && fs.existsSync(dest) && fs.statSync(dest).size > 512) continue;
    todo.push(f);
  }

  let actualDevice = "CPU";
  if (todo.length > 0) {
    const res = runBlenderPython(
      SCENE_BUILDER,
      [
        "--spec", path.resolve(specJsonPath),
        "--out", path.resolve(outDir),
        "--profile", profile,
        "--frames", todo.join(","),
        ...(transparent ? ["--transparent"] : []),
      ],
      { binary: caps.binary, timeoutMs }
    );
    const m = res.stdout.match(/__BL_RENDER_META__(\{.*\})/);
    if (m) {
      try { actualDevice = JSON.parse(m[1]).actualDevice || "CPU"; } catch { /* ignore */ }
    }
  }

  const outputs = frames.map((f) => {
    const p = path.join(outDir, `frame_${String(f).padStart(4, "0")}.png`);
    return { frame: f, path: p, exists: fs.existsSync(p), bytes: fs.existsSync(p) ? fs.statSync(p).size : 0 };
  });

  return {
    ok: outputs.every((o) => o.exists && o.bytes > 512),
    binary: caps.binary,
    blenderVersion: caps.blender,
    profile,
    actualDevice,
    renderedNow: todo.length,
    reusedCheckpoint: frames.length - todo.length,
    outputs,
  };
}

export function exportMpfbCharacterGlb({
  preset = "young_indian_male",
  outGlb,
  rig = "default",
  blenderPath = null,
  timeoutMs = 120000,
} = {}) {
  const caps = probeBlenderCapabilities(blenderPath);
  if (!caps.ok) throw new Error(`Blender unavailable: ${caps.reason}`);
  if (!caps.mpfb?.[1]) throw new Error(`MPFB2 not enabled in ${caps.binary}`);
  fs.mkdirSync(path.dirname(path.resolve(outGlb)), { recursive: true });
  const res = runBlenderPython(
    EXPORT_CHAR,
    ["--preset", preset, "--out", path.resolve(outGlb), "--rig", rig],
    { binary: caps.binary, timeoutMs }
  );
  const m = res.stdout.match(/__BL_CHAR_META__(\{.*\})/);
  const meta = m ? JSON.parse(m[1]) : {};
  return { ok: fs.existsSync(outGlb) && fs.statSync(outGlb).size > 1000, outGlb, meta };
}
