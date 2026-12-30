/**
 * explainer-video · core/render/adapters/hyperframes-adapter.mjs
 * Thin executable wrapper around the isolated HyperFrames CLI binary
 * installed at `core/render/adapters/node_tools/node_modules/.bin/hyperframes`.
 * Never launches a video render unless explicitly requested by caller.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

export function resolveHyperFramesBin() {
  const bin = path.resolve("core/render/adapters/node_tools/node_modules/.bin/hyperframes");
  return fs.existsSync(bin) ? bin : null;
}

export function probeHyperFrames() {
  const bin = resolveHyperFramesBin();
  if (!bin) return { ok: false, installed: false, reason: "binary_not_found" };
  try {
    const version = execFileSync(bin, ["--version"], { encoding: "utf8", timeout: 10000 }).trim();
    return { ok: true, installed: true, binary: bin, version, license: "Apache-2.0" };
  } catch (err) {
    return { ok: false, installed: true, binary: bin, reason: String(err.message || err) };
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  console.log(JSON.stringify(probeHyperFrames(), null, 2));
}
