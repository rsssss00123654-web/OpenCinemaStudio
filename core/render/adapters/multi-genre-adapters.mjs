/**
 * explainer-video · core/render/adapters/multi-genre-adapters.mjs
 * Live-probing registry of specialized multi-genre video/data/alignment/portrait backends.
 * Distinguishes honestly between:
 *   - INSTALLED_AND_VERIFIED (real executable adapter smoke-tested locally)
 *   - INSTALLED_NOT_MODEL_TESTED (library installed; large HF weights not downloaded)
 *   - INSTALLED_LIBRARY (library installed in isolated node_tools; browser/scene runtime pending)
 *   - BLOCKED_SYSTEM_DEPS (missing OS -dev headers; no sudo compile performed)
 *   - OPTIONAL_GPU_REQUIRED (requires NVIDIA GPU >= 8–10 GB VRAM; not installed on CPU VM)
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(".");
const hasFile = (rel) => fs.existsSync(path.join(ROOT, rel));

export const OPTIONAL_BACKENDS_V13 = Object.freeze({
  hyperframes:    { id: "hyperframes",    repo: "https://github.com/heygen-com/hyperframes",                   license: "Apache-2.0",            role: "Kinetic typography, ads, titles, reels",       gpuRequired: false, status: "INSTALLED_AND_VERIFIED",       version: "0.10.81", location: "core/render/adapters/node_tools/node_modules/.bin/hyperframes" },
  manim:          { id: "manim",          repo: "https://github.com/ManimCommunity/manim",                     license: "MIT",                   role: "Math, geometry, formulas",                     gpuRequired: false, status: "BLOCKED_SYSTEM_DEPS",          reason: "manimpango<1.0 has no prebuilt Python 3.12 wheel; requires libpango1.0-dev + libcairo2-dev (no sudo compile)" },
  motion_canvas:  { id: "motion_canvas",  repo: "https://github.com/motion-canvas/motion-canvas",              license: "MIT",                   role: "2D vector animations",                         gpuRequired: false, status: "INSTALLED_LIBRARY",            version: "3.17.2",  location: "core/render/adapters/node_tools/node_modules/@motion-canvas/core" },
  echarts:        { id: "echarts",        repo: "https://github.com/apache/echarts",                           license: "Apache-2.0",            role: "Finance, stats, animated SSR SVG charts",      gpuRequired: false, status: "INSTALLED_AND_VERIFIED",       version: "6.1.0",   adapter: "core/render/adapters/echarts-adapter.mjs" },
  maplibre:       { id: "maplibre",       repo: "https://github.com/maplibre/maplibre-gl-js",                  license: "BSD-3-Clause",          role: "Geographic maps & historical borders",         gpuRequired: false, status: "INSTALLED_LIBRARY",            version: "6.23.1",  location: "core/render/adapters/node_tools/node_modules/maplibre-gl" },
  pyscenedetect:  { id: "pyscenedetect",  repo: "https://github.com/Breakthrough/PySceneDetect",               license: "BSD-3-Clause",          role: "Imported footage scene cut detection",         gpuRequired: false, status: "INSTALLED_AND_VERIFIED",       version: "0.7.4",   adapter: "core/render/adapters/scenedetect_adapter.py" },
  opentimelineio: { id: "opentimelineio", repo: "https://github.com/AcademySoftwareFoundation/OpenTimelineIO", license: "Apache-2.0",            role: "Editorial timeline interchange (NOT renderer)",gpuRequired: false, status: "INSTALLED_AND_VERIFIED",       version: "0.18.1",  adapter: "core/render/adapters/otio_adapter.py" },
  whisperx:       { id: "whisperx",       repo: "https://github.com/m-bain/whisperX",                          license: "MIT",                   role: "Neural Hindi forced alignment (CPU INT8/GPU)", gpuRequired: false, status: "INSTALLED_NOT_MODEL_TESTED",   version: "3.8.6",   adapter: "core/audio/whisperx-aligner.py", note: "Isolated .venv-align (torch 2.8.0+cpu). Hindi HF model (~1.26–2.52 GB) not downloaded without approval." },
  musetalk:       { id: "musetalk",       repo: "https://github.com/TMElyralab/MuseTalk",                      license: "MIT",                   role: "Optional portrait lip-sync enhancement",       gpuRequired: true,  minVramGb: 8,  status: "OPTIONAL_GPU_REQUIRED" },
  liveportrait:   { id: "liveportrait",   repo: "https://github.com/KlingAIResearch/LivePortrait",             license: "MIT (check weights)",   role: "Optional portrait facial animation",           gpuRequired: true,  minVramGb: 8,  status: "OPTIONAL_GPU_REQUIRED" },
  freemocap:      { id: "freemocap",      repo: "https://github.com/freemocap/freemocap",                      license: "AGPL-3.0",              role: "Optional markerless mocap capture",            gpuRequired: false, status: "OPTIONAL_AGPL_NOT_INSTALLED",  note: "AGPL-3.0 copyleft review required before commercial embedding." },
  comfyui:        { id: "comfyui",        repo: "https://github.com/Comfy-Org/ComfyUI",                        license: "GPL-3.0",               role: "Optional generative B-roll",                   gpuRequired: true,  minVramGb: 10, status: "OPTIONAL_GPU_REQUIRED" },
});

export function listOptionalBackends() {
  return Object.values(OPTIONAL_BACKENDS_V13);
}

export function probeInstalledBackends() {
  const checks = {
    hyperframes: hasFile("core/render/adapters/node_tools/node_modules/.bin/hyperframes"),
    echarts: hasFile("core/render/adapters/node_tools/node_modules/echarts/package.json"),
    maplibre: hasFile("core/render/adapters/node_tools/node_modules/maplibre-gl/package.json"),
    motion_canvas: hasFile("core/render/adapters/node_tools/node_modules/@motion-canvas/core/package.json"),
    opentimelineio: hasFile(".venv-adapters/bin/python") && hasFile("core/render/adapters/otio_adapter.py"),
    pyscenedetect: hasFile(".venv-adapters/bin/python") && hasFile("core/render/adapters/scenedetect_adapter.py"),
    whisperx: (Boolean(process.env.OCS_ALIGN_PYTHON) && fs.existsSync(process.env.OCS_ALIGN_PYTHON) || hasFile(".venv-align/bin/python")) && hasFile("core/audio/whisperx-aligner.py"),
  };
  return listOptionalBackends().map((b) => ({
    ...b,
    presentOnDisk: Boolean(checks[b.id]),
  }));
}
