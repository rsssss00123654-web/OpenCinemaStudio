/**
 * explainer-video · core/render/colab/colab-client.mjs
 * Safe wrapper around `google-colab-cli` using persistent ADC auth (`--auth adc`).
 * - Never prints, reads, or exposes OAuth/ADC tokens.
 * - Never creates billable sessions unless explicitly requested via `startSession()`.
 */
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";

export function findColabCli() {
  const candidates = [
    process.env.COLAB_CLI,
    path.join(os.homedir(), ".local", "bin", "colab"),
    "colab",
  ].filter(Boolean);
  for (const bin of candidates) {
    try {
      const out = execFileSync(bin, ["-h"], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
      if (/colab cli/i.test(out)) return { bin };
    } catch {
      // try next candidate
    }
  }
  throw new Error("Colab CLI not found. Install google-colab-cli or set COLAB_CLI.");
}

function runColab(args, { timeoutMs = 120000 } = {}) {
  const { bin } = findColabCli();
  return execFileSync(bin, ["--auth", "adc", ...args], {
    encoding: "utf8",
    timeout: timeoutMs,
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

export function getColabStatus(session = null) {
  const args = ["status"];
  if (session) args.push("-s", session);
  return runColab(args, { timeoutMs: 30000 });
}

export function getColabUsage() {
  return runColab(["usage"], { timeoutMs: 30000 });
}

export function uploadToColab(localPath, remotePath, { session, timeoutMs = 300000 } = {}) {
  const args = ["upload"];
  if (session) args.push("-s", session);
  args.push(path.resolve(localPath), remotePath);
  return runColab(args, { timeoutMs });
}

export function downloadFromColab(remotePath, localPath, { session, timeoutMs = 300000 } = {}) {
  const args = ["download"];
  if (session) args.push("-s", session);
  args.push(remotePath, path.resolve(localPath));
  return runColab(args, { timeoutMs });
}

export function execColabFile(localPyPath, { session, timeoutSec = 300, env = {} } = {}) {
  const args = ["exec"];
  if (session) args.push("-s", session);
  args.push("-f", path.resolve(localPyPath), "--timeout", String(timeoutSec));
  for (const [k, v] of Object.entries(env)) {
    args.push("--env", `${k}=${v}`);
  }
  return runColab(args, { timeoutMs: (timeoutSec + 60) * 1000 });
}

export function stopColabSession(session) {
  const args = ["stop"];
  if (session) args.push("-s", session);
  return runColab(args, { timeoutMs: 60000 });
}
