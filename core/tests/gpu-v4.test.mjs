import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { listGpuProfiles, recommendWorkerPlan, resolveGpuProfile } from "../render/gpu-profiles.mjs";
import { prepareV4Bundle } from "../render/kaggle/orchestrator.mjs";

test("V4 GPU profiles retain compatibility and expose capture/worker metadata", () => {
  const all = listGpuProfiles();
  assert.equal(all.length, 4);
  const cin = resolveGpuProfile("gpu-cinematic");
  assert.equal(cin.captureMode, "async_cdp_writer");
  assert.equal(cin.verifyHardwareWebgl, true);
  assert.equal(resolveGpuProfile("cpu-safe").gpuMode, "local-cpu");
});

test("recommendWorkerPlan never overclaims dual-GPU when unverified", () => {
  const unverified = recommendWorkerPlan({ profile: "gpu-cinematic", gpus: 2, dualGpuIsolated: false, ramGb: 16 });
  assert.equal(unverified.activeGpus, 1);
  assert.equal(unverified.dualGpuVerified, false);

  const verified = recommendWorkerPlan({ profile: "gpu-cinematic", gpus: 2, dualGpuIsolated: true, ramGb: 16 });
  assert.equal(verified.activeGpus, 2);
  assert.equal(verified.dualGpuVerified, true);
  assert.ok(verified.workers >= 2);
});

test("orchestrator dry-run packages cleanly, passes AST check, and refuses unconfirmed submit", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ev-v4-dry-"));
  const res = prepareV4Bundle({
    projectDir: "projects/jet-engine-hindi",
    projectRelHtml: "projects/jet-engine-hindi/index.html",
    outDir: tmp,
    profile: "gpu-cinematic",
    totalFrames: 60,
    extraIncludes: ["projects/asml-euv-hindi/screens.js"],
  });
  assert.equal(res.ok, true);
  assert.equal(res.mode, "dry-run");
  assert.ok(fs.existsSync(res.notebookPath));
  assert.ok(fs.existsSync(res.metadataPath));
  assert.ok(fs.existsSync(res.package.archivePath));

  // Verify generated notebook Python parses cleanly across outer cell + inner runner
  const pyCheck = `
import ast, json
nb = json.load(open(${JSON.stringify(res.notebookPath)}))
src = nb["cells"][0]["source"]
tree = ast.parse(src)
for n in ast.walk(tree):
    if isinstance(n, ast.Assign) and any(getattr(t, "id", None) == "RUNNER" for t in n.targets):
        ast.parse(ast.literal_eval(n.value))
print("AST_OK")
`;
  const out = execFileSync("python3", ["-c", pyCheck], { encoding: "utf8" }).trim();
  assert.equal(out, "AST_OK");

  // Confirm submit refuses without explicit --confirm-kaggle-submit
  assert.throws(() => {
    execFileSync("node", ["core/render/kaggle/orchestrator.mjs", "--mode", "submit", "--kernel-dir", res.kernelDir], { stdio: "pipe" });
  });

  fs.rmSync(tmp, { recursive: true, force: true });
});
