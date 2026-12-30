import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { resolveGpuProfile } from "../render/gpu-profiles.mjs";
import { packageRenderJob, scanFileForSecrets } from "../render/kaggle/package-job.mjs";
import { validateFrameSequence } from "../render/kaggle/merge-frames.mjs";
import { AMBIENTCG_RESOLUTION_BY_PROFILE, getCachedAmbientCG } from "../assets/ambientcg-adapter.mjs";
import { validateLicenseEntry, writeLicenseManifest } from "../assets/asset-registry.mjs";

test("gpu profiles expose cpu-safe, gpu-fast, gpu-cinematic, gpu-ultra", () => {
  assert.equal(resolveGpuProfile("cpu-safe").backend, "local-cpu");
  assert.equal(resolveGpuProfile("gpu-fast").backend, "kaggle-three-gpu");
  assert.equal(resolveGpuProfile("gpu-cinematic").enablePostprocessing, true);
  assert.equal(resolveGpuProfile("gpu-ultra").textureMaxPx, 4096);
  assert.throws(() => resolveGpuProfile("bogus"));
});

test("secret scanner blocks embedded API keys and private key headers", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ev-sec-"));
  const bad = path.join(tmp, "leak.js");
  fs.writeFileSync(bad, 'const k = "' + 'AI' + 'zaSyFAKEKEY123456789012345678901234567";\n');
  assert.ok(scanFileForSecrets(bad));
  const good = path.join(tmp, "clean.js");
  fs.writeFileSync(good, "export const x = 42;\n");
  assert.equal(scanFileForSecrets(good), null);
  fs.rmSync(tmp, { recursive: true, force: true });
});

test("package-job excludes forbidden auth files, mp4s, and produces valid archive", () => {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), "ev-pkg-"));
  const proj = path.join(repo, "projects/demo");
  fs.mkdirSync(proj, { recursive: true });
  fs.mkdirSync(path.join(repo, "core/runtime"), { recursive: true });
  fs.mkdirSync(path.join(repo, "core/assets"), { recursive: true });
  fs.writeFileSync(path.join(proj, "index.html"), "<html>ok</html>");
  fs.writeFileSync(path.join(proj, "secret.key"), "should-be-excluded");
  fs.writeFileSync(path.join(proj, "old.mp4"), "should-be-excluded");
  fs.writeFileSync(path.join(repo, "package.json"), '{"name":"demo"}');
  fs.writeFileSync(path.join(repo, "package-lock.json"), '{"lockfileVersion":3}');
  const out = path.join(repo, "out");
  const res = packageRenderJob({ repoRoot: repo, projectDir: proj, outDir: out });
  assert.equal(res.ok, true);
  assert.ok(fs.existsSync(res.archivePath));
  const manifest = JSON.parse(fs.readFileSync(res.manifestPath, "utf8"));
  const paths = manifest.files.map((f) => f.path);
  assert.ok(paths.includes("projects/demo/index.html"));
  assert.ok(!paths.some((p) => p.endsWith(".key") || p.endsWith(".mp4")));
  fs.rmSync(repo, { recursive: true, force: true });
});

test("validateFrameSequence detects missing and corrupt tiny frames", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ev-fr-"));
  fs.writeFileSync(path.join(dir, "f_00000.jpg"), Buffer.alloc(1024, 1));
  fs.writeFileSync(path.join(dir, "f_00002.jpg"), Buffer.alloc(64, 1));
  const res = validateFrameSequence(dir, 3);
  assert.equal(res.ok, false);
  assert.deepEqual(res.missingSample, [1]);
  assert.equal(res.corruptOrTiny.length, 1);
  fs.rmSync(dir, { recursive: true, force: true });
});

test("ambientcg adapter maps resolution profiles and misses cleanly when uncached", () => {
  assert.equal(AMBIENTCG_RESOLUTION_BY_PROFILE["cpu-safe"], "1K");
  assert.equal(AMBIENTCG_RESOLUTION_BY_PROFILE["gpu-cinematic"], "2K");
  assert.equal(AMBIENTCG_RESOLUTION_BY_PROFILE["gpu-ultra"], "4K");
  assert.equal(getCachedAmbientCG("__does_not_exist__", "1K"), null);
});

test("asset-registry validates licenses, computes sha256, and rejects disallowed entries", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ev-lic-"));
  const asset = path.join(tmp, "sample.glb");
  fs.writeFileSync(asset, "glTF-test-bytes");
  const good = {
    name: "Sample Asset",
    creator: "Tester",
    sourceUrl: "https://example.com/sample",
    license: "CC0-1.0",
    attribution: "Optional",
    redistributionAllowed: true,
    filePath: asset,
  };
  assert.equal(validateLicenseEntry(good).ok, true);
  const bad = { ...good, license: "PROPRIETARY-NO-USE" };
  assert.equal(validateLicenseEntry(bad).ok, false);
  const outManifest = path.join(tmp, "asset_license_manifest.json");
  const doc = writeLicenseManifest(outManifest, [good]);
  assert.equal(doc.allValid, true);
  assert.equal(doc.assets[0].sha256.length, 64);
  fs.rmSync(tmp, { recursive: true, force: true });
});
