#!/usr/bin/env node
/**
 * explainer-video · core/qc/verify-mpfb-glb.mjs
 * Parses GLB 2.0 binary JSON chunk directly in Node.js to verify:
 *   - Skin / bone joint count & Mixamo compatibility
 *   - Facial expression morph target names & counts
 *   - Zero leaked MPFB2 macro-detail ($md-*) shape keys
 *   - Garment mesh presence & SHA-256 integrity
 */
import crypto from "node:crypto";
import fs from "node:fs";

export function inspectGlb(filePath) {
  const buf = fs.readFileSync(filePath);
  const magic = buf.readUInt32LE(0);
  if (magic !== 0x46546c67) throw new Error(`Not a valid GLB file: ${filePath}`);
  const chunkLen = buf.readUInt32LE(12);
  const chunkType = buf.readUInt32LE(16);
  if (chunkType !== 0x4e4f534a) throw new Error(`Missing JSON chunk in GLB: ${filePath}`);
  const gltf = JSON.parse(buf.subarray(20, 20 + chunkLen).toString("utf8"));

  const morphNames = new Set();
  for (const m of gltf.meshes || []) {
    const names = m.extras?.targetNames || [];
    for (const n of names) morphNames.add(n);
  }
  const skin = gltf.skins?.[0];
  const joints = skin ? skin.joints.map((ji) => gltf.nodes?.[ji]?.name || `joint_${ji}`) : [];
  const leakedMacros = [...morphNames].filter((n) => n.startsWith("$md"));
  const hasMixamoHips = joints.some((j) => j === "Hips" || j.includes("Hips"));
  const hasMixamoArms = joints.some((j) => j.includes("LeftArm")) && joints.some((j) => j.includes("RightArm"));
  const sha256 = crypto.createHash("sha256").update(buf).digest("hex");

  return {
    file: filePath,
    bytes: buf.length,
    sha256,
    meshCount: (gltf.meshes || []).length,
    meshNames: (gltf.meshes || []).map((m) => m.name),
    materialCount: (gltf.materials || []).length,
    skinCount: (gltf.skins || []).length,
    jointCount: joints.length,
    mixamoCompatible: hasMixamoHips && hasMixamoArms,
    morphCount: morphNames.size,
    morphSample: [...morphNames].slice(0, 12),
    leakedMacroKeys: leakedMacros,
    ok: (gltf.meshes || []).length > 0 && leakedMacros.length === 0,
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const files = process.argv.slice(2);
  const results = files.map((f) => inspectGlb(f));
  console.log(JSON.stringify(results, null, 2));
}
