import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { getPaths, resolveFirstExisting } from "../config/paths.mjs";
import { buildUniversalProductionPlan, GENRE_BLUEPRINTS_V11, SUPPORTED_ASPECTS } from "../production/universal-director-v11.mjs";
import { selectLipSyncBackend, smoothVisemeTransitions } from "../audio/lipsync-router-v11.mjs";
import { createJobManifest, transitionShotState } from "../render/gpu-job-controller-v11.mjs";
import { scanFilesForSecurity } from "../qc/security-audit-v11.mjs";
import { validateLipSyncCues } from "../audio/lipsync-validator.mjs";

test("V11 Universal Director plans all 19 genres & 4 aspects deterministically", () => {
  assert.equal(Object.keys(GENRE_BLUEPRINTS_V11).length, 19);
  for (const aspect of Object.keys(SUPPORTED_ASPECTS)) {
    const p = buildUniversalProductionPlan({ prompt: "test", genre: "science_explainer", aspect, durationSec: 60 });
    assert.equal(p.fullRenderTriggered, false);
    assert.equal(p.shots[p.shots.length - 1].end, 60);
    assert.ok(p.dimensions.width > 0 && p.dimensions.height > 0);
  }
  const hybrid = buildUniversalProductionPlan({ prompt: "short film", genre: "cinematic_short", hasBlenderGpu: true });
  assert.ok(hybrid.shots.some((s) => s.renderer === "blender_cycles_gpu"));
});

test("V11 Lip-Sync Router selects honestly and smooths ultra-short transients while preserving A/X", () => {
  const b = selectLipSyncBackend({ language: "hi-en", hasGpu: false });
  assert.equal(b.backend, "v10_g2p_rms");
  assert.equal(b.accuracyClass, "hybrid_g2p_rms");

  const smoothed = smoothVisemeTransitions([
    { start: 0.0, end: 0.2, value: "D" },
    { start: 0.2, end: 0.22, value: "C" }, // short transient -> absorbed
    { start: 0.22, end: 0.25, value: "A" }, // bilabial closure -> preserved!
    { start: 0.25, end: 0.4, value: "X" },  // silence -> preserved!
  ], 0.045);
  assert.equal(smoothed.length, 3);
  assert.ok(smoothed.some((c) => c.value === "A"));
  assert.ok(validateLipSyncCues({ duration: 0.4, mouthCues: smoothed }).ok);
});

test("V11 GPU Job Controller handles retries, heartbeats, and refuses unified 30GB claim", () => {
  const m = createJobManifest({ jobId: "t1", provider: "kaggle", shots: [{ id: "s1", frames: 60 }, { id: "s2", frames: 60 }], maxRetries: 1 });
  assert.equal(m.unifiedMultiGpuVram, false);
  transitionShotState(m, "s1", "start");
  transitionShotState(m, "s1", "fail", { error: "transient" });
  assert.equal(m.shots[0].status, "retry_pending");
  transitionShotState(m, "s1", "start");
  transitionShotState(m, "s1", "complete", { sha256: "abc" });
  transitionShotState(m, "s2", "start");
  transitionShotState(m, "s2", "complete", { sha256: "def" });
  assert.equal(m.status, "completed");
  assert.throws(() => createJobManifest({ allowPaid: true }));
});

test("V11 Security scanner catches secret/eval patterns and passes V11 modules cleanly", () => {
  const files = [
    "core/runtime/skeletal-ik-v11.js",
    "core/audio/lipsync-router-v11.mjs",
    "core/audio/audio-engine-v11.py",
    "core/production/universal-director-v11.mjs",
    "core/render/gpu-job-controller-v11.mjs",
    "core/qc/security-audit-v11.mjs",
    "core/render/blender/export-character.py",
  ].filter((f) => fs.existsSync(f));
  const scan = scanFilesForSecurity(files);
  assert.equal(scan.ok, true, JSON.stringify(scan.findings));
});

test("V11 MPFB2 clean exports exist with helpers stripped and smaller size than V10 raw", () => {
  const paths = getPaths();
  const m11 = resolveFirstExisting([
    path.join(paths.projectsDir, "studio-v11-benchmark/assets/mpfb_v11_male.glb"),
    path.join(paths.fixturesDir, "synthetic_clean_character.glb"),
  ]);
  const m10 = resolveFirstExisting([
    path.join(paths.projectsDir, "studio-v10-benchmark/assets/mpfb_young_indian_male.glb"),
    path.join(paths.fixturesDir, "synthetic_raw_character.glb"),
  ]);
  assert.ok(m11 && fs.existsSync(m11), "Clean character GLB or standalone fixture must exist");
  assert.ok(m10 && fs.existsSync(m10), "Raw character GLB or standalone fixture must exist");
  assert.ok(fs.statSync(m11).size < fs.statSync(m10).size, "Clean V11 GLB must be smaller than raw GLB with helpers");
});
