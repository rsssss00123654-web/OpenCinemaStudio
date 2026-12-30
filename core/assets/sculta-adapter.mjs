#!/usr/bin/env node
/**
 * explainer-video · core/assets/sculta-adapter.mjs
 * Reusable cached Sculta WASM adapter for script-driven parametric mechanical 3D assets.
 *
 * Guarantees:
 *   - Generates GLB + optional studio PNG preview + orthographic SVG blueprint once,
 *     cached by SHA-256 hash of (script + options). Never regenerates per video frame!
 *   - Exports ALL named parts (`--scene`) preserving object names, pivots & hierarchy
 *     for exploded views and independent mechanical animation.
 *   - Strict watertight manifold validation by default (`--strict`).
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(__dirname, "../..");
export const DEFAULT_SCULTA_CACHE = path.join(REPO_ROOT, "assets/cache/sculta");
const SCULTA_BIN = path.join(REPO_ROOT, "node_modules/.bin/sculta-3d");

export function computeScriptHash(scriptText, opts = {}) {
  const payload = JSON.stringify({
    script: String(scriptText || "").trim(),
    unit: opts.unit || "m",
    pivot: opts.pivot || "origin",
    scene: opts.scene !== false,
    strict: opts.strict !== false,
    smooth: opts.smooth ?? null,
  });
  return crypto.createHash("sha256").update(payload).digest("hex");
}

export function generateScultaAsset({
  name,
  script = null,
  scriptFile = null,
  outGlb = null,
  outPreviewPng = null,
  outBlueprintSvg = null,
  cacheDir = DEFAULT_SCULTA_CACHE,
  unit = "m",
  pivot = "origin",
  scene = true,
  strict = true,
  smooth = 35,
  previewSize = 512,
  previewView = "quad",
  critique = false,
  profile = "mechanical",
  force = false,
} = {}) {
  if (!fs.existsSync(SCULTA_BIN)) {
    throw new Error(`Sculta binary not found at ${SCULTA_BIN}. Run npm install.`);
  }
  const source = scriptFile ? fs.readFileSync(path.resolve(scriptFile), "utf-8") : String(script || "");
  if (!source.trim()) {
    throw new Error("Sculta asset requires non-empty script or scriptFile.");
  }
  const slug = String(name || (scriptFile ? path.basename(scriptFile, path.extname(scriptFile)) : "asset"))
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-");

  const hash = computeScriptHash(source, { unit, pivot, scene, strict, smooth });
  fs.mkdirSync(cacheDir, { recursive: true });
  const cachedGlb = path.join(cacheDir, `${slug}-${hash.slice(0, 12)}.glb`);
  const cachedMeta = `${cachedGlb}.meta.json`;
  const cachedPng = outPreviewPng || path.join(cacheDir, `${slug}-${hash.slice(0, 12)}.png`);
  const finalGlb = outGlb ? path.resolve(outGlb) : cachedGlb;

  if (!force && fs.existsSync(cachedGlb) && fs.existsSync(cachedMeta)) {
    const meta = JSON.parse(fs.readFileSync(cachedMeta, "utf-8"));
    if (finalGlb !== cachedGlb) {
      fs.mkdirSync(path.dirname(finalGlb), { recursive: true });
      fs.copyFileSync(cachedGlb, finalGlb);
    }
    if (outPreviewPng && fs.existsSync(cachedPng) && path.resolve(outPreviewPng) !== cachedPng) {
      fs.mkdirSync(path.dirname(path.resolve(outPreviewPng)), { recursive: true });
      fs.copyFileSync(cachedPng, path.resolve(outPreviewPng));
    }
    return { ...meta, cached: true, glbPath: finalGlb };
  }

  fs.mkdirSync(path.dirname(cachedGlb), { recursive: true });
  fs.mkdirSync(path.dirname(cachedPng), { recursive: true });

  const args = [
    "eval",
    "--unit", unit,
    "--pivot", pivot,
    strict ? "--strict" : "--no-strict",
    "--json",
    "--out", cachedGlb,
    "--render", cachedPng,
    "--size", String(previewSize),
    "--view", previewView,
  ];
  if (scene) args.push("--scene");
  if (smooth !== null && smooth !== undefined) args.push("--smooth", String(smooth));
  if (critique) args.push("--critique", "--profile", profile);
  if (outBlueprintSvg) {
    fs.mkdirSync(path.dirname(path.resolve(outBlueprintSvg)), { recursive: true });
    args.push("--draw", path.resolve(outBlueprintSvg));
  }
  args.push("-");

  const t0 = Date.now();
  const res = spawnSync(SCULTA_BIN, args, {
    input: source,
    encoding: "utf-8",
    maxBuffer: 20 * 1024 * 1024,
  });
  const elapsedMs = Date.now() - t0;

  if (res.status !== 0) {
    throw new Error(`Sculta eval failed (exit ${res.status}): ${(res.stderr || res.stdout || "").trim()}`);
  }

  let obs = null;
  try {
    obs = JSON.parse(res.stdout.trim());
  } catch {
    obs = { rawStdout: res.stdout.trim() };
  }

  const meta = {
    ok: true,
    name: slug,
    hash,
    cached: false,
    unit,
    pivot,
    scene,
    strict,
    elapsedMs,
    sizeBytes: fs.statSync(cachedGlb).size,
    glbPath: finalGlb,
    cachedGlb,
    previewPng: fs.existsSync(cachedPng) ? cachedPng : null,
    blueprintSvg: outBlueprintSvg ? path.resolve(outBlueprintSvg) : null,
    observation: obs,
    generatedAt: new Date().toISOString(),
  };
  fs.writeFileSync(cachedMeta, JSON.stringify(meta, null, 2));

  if (finalGlb !== cachedGlb) {
    fs.mkdirSync(path.dirname(finalGlb), { recursive: true });
    fs.copyFileSync(cachedGlb, finalGlb);
  }
  return meta;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (!args.length || args.includes("--help")) {
    console.log("Usage: node core/assets/sculta-adapter.mjs --name <id> --script-file <file.sculta> [--out <model.glb>] [--preview <out.png>] [--blueprint <out.svg>] [--unit m|mm] [--pivot origin|center|base] [--no-strict] [--force] [--critique]");
    process.exit(0);
  }
  const get = (f, d = null) => {
    const i = args.indexOf(f);
    return i >= 0 && i + 1 < args.length ? args[i + 1] : d;
  };
  const result = generateScultaAsset({
    name: get("--name"),
    scriptFile: get("--script-file"),
    outGlb: get("--out"),
    outPreviewPng: get("--preview"),
    outBlueprintSvg: get("--blueprint"),
    unit: get("--unit", "m"),
    pivot: get("--pivot", "origin"),
    strict: !args.includes("--no-strict"),
    scene: !args.includes("--single"),
    critique: args.includes("--critique"),
    force: args.includes("--force"),
  });
  console.log(JSON.stringify(result, null, 2));
}
