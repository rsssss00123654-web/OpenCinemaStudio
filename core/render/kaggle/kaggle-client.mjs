/**
 * explainer-video · core/render/kaggle/kaggle-client.mjs
 * Safe wrapper around the authenticated Kaggle CLI (`~/.kaggle-env/bin/kaggle`).
 * Never reads or logs credential files or tokens.
 */
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";

export function findKaggleCli() {
  const candidates = [
    process.env.KAGGLE_CLI,
    path.join(os.homedir(), ".kaggle-env", "bin", "kaggle"),
    "kaggle",
  ].filter(Boolean);
  for (const bin of candidates) {
    try {
      const out = execFileSync(bin, ["--version"], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
      if (/kaggle/i.test(out)) return { bin, version: out.trim() };
    } catch {
      // try next candidate
    }
  }
  throw new Error("Kaggle CLI not found. Set KAGGLE_CLI or install in ~/.kaggle-env.");
}

export function pushKernel({ dir, accelerator = "NvidiaTeslaT4", timeoutSec = 3600, noRun = false } = {}) {
  const { bin } = findKaggleCli();
  const args = ["kernels", "push", "-p", path.resolve(dir), "-t", String(timeoutSec)];
  if (accelerator) args.push("--accelerator", accelerator);
  if (noRun) args.push("--no-run");
  return execFileSync(bin, args, { encoding: "utf8" }).trim();
}

export function getKernelStatus(slug) {
  const { bin } = findKaggleCli();
  return execFileSync(bin, ["kernels", "status", slug], { encoding: "utf8" }).trim();
}

export function downloadKernelOutput(slug, outDir, { force = true } = {}) {
  const { bin } = findKaggleCli();
  const args = ["kernels", "output", slug, "-p", path.resolve(outDir)];
  if (force) args.push("--force");
  return execFileSync(bin, args, { encoding: "utf8" }).trim();
}

export function uploadPrivateDataset(dir, { versionMessage = null, create = false } = {}) {
  const { bin } = findKaggleCli();
  const args = create
    ? ["datasets", "create", "-p", path.resolve(dir), "--dir-mode", "zip"]
    : ["datasets", "version", "-p", path.resolve(dir), "-m", versionMessage || "Updated render job package", "--dir-mode", "zip"];
  return execFileSync(bin, args, { encoding: "utf8" }).trim();
}
