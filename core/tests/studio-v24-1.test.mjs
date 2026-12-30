import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ContentCacheV241, computeFingerprint } from "../cache/content-cache-v24-1.mjs";
import {
  buildShotManifest,
  routeOptimalEngine,
  planIncrementalBuild,
  VISUAL_STYLE_SPEC_DEFAULT,
} from "../production/visual-director-v24-1.mjs";
import { evaluateComposition, detectCollisions } from "../runtime/composition-engine-v24-1.js";
import { validateScientificClaims, validateMatrixProduct } from "../qc/scientific-validator-v24-1.mjs";

test("V24.1 ContentCache atomic put/get, hash verify, and hit/miss stats", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ev-cache-v241-"));
  const asset = path.join(dir, "shot01.mp4");
  fs.writeFileSync(asset, "synthetic-frame-bytes");
  const cache = new ContentCacheV241(path.join(dir, "cache"));
  const key = computeFingerprint({ id: "shot01", seed: 42 });
  assert.equal(cache.hasValid(key), false);
  cache.putFile(key, asset, { category: "shot", metadata: { engine: "threejs" } });
  assert.equal(cache.hasValid(key), true);
  assert.equal(cache.stats().hitRate, 0.5);
  assert.equal(cache.invalidateByCategory("shot"), 1);
  assert.equal(cache.hasValid(key), false);
  fs.rmSync(dir, { recursive: true, force: true });
});

test("V24.1 VisualDirector routes engines and plans incremental regeneration", () => {
  assert.equal(routeOptimalEngine({ requiresFactualGeometry: true }), "threejs");
  assert.equal(routeOptimalEngine({ requiresExactMath: true, kind: "matrix" }), "hyperframes_mg");
  assert.equal(routeOptimalEngine({ requiresPhotorealMotion: true }), "flux2+ltx");
  assert.equal(routeOptimalEngine({ requiresExactMath: true, kind: "chart" }), "echarts");

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ev-dir-v241-"));
  const s1File = path.join(dir, "s1.mp4");
  const s2File = path.join(dir, "s2.mp4");
  fs.writeFileSync(s1File, "a"); fs.writeFileSync(s2File, "b");
  const s1 = buildShotManifest({ id: "s1", start: 0, end: 4, requiresPhotorealMotion: true });
  const s2 = buildShotManifest({ id: "s2", start: 4, end: 7, requiresFactualGeometry: true });
  const s2StyleOnly = buildShotManifest(
    { id: "s2", start: 4, end: 7, requiresFactualGeometry: true },
    { styleSpec: { ...VISUAL_STYLE_SPEC_DEFAULT, contrast: 1.12 } }
  );
  const plan = planIncrementalBuild([s1, s2], [s1, s2StyleOnly], { existingFiles: new Map([["s1", s1File], ["s2", s2File]]) });
  assert.equal(plan.reuseCount, 1);
  assert.equal(plan.actions[0].action, "reuse_cached");
  assert.equal(plan.actions[1].action, "regrade_shot");
  fs.rmSync(dir, { recursive: true, force: true });
});

test("V24.1 CompositionEngine checks safe zones, clipping, and label collisions", () => {
  const clean = evaluateComposition(
    { x: 140, y: 360, w: 800, h: 900 },
    [{ name: "title", x: 140, y: 150, w: 800, h: 120 }, { name: "sub", x: 160, y: 1480, w: 760, h: 110 }],
    "youtube_shorts_9x16"
  );
  assert.equal(clean.ok, true);
  assert.equal(clean.collisions.length, 0);

  const bad = detectCollisions([
    { name: "a", x: 100, y: 100, w: 200, h: 100 },
    { name: "b", x: 220, y: 120, w: 200, h: 100 },
  ]);
  assert.equal(bad.length, 1);
});

test("V24.1 ScientificValidator flags misleading CPU claim and verifies matrix product", () => {
  const res = validateScientificClaims([
    { id: "c1", statement: "A CPU is only sequential and cannot run parallel tasks." },
    { id: "c2", statement: "AI chip delivers 100x speedup on conceptual demo.", isConceptualIllustration: true },
  ]);
  assert.equal(res.ok, false);
  assert.equal(res.blockerCount, 1);
  assert.equal(res.claims[0].status, "FAIL_MISLEADING");
  assert.equal(res.claims[1].status, "PASS");

  const matOk = validateMatrixProduct([[2, 1], [3, 4]], [[1, 0], [2, 5]], [[4, 5], [11, 20]]);
  assert.equal(matOk.ok, true);
  const matBad = validateMatrixProduct([[2, 1], [3, 4]], [[1, 0], [2, 5]], [[99, 5], [11, 20]]);
  assert.equal(matBad.ok, false);
});
