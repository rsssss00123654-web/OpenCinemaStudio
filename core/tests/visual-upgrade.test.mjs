import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { resolveQualityProfile } from "../assets/profiles.mjs";
import { generateScultaAsset } from "../assets/sculta-adapter.mjs";
import { fetchPolyHavenTexture, fetchPolyHavenHdri } from "../assets/polyhaven-adapter.mjs";
import { optimizeGLB } from "../assets/glb-optimize.mjs";
import { bakeTheatreTrack } from "../assets/theatre-bake.mjs";
import { createBakedTheatreRig, createKeyframeRig } from "../runtime/theatre-adapter.js";

test("quality profiles expose fast, cinematic, and ultra", () => {
  const fast = resolveQualityProfile("fast");
  const cin = resolveQualityProfile("cinematic");
  const ultra = resolveQualityProfile("ultra");
  assert.equal(fast.maxTexturePx, 512);
  assert.equal(cin.textureSize, "1k");
  assert.equal(ultra.textureSize, "2k");
  assert.throws(() => resolveQualityProfile("unknown-profile"));
});

test("sculta adapter caches generated GLB and preserves named parts", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "sculta-test-"));
  try {
    const script = 'units("mm")\npart_a = box(20, 20, 10) | group("part_a")\npart_b = cyl(6, 15, segs=16) | move(0, 0, 12) | group("part_b")';
    const r1 = generateScultaAsset({ name: "unit-pair", script, cacheDir: tmp });
    assert.equal(r1.ok, true);
    assert.equal(r1.cached, false);
    assert.ok(fs.statSync(r1.glbPath).size > 500);
    const r2 = generateScultaAsset({ name: "unit-pair", script, cacheDir: tmp });
    assert.equal(r2.cached, true);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("polyhaven adapter serves cached CC0 textures & HDRIs offline", async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ph-cache-test-"));
  try {
    const texDir = path.join(tmp, "textures/metal_plate/1k");
    const hdriDir = path.join(tmp, "hdris/blocky_photo_studio/1k");
    fs.mkdirSync(texDir, { recursive: true });
    fs.mkdirSync(hdriDir, { recursive: true });
    const texPath = path.join(texDir, "diffuse.png");
    const hdriPath = path.join(hdriDir, "studio.hdr");
    fs.copyFileSync("core/tests/fixtures/standalone/polyhaven/textures/metal_plate/1k/diffuse.png", texPath);
    fs.copyFileSync("core/tests/fixtures/standalone/polyhaven/hdri/blocky_photo_studio/1k/studio.hdr", hdriPath);
    fs.writeFileSync(path.join(texDir, "manifest.json"), JSON.stringify({
      id: "metal_plate", type: "texture", resolution: "1k", license: "CC0-1.0", maps: { map: texPath },
    }));
    fs.writeFileSync(path.join(hdriDir, "manifest.json"), JSON.stringify({
      id: "blocky_photo_studio", type: "hdri", resolution: "1k", license: "CC0-1.0", hdriPath,
    }));

    const tex = await fetchPolyHavenTexture("metal_plate", { resolution: "1k", cacheDir: tmp, offline: true });
    assert.equal(tex.cached, true);
    assert.equal(tex.license, "CC0-1.0");
    assert.ok(fs.existsSync(tex.maps.map));
    const hdri = await fetchPolyHavenHdri("blocky_photo_studio", { resolution: "1k", cacheDir: tmp, offline: true });
    assert.equal(hdri.cached, true);
    assert.ok(fs.existsSync(hdri.hdriPath));
    await assert.rejects(() => fetchPolyHavenTexture("definitely_missing_asset_xyz", { cacheDir: tmp, offline: true }));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("glb-optimize shrinks Sculta GLB with zero lost named nodes", async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "glb-opt-test-"));
  try {
    const script = 'units("mm")\npart_a = box(40, 40, 20) | group("part_a")\npart_b = cyl(14, 30, segs=36) | move(0, 0, 22) | group("part_b")';
    const raw = generateScultaAsset({ name: "gear-unit", script, cacheDir: tmp });
    assert.equal(raw.ok, true);
    const outPath = path.join(tmp, "gear.opt.glb");
    const res = await optimizeGLB({
      inputPath: raw.glbPath,
      outputPath: outPath,
      simplifyRatio: 0.85,
      compressMeshopt: true,
    });
    assert.equal(res.ok, true);
    assert.equal(res.lostNodes.length, 0);
    assert.ok(res.afterBytes < res.beforeBytes);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("theatre-bake produces deterministic seek-safe tracks via @theatre/core", async () => {
  const spec = {
    projectId: "unit-cam",
    duration: 4.0,
    fps: 10,
    objects: {
      camera: {
        x: [{ t: 0, v: 0, ease: "easeInOut" }, { t: 4, v: 10 }],
      },
    },
  };
  const baked = await bakeTheatreTrack(spec);
  assert.equal(baked.engine, "@theatre/core");
  assert.equal(baked.frameCount, 41);
  const rig = createBakedTheatreRig(baked);
  const a1 = rig.sampleObject("camera", 2.0);
  const b = rig.sampleObject("camera", 0.5);
  const a2 = rig.sampleObject("camera", 2.0);
  assert.equal(a1.x, a2.x, "Seeking backward/forward must yield identical values");
  assert.ok(a1.x > 4.5 && a1.x < 5.5);
  assert.ok(b.x > 0 && b.x < a1.x, `Expected monotonic curve: 0 < ${b.x} < ${a1.x}`);

  const inline = createKeyframeRig(spec.objects);
  assert.ok(Math.abs(inline.sampleObject("camera", 2.0).x - 5.0) < 0.2);
});
