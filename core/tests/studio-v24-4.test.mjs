import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { ASSET_CATEGORIES, buildQualityAssetLibrary, validateQualityAssetEntry } from "../assets/asset-registry.mjs";
import { compileShotPromptsV243 } from "../production/prompt-intelligence-v24-3.mjs";
import { evaluatePromptQualityV243 } from "../qc/prompt-quality-gate-v24-3.mjs";
import { evaluateComposition } from "../runtime/composition-engine-v24-1.js";

test("V24.4 Quality Asset Library validates all 13 base categories (+ V24.6 extensions) and metadata", () => {
  assert.ok(ASSET_CATEGORIES.length >= 13);
  const lib = buildQualityAssetLibrary([{
    id: "basalt_pbr_v3",
    name: "Volcanic Basalt Procedural PBR",
    category: "volcanic_surfaces",
    source: "internal:core/runtime/materials-pbr.js",
    license: "PROCEDURAL-MIT",
    attribution: "Explainer Video Studio V24.4",
    geometryComplexity: "shader_maps_256",
    textureResolution: "256x256 (GPU-scalable)",
    supportedEngines: ["threejs"],
    approvedCameraDistances: ["macro", "medium", "wide"],
    lodVariants: ["256", "512"],
    knownLimitations: "Procedural fBM approximation; not photogrammetry scan.",
  }]);
  assert.equal(lib.allValid, true);
  assert.ok(lib.assets[0].cacheFingerprint.length === 16);
  const bad = validateQualityAssetEntry({ id: "x", category: "invalid_cat" });
  assert.equal(bad.ok, false);
});

test("V24.4 Prompt Quality Gate V2 rejects overloaded short generative clip and approves focused volcano shot", () => {
  const overloaded = compileShotPromptsV243({
    id: "bad_overload",
    start: 0, end: 2.5,
    engine: "flux2+ltx",
    subject: "active basaltic volcano with glowing lava",
    environment: "rugged volcanic island at dusk",
    cameraAngle: "wide aerial angle",
    cameraMovement: "fast orbit then zoom then crane tilt cutaway",
    lighting: "natural warm crater rim glow with cool twilight sky",
    materials: ["porous dark basalt", "cooling lava crust"],
    motionInstruction: "Stable geometry while orbiting fast and zooming into the vent.",
  });
  const resBad = evaluatePromptQualityV243(overloaded);
  assert.equal(resBad.approved, false);
  assert.ok(resBad.blockers.some((b) => b.includes("Overloaded short generative shot")));

  const good = compileShotPromptsV243({
    id: "volcano_hook_good",
    start: 0, end: 4.5,
    engine: "flux2+ltx",
    subject: "basaltic volcanic cone rising above rugged dark terrain",
    environment: "early dusk volcanic highlands with layered ash haze",
    cameraAngle: "distant aerial three-quarter view",
    cameraMovement: "slow stabilized forward aerial approach",
    lens: "35mm documentary cinema lens",
    composition: "vertical composition with volcano occupying central visual area",
    lighting: "cool twilight skylight contrasting with localized incandescent lava",
    materials: ["porous dark basalt", "fractured cooling lava crust"],
    motionInstruction: "Slow stabilized aerial approach, subtle ash plume drift, stable terrain geometry and horizon, no warping.",
    promptVersion: "v24.4.2",
  });
  const resGood = evaluatePromptQualityV243(good);
  assert.equal(resGood.approved, true, JSON.stringify(resGood.blockers));
  assert.equal(resGood.promptVersion, "v24.4.2");
});

test("V24.4 Adaptive Composition passes both 9:16 and 16:9 safe profiles", () => {
  const p916 = evaluateComposition({ x: 120, y: 420, w: 840, h: 980 }, [{ name: "title", x: 120, y: 150, w: 800, h: 120 }], "youtube_shorts_9x16");
  const p169 = evaluateComposition({ x: 380, y: 180, w: 1160, h: 680 }, [{ name: "title", x: 120, y: 80, w: 680, h: 80 }], "youtube_16x9");
  assert.equal(p916.ok, true);
  assert.equal(p169.ok, true);
});

test("V24.4 Visual Critic flags empty screen gradient & low label contrast honestly", () => {
  const py = fs.existsSync("core/qc/visual-critic-v24-4.py");
  assert.equal(py, true);
  const out = execFileSync("python3", ["-c", `
import json, tempfile, numpy as np
from PIL import Image
import sys; sys.path.insert(0, "core/qc")
import importlib.util
sp = importlib.util.spec_from_file_location("vc", "core/qc/visual-critic-v24-4.py")
vc = importlib.util.module_from_spec(sp); sp.loader.exec_module(vc)
# Synthetic bright sky frame with low-contrast cyan label patch & blank gradient phone screen
arr = np.full((640, 360, 3), [175, 190, 195], dtype=np.uint8)
grad = np.linspace(20, 65, 200).reshape(200, 1, 1).astype(np.uint8)
arr[200:400, 100:260, :] = np.concatenate([grad*0+15, grad*0+40, grad], axis=2)
p = tempfile.mktemp(suffix=".png"); Image.fromarray(arr).save(p)
rep = vc.inspect_frame(p, label_checks=[{"name":"cyan_tag","box":[60,40,300,80],"fgRgb":[118,208,255],"minRatio":4.5}], screen_roi=[110,210,250,390])
plan = vc.build_repair_plan(rep, "test_shot")
print(json.dumps({"passed": rep["deterministicAutomated"]["passed"], "codes": [f["code"] for f in rep["deterministicAutomated"]["failures"]], "subjectiveScore": rep["subjectiveScore"], "withinBudget": plan["withinBudget"]}))
`], { encoding: "utf-8" });
  const parsed = JSON.parse(out.trim());
  assert.equal(parsed.passed, false);
  assert.ok(parsed.codes.includes("LOW_LABEL_CONTRAST"));
  assert.ok(parsed.codes.includes("EMPTY_UNIFORM_REGION"));
  assert.equal(parsed.subjectiveScore, null);
  assert.equal(parsed.withinBudget, true);
});
