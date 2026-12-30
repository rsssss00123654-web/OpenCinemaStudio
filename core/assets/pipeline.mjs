#!/usr/bin/env node
/**
 * explainer-video · core/assets/pipeline.mjs
 * Unified optional visual asset pipeline orchestrating:
 *   Sculta (parametric GLB) -> Poly Haven (cached PBR/HDRI) -> glTF Transform/Meshopt -> Theatre.js bake
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { resolveQualityProfile } from "./profiles.mjs";
import { generateScultaAsset } from "./sculta-adapter.mjs";
import { fetchPolyHavenTexture, fetchPolyHavenHdri } from "./polyhaven-adapter.mjs";
import { optimizeGLB } from "./glb-optimize.mjs";
import { bakeTheatreTrack } from "./theatre-bake.mjs";

export async function runAssetPipeline(manifest) {
  const profile = resolveQualityProfile(manifest.profile || "cinematic");
  const outDir = path.resolve(manifest.outDir || "assets/build");
  fs.mkdirSync(outDir, { recursive: true });

  const report = {
    ok: true,
    profile: profile.id,
    createdAt: new Date().toISOString(),
    models: [],
    textures: [],
    hdris: [],
    theatreTracks: [],
    errors: [],
  };

  // 1. Sculta models + optional glTF-Transform / Meshoptimizer optimization
  for (const m of manifest.models || []) {
    try {
      const rawGlb = path.join(outDir, `${m.name}.raw.glb`);
      const optGlb = path.join(outDir, `${m.name}.glb`);
      const preview = m.preview !== false ? path.join(outDir, `${m.name}.png`) : null;
      const gen = generateScultaAsset({
        name: m.name,
        script: m.script || null,
        scriptFile: m.scriptFile || null,
        outGlb: rawGlb,
        outPreviewPng: preview,
        unit: m.unit || "m",
        pivot: m.pivot || "origin",
        scene: m.scene !== false,
        strict: m.strict !== false,
        critique: Boolean(m.critique),
      });
      const opt = await optimizeGLB({
        inputPath: rawGlb,
        outputPath: optGlb,
        simplifyRatio: m.simplifyRatio ?? profile.simplifyRatio,
        simplifyError: m.simplifyError ?? profile.simplifyError,
        compressMeshopt: m.compressMeshopt ?? profile.useMeshoptCompression,
      });
      report.models.push({ name: m.name, generated: gen, optimized: opt });
    } catch (err) {
      report.errors.push({ stage: "model", name: m.name, error: err.message });
    }
  }

  // 2. Poly Haven PBR textures (offline-first cache)
  if (profile.usePolyHavenTextures) {
    for (const tex of manifest.textures || []) {
      try {
        const res = await fetchPolyHavenTexture(tex.id, {
          resolution: tex.resolution || profile.textureSize,
          offline: Boolean(manifest.offline),
        });
        report.textures.push(res);
      } catch (err) {
        report.errors.push({ stage: "texture", id: tex.id, error: err.message });
      }
    }
  }

  // 3. Poly Haven HDRIs (offline-first cache)
  if (profile.useHdriEnvironment) {
    for (const h of manifest.hdris || []) {
      try {
        const res = await fetchPolyHavenHdri(h.id, {
          resolution: h.resolution || profile.hdriSize,
          offline: Boolean(manifest.offline),
        });
        report.hdris.push(res);
      } catch (err) {
        report.errors.push({ stage: "hdri", id: h.id, error: err.message });
      }
    }
  }

  // 4. Theatre.js baked tracks
  for (const tr of manifest.theatre || []) {
    try {
      const baked = await bakeTheatreTrack(tr);
      const outJson = path.join(outDir, `${tr.projectId || "camera"}.theatre.json`);
      fs.writeFileSync(outJson, JSON.stringify(baked, null, 2));
      report.theatreTracks.push({ name: tr.projectId, out: outJson, frameCount: baked.frameCount });
    } catch (err) {
      report.errors.push({ stage: "theatre", name: tr.projectId, error: err.message });
    }
  }

  report.ok = report.errors.length === 0;
  fs.writeFileSync(path.join(outDir, "asset_pipeline_report.json"), JSON.stringify(report, null, 2));
  return report;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (!args.length || args.includes("--help")) {
    console.log("Usage: node core/assets/pipeline.mjs <asset-manifest.json>");
    process.exit(0);
  }
  const manifest = JSON.parse(fs.readFileSync(path.resolve(args[0]), "utf-8"));
  runAssetPipeline(manifest)
    .then((r) => {
      console.log(JSON.stringify({ ok: r.ok, profile: r.profile, models: r.models.length, textures: r.textures.length, hdris: r.hdris.length, theatreTracks: r.theatreTracks.length, errors: r.errors }, null, 2));
      if (!r.ok) process.exit(1);
    })
    .catch((e) => {
      console.error("[asset-pipeline]", e.message);
      process.exit(1);
    });
}
