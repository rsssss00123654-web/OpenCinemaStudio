import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { ASSET_CATEGORIES, ASSET_PRIORITY_ORDER, selectBestAsset } from "../assets/asset-registry.mjs";
import { auditShotRepetition } from "../production/visual-director-v24-1.mjs";
import { compileShotPromptsV243 } from "../production/prompt-intelligence-v24-3.mjs";

test("V24.6 asset-first selector prefers reusable/public-domain assets and rejects unverified licenses", () => {
  assert.ok(ASSET_CATEGORIES.includes("space_environments"));
  assert.ok(ASSET_CATEGORIES.includes("satellites"));
  assert.equal(ASSET_PRIORITY_ORDER[0], "existing_reusable");

  const pick = selectBestAsset([
    { id: "ai_sat", assetOrigin: "ai_generated", category: "satellites", license: "CC0-1.0", sourceUrl: "local" },
    { id: "bad_sat", assetOrigin: "existing_reusable", category: "satellites", license: "UNKNOWN", sourceUrl: "http://x" },
    { id: "bl_sat", assetOrigin: "blender_authored", category: "satellites", license: "CC0-1.0", filePath: "gps.glb" },
    { id: "pd_sat", assetOrigin: "verified_public_domain", category: "satellites", license: "NASA-PUBLIC-DOMAIN", sourceUrl: "https://nasa.gov" },
  ], { category: "satellites" });

  assert.equal(pick.selected.id, "pd_sat");
  assert.equal(pick.rejected.length, 1);
  assert.equal(pick.rejected[0].id, "bad_sat");
});

test("V24.6 anti-repetition auditor detects repeated cameras/scales and excessive hero reuse", () => {
  const rep = auditShotRepetition([
    { id: "s1", heroAsset: "sat", camera: { mode: "orbit_reveal" }, shotScale: "WS", narrativePurpose: "intro" },
    { id: "s2", heroAsset: "sat", camera: { mode: "orbit_reveal" }, shotScale: "WS", narrativePurpose: "intro" },
    { id: "s3", heroAsset: "sat", camera: { mode: "orbit_reveal" }, shotScale: "WS", narrativePurpose: "intro" },
    { id: "s4", heroAsset: "sat", camera: { mode: "macro_closeup" }, shotScale: "CU", narrativePurpose: "detail", conceptChanged: true },
    { id: "s5", heroAsset: "sat", camera: { mode: "tracking" }, shotScale: "MS", narrativePurpose: "signal" },
  ]);
  assert.equal(rep.ok, false);
  const codes = rep.warnings.map((w) => w.code);
  assert.ok(codes.includes("REPEATED_CAMERA_MODE"));
  assert.ok(codes.includes("REPEATED_SHOT_SCALE"));
  assert.ok(codes.includes("EXCESSIVE_HERO_REUSE"));

  const good = auditShotRepetition([
    { id: "s1", heroAsset: "phone", camera: { mode: "macro_closeup" }, shotScale: "CU", narrativePurpose: "hook" },
    { id: "s2", heroAsset: "earth", camera: { mode: "establishing" }, shotScale: "EWS", narrativePurpose: "reveal" },
    { id: "s3", heroAsset: "sat", camera: { mode: "orbit_reveal" }, shotScale: "MS", narrativePurpose: "clock" },
  ]);
  assert.equal(good.ok, true);
});

test("V24.6 prompt compiler attaches explicit trajectory, temporal & zero-AI-text guards", () => {
  const compiled = compileShotPromptsV243({
    id: "s01",
    start: 0,
    end: 5,
    engine: "flux2+ltx",
    subject: "smartphone held outdoors",
    environment: "urban dusk street",
    visualAction: "offline navigation pulse",
    cameraAngle: "over-the-shoulder close-up",
    cameraMovement: "slow push-in",
    cameraTrajectory: "smooth 15cm forward dolly",
    composition: "phone lower-center, warm bokeh background",
    lighting: "soft blue-hour sky with warm storefront fill",
  });
  assert.equal(compiled.zeroAiTextEnforcement, true);
  assert.equal(compiled.promptVersion, "v24.6.0");
  assert.match(compiled.enginePayloads.ltx.motionPrompt, /smooth 15cm forward dolly/);
  assert.equal(compiled.enginePayloads.flux2.usesSeparateNegativePrompt, false);
  assert.equal(compiled.enginePayloads.ltx.usesSeparateNegativePrompt, true);
});

test("V24.6 visual critic sequence analyzer flags frozen/duplicate frames honestly", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ocs-vc-seq-"));
  try {
    const a = path.join(tmp, "a.png");
    const b = path.join(tmp, "b.png");
    execFileSync("ffmpeg", ["-y", "-v", "error", "-f", "lavfi", "-i", "color=c=#1e293b:s=108x192:d=0.1", "-frames:v", "1", a]);
    fs.copyFileSync(a, b);
    const out = execFileSync("python3", ["core/qc/visual-critic-v24-4.py", "--sequence", a, b], { encoding: "utf8" });
    const parsed = JSON.parse(out);
    assert.equal(parsed.sequenceReport.ok, false);
    assert.equal(parsed.sequenceReport.frozenPairs.length, 1);
    assert.equal(parsed.sequenceReport.modelAssisted.status, "UNAVAILABLE_NO_VLM_LOADED");
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
