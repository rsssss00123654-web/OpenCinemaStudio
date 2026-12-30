/**
 * explainer-video · core/render/generative/comfyui-client.mjs
 * Optional read-only ComfyUI local/remote health check & workflow submission client.
 * Never downloads weights, never starts paid cloud instances automatically.
 */
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

export function detectLocalComfyUI(baseDir = path.join(os.homedir(), "ComfyUI")) {
  const installed = fs.existsSync(path.join(baseDir, "main.py"));
  const modelsDir = path.join(baseDir, "models");
  return {
    installed,
    baseDir,
    hasModelsDir: fs.existsSync(modelsDir),
    reason: installed ? "found" : "not_installed_locally",
  };
}

export async function pingComfyUIEndpoint(url = "http://127.0.0.1:8188", timeoutMs = 1500) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch(`${url.replace(/\/$/, "")}/system_stats`, { signal: ctrl.signal });
    return { reachable: r.ok, status: r.status, url };
  } catch (e) {
    return { reachable: false, url, reason: String(e.name === "AbortError" ? "timeout" : e.message) };
  } finally {
    clearTimeout(timer);
  }
}
