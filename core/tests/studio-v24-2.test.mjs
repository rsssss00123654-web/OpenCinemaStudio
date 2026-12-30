import test from "node:test";
import assert from "node:assert/strict";
import { GPU_PROFILES } from "../render/gpu-profiles.mjs";
import { computeAdaptiveWorkers, CAMERA_MODES } from "../production/visual-director-v24-1.mjs";

test("V24.2 cpu-safe defaults to 1 worker based on measured 4-vCPU SwiftShader benchmark", () => {
  assert.equal(GPU_PROFILES["cpu-safe"].workers, 1);
  assert.equal(GPU_PROFILES["cpu-safe"].autoSelectWorkers, true);
  assert.equal(computeAdaptiveWorkers({ isHardwareGpu: false, vramMb: 0, cpuCount: 4 }), 1);
  assert.equal(computeAdaptiveWorkers({ isHardwareGpu: true, vramMb: 15000, cpuCount: 4 }), 2);
});

test("V24.2 CameraDirector exposes cinematic insert & low-angle macro modes", () => {
  assert.ok(CAMERA_MODES.includes("detail_insert"));
  assert.ok(CAMERA_MODES.includes("low_angle_macro"));
  assert.ok(CAMERA_MODES.includes("match_cut"));
});
