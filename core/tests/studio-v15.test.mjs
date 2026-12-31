import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { getPaths, resolveFirstExisting } from "../config/paths.mjs";
import { countBillableChars, checkElevenLabsBudget } from "../audio/credit-guard-v14.mjs";
import { normalizeDevanagari, buildSharedVisemeTrack, sampleVisemeAt, buildSafeHindiSubtitles } from "../audio/hindi-viseme-pipeline-v15.mjs";
import { validateIngestedAsset } from "../assets/media-ingest-v15.mjs";
import { runStudioV15 } from "../studio-v15.mjs";

test("V15 credit guard counts tags, retries, and skips cached IDs", () => {
  const c = countBillableChars("[solemn] कुरुक्षेत्र");
  assert.equal(c.rawBillableChars, 20);
  const res = checkElevenLabsBudget({
    requests: [
      { id: "cached_1", text: "[warm] नमस्ते" },
      { id: "new_1", text: "[solemn] कुरुक्षेत्र" },
    ],
    approved: true,
    cachedRequestIds: ["cached_1"],
    estimatedRetryFactor: 1.25,
    maxBillableChars: 30,
  });
  assert.equal(res.ok, true);
  assert.equal(res.projectedWithRetries, 25);
  assert.ok(res.cachedSkippedChars > 0);
});

test("V15 Hindi viseme pipeline supports bilabials, coarticulation, English & safe subtitles", () => {
  assert.equal(normalizeDevanagari("[warm]  मीरा   बेटा  "), "मीरा बेटा");
  const track = buildSharedVisemeTrack({
    words: [
      { text: "पापा", start: 0.2, end: 0.8, score: 0.92 },
      { text: "AI", start: 1.1, end: 1.5, score: 0.88 },
    ],
    durationSec: 2.0,
  });
  assert.ok(track.bilabialCount >= 2);
  assert.ok(track.silenceCount >= 2);
  assert.equal(track.acousticPhonemeVerified, false);
  assert.equal(sampleVisemeAt(track, 0.22).viseme, "MBP");
  assert.equal(sampleVisemeAt(track, 0.22).closure, 1.0);
  const subs = buildSafeHindiSubtitles({ words: [{ text: "मीरा", start: 0.2, end: 0.5 }, { text: "बेटा।", start: 0.55, end: 1.0 }], speaker: "Brian" });
  assert.equal(subs.length, 1);
  assert.equal(subs[0].speaker, "Brian");
});

test("V15 media ingest probes real local PNGs and enforces provenance", () => {
  const paths = getPaths();
  const samplePng = resolveFirstExisting([
    path.join(paths.projectsDir, "studio-v14-stills/hyperframes_hindi_title.png"),
    path.join(paths.fixturesDir, "synthetic_title_1280x720.png"),
  ]);
  assert.ok(samplePng, "Sample 1280px PNG or standalone fixture must exist");
  const bad = validateIngestedAsset({ filePath: samplePng });
  assert.equal(bad.ok, false);
  assert.ok(bad.issues.length >= 3);
  const ok = validateIngestedAsset({
    filePath: samplePng,
    source: "local_hyperframes_v14",
    creator: "explainer-video",
    license: "CC0-1.0",
    commercialUse: true,
    redistributionAllowed: true,
  });
  assert.equal(ok.ok, true);
  assert.equal(ok.width, 1280);
});

test("V15 master CLI supports plan/inspect/estimate/prepare and blocks render by default", () => {
  const plan = runStudioV15(["plan", "--genre", "family_drama", "--duration", "60"]);
  assert.equal(plan.dryRunOnly, true);
  assert.equal(plan.liveApiCalls, 0);
  assert.equal(plan.videoGenerated, false);
  const r = runStudioV15(["render"]);
  assert.equal(r.ok, false);
  assert.equal(r.refused, true);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ocs-v15-prep-"));
  try {
    const outHtml = path.join(tmpDir, "preproduction_review.html");
    const prep = runStudioV15(["prepare", "--out", outHtml]);
    assert.equal(prep.ok, true);
    assert.ok(fs.existsSync(outHtml) && fs.statSync(outHtml).size > 500);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
