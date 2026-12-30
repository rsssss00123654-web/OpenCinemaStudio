import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createStoryboardTemplate } from "../production/storyboard-engine.mjs";
import { planV5Production } from "../studio-v5.mjs";
import { runQualityGate } from "../qc/quality-gate.mjs";
import { remuxAnnexBToMp4, probeRawStreamColor } from "../render/direct-encode.mjs";

test("storyboard engine supports hi, hinglish, and en with 60s structure", () => {
  const sb = createStoryboardTemplate({ topic: "Turbofan", lang: "hi", durationSec: 60, aspect: "9:16", fps: 60 });
  assert.equal(sb.schemaVersion, 5);
  assert.equal(sb.resolution, "1080x1920");
  assert.equal(sb.fps, 60);
  assert.ok(sb.scenes.length >= 6);
  assert.ok(sb.qaChecklist.length >= 5);
});

test("studio-v5 dry-run planner writes storyboard and v5_production_plan.json", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ev-v5-"));
  const plan = planV5Production({
    topic: "Jet Engine V5",
    lang: "hi",
    durationSec: 60,
    aspect: "9:16",
    fps: 60,
    profile: "gpu-cinematic",
    voice: "alice",
    backend: "auto",
    encodeMode: "webcodecs_mp4",
    projectDir: tmp,
  });
  assert.equal(plan.totalFrames, 3600);
  assert.equal(plan.backendDecision.selected, "colab");
  assert.ok(fs.existsSync(path.join(tmp, "v5_production_plan.json")));
  assert.ok(fs.existsSync(path.join(tmp, "storyboard.json")));
  fs.rmSync(tmp, { recursive: true, force: true });
});

test("quality-gate validates wc_concat_30fps.mp4 and flags failures honestly", () => {
  const sample = "projects/jet-engine-v3-benchmark/direct_encode_out/wc_concat_30fps.mp4";
  if (fs.existsSync(sample)) {
    const rep = runQualityGate({ mp4Path: sample, expectedWidth: 1080, expectedHeight: 1920, expectedFps: 30, minDurationSec: 0.9 });
    assert.equal(rep.passed, true);
    assert.equal(rep.errorCount, 0);
  }
  const missing = runQualityGate({ mp4Path: "/tmp/__does_not_exist__.mp4" });
  assert.equal(missing.passed, false);
});

test("probeRawStreamColor detects Chromium full-range yuvj420p and remuxAnnexBToMp4 preserves range", () => {
  const raw = "projects/jet-engine-v3-benchmark/direct_encode_out/seg_0000_0_15.h264";
  if (fs.existsSync(raw)) {
    const c = probeRawStreamColor(raw);
    assert.equal(c.isFullRange, true);
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ev-col-"));
    const out = path.join(tmp, "preserved.mp4");
    const r = remuxAnnexBToMp4({ h264Path: raw, outMp4: out, fps: 30, normalizeToTvRange: false });
    assert.equal(r.rangeAction, "preserved_pc");
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
