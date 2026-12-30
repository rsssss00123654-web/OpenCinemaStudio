#!/usr/bin/env node
/**
 * explainer-video · core/assets/glb-optimize.mjs
 * Offline GLB optimizer powered by glTF Transform + Meshoptimizer.
 *
 * Guarantees:
 *   - Strictly preserves node names, hierarchy, pivots, material assignments,
 *     and animation tracks (never runs `join()` or `flatten()` on assemblies!).
 *   - Deduplicates identical geometries/materials & prunes truly unused resources.
 *   - Optimizes vertex cache ordering (`reorder`) via MeshoptEncoder.
 *   - Optional mesh simplification (`MeshoptSimplifier`) with configurable ratio/error.
 *   - Optional `EXT_meshopt_compression` for compact storage.
 *   - Reports before/after bytes, triangle/vertex counts, mesh counts, and node names.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { NodeIO, Logger } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { dedup, prune, reorder, simplify, meshopt } from "@gltf-transform/functions";
import { MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";

export function inspectDocumentStats(doc) {
  const root = doc.getRoot();
  const meshes = root.listMeshes();
  const nodes = root.listNodes();
  const materials = root.listMaterials();
  const animations = root.listAnimations();
  const textures = root.listTextures();
  let vertices = 0;
  let triangles = 0;
  let primitives = 0;

  for (const m of meshes) {
    for (const p of m.listPrimitives()) {
      primitives++;
      const pos = p.getAttribute("POSITION");
      if (pos) vertices += pos.getCount();
      const idx = p.getIndices();
      if (idx) triangles += Math.floor(idx.getCount() / 3);
      else if (pos) triangles += Math.floor(pos.getCount() / 3);
    }
  }
  return {
    nodeCount: nodes.length,
    nodeNames: nodes.map((n) => n.getName()).filter(Boolean),
    meshCount: meshes.length,
    primitives,
    materialCount: materials.length,
    textureCount: textures.length,
    animationCount: animations.length,
    animationNames: animations.map((a) => a.getName()).filter(Boolean),
    vertices,
    triangles,
  };
}

export async function optimizeGLB({
  inputPath,
  outputPath,
  dedupAssets = true,
  pruneUnused = true,
  reorderVertices = true,
  simplifyRatio = 1.0,
  simplifyError = 0.005,
  compressMeshopt = false,
} = {}) {
  const inAbs = path.resolve(inputPath);
  const outAbs = path.resolve(outputPath);
  if (!fs.existsSync(inAbs)) throw new Error(`Input GLB not found: ${inAbs}`);

  await MeshoptEncoder.ready;
  await MeshoptSimplifier.ready;

  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({
      "meshopt.encoder": MeshoptEncoder,
      "meshopt.decoder": MeshoptEncoder, // NodeIO uses encoder only for writing; keep valid dependency map
    });

  const beforeBytes = fs.statSync(inAbs).size;
  const doc = await io.read(inAbs);
  doc.setLogger(new Logger(Logger.Verbosity.ERROR));
  const before = inspectDocumentStats(doc);

  const transforms = [];
  if (dedupAssets) transforms.push(dedup());
  if (pruneUnused) transforms.push(prune({ keepAttributes: true, keepLeaves: true }));
  if (simplifyRatio < 0.999) {
    transforms.push(
      simplify({
        simplifier: MeshoptSimplifier,
        ratio: simplifyRatio,
        error: simplifyError,
        lockBorder: true,
      })
    );
  }
  if (reorderVertices) transforms.push(reorder({ encoder: MeshoptEncoder }));
  if (compressMeshopt) transforms.push(meshopt({ encoder: MeshoptEncoder, level: "medium" }));

  if (transforms.length) {
    await doc.transform(...transforms);
  }

  fs.mkdirSync(path.dirname(outAbs), { recursive: true });
  await io.write(outAbs, doc);

  const afterBytes = fs.statSync(outAbs).size;
  const after = inspectDocumentStats(doc);

  // Verify named nodes & animations survived intact
  const lostNodes = before.nodeNames.filter((n) => !after.nodeNames.includes(n));
  const lostAnimations = before.animationNames.filter((n) => !after.animationNames.includes(n));
  const savingsPct = beforeBytes > 0 ? Number((((beforeBytes - afterBytes) / beforeBytes) * 100).toFixed(2)) : 0;

  return {
    ok: lostNodes.length === 0 && lostAnimations.length === 0,
    inputPath: inAbs,
    outputPath: outAbs,
    beforeBytes,
    afterBytes,
    savingsPct,
    compressedMeshopt: compressMeshopt,
    simplifyRatio,
    lostNodes,
    lostAnimations,
    before,
    after,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (!args.length || args.includes("--help")) {
    console.log("Usage: node core/assets/glb-optimize.mjs <input.glb> --out <output.glb> [--simplify 0.85] [--error 0.005] [--meshopt] [--no-dedup] [--no-prune]");
    process.exit(0);
  }
  const get = (f, d = null) => {
    const i = args.indexOf(f);
    return i >= 0 && i + 1 < args.length ? args[i + 1] : d;
  };
  optimizeGLB({
    inputPath: args[0],
    outputPath: get("--out") || args[0].replace(/\.glb$/i, ".opt.glb"),
    simplifyRatio: Number(get("--simplify", "1.0")),
    simplifyError: Number(get("--error", "0.005")),
    compressMeshopt: args.includes("--meshopt"),
    dedupAssets: !args.includes("--no-dedup"),
    pruneUnused: !args.includes("--no-prune"),
  })
    .then((r) => {
      console.log(JSON.stringify(r, null, 2));
      if (!r.ok) process.exit(2);
    })
    .catch((e) => {
      console.error("[glb-optimize]", e.message);
      process.exit(1);
    });
}
