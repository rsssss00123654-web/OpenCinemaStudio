/**
 * OpenCinemaStudio · core/config/paths.mjs
 * Centralized, configurable external & local path resolver.
 * Keeps the public source repository independent of private production workspaces,
 * caches, model weights, and credentials.
 *
 * Environment variable overrides:
 *   OCS_CONFIG_DIR        Credential & user config dir (default: ~/.config/explainer-video)
 *   OCS_DATA_ROOT         Base directory for mutable data (default: repo root)
 *   OCS_ASSETS_DIR        Reusable asset root (default: <dataRoot>/assets)
 *   OCS_CACHE_DIR         Asset download cache (default: <assetsDir>/cache)
 *   OCS_MODEL_CACHE_DIR   External AI model weights cache (default: ~/.cache/opencinemastudio/models)
 *   OCS_RENDER_CACHE_DIR  Content-addressed shot/render cache (default: <dataRoot>/.cache/render)
 *   OCS_PROJECTS_DIR      Production project workspaces (default: <dataRoot>/projects)
 *   OCS_REPORTS_DIR       Generated reports directory (default: <dataRoot>/reports)
 *   OCS_TEMP_DIR          Scratch/temp directory (default: <tmpdir>/opencinemastudio)
 *   OCS_GPU_ARTIFACTS_DIR Remote GPU job artifacts cache (default: <dataRoot>/.cache/gpu-jobs)
 *   OCS_FIXTURES_DIR      Standalone deterministic test fixtures (default: <repoRoot>/core/tests/fixtures/standalone)
 *   OCS_ALIGN_PYTHON      Optional WhisperX alignment Python binary
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(__dirname, "../..");

export function expandHome(p) {
  if (!p) return p;
  if (p === "~") return os.homedir();
  if (p.startsWith("~/")) return path.join(os.homedir(), p.slice(2));
  return p;
}

export function getPaths(env = process.env) {
  const repoRoot = REPO_ROOT;
  const dataRoot = path.resolve(expandHome(env.OCS_DATA_ROOT || repoRoot));
  const assetsDir = path.resolve(expandHome(env.OCS_ASSETS_DIR || path.join(dataRoot, "assets")));
  const cacheDir = path.resolve(expandHome(env.OCS_CACHE_DIR || path.join(assetsDir, "cache")));
  const configDir = path.resolve(
    expandHome(env.OCS_CONFIG_DIR || path.join(os.homedir(), ".config", "explainer-video"))
  );
  const modelCacheDir = path.resolve(
    expandHome(env.OCS_MODEL_CACHE_DIR || path.join(os.homedir(), ".cache", "opencinemastudio", "models"))
  );
  const renderCacheDir = path.resolve(
    expandHome(env.OCS_RENDER_CACHE_DIR || path.join(dataRoot, ".cache", "render"))
  );
  const projectsDir = path.resolve(expandHome(env.OCS_PROJECTS_DIR || path.join(dataRoot, "projects")));
  const reportsDir = path.resolve(expandHome(env.OCS_REPORTS_DIR || path.join(dataRoot, "reports")));
  const tempDir = path.resolve(expandHome(env.OCS_TEMP_DIR || path.join(os.tmpdir(), "opencinemastudio")));
  const gpuArtifactsDir = path.resolve(
    expandHome(env.OCS_GPU_ARTIFACTS_DIR || path.join(dataRoot, ".cache", "gpu-jobs"))
  );
  const fixturesDir = path.resolve(
    expandHome(env.OCS_FIXTURES_DIR || path.join(repoRoot, "core", "tests", "fixtures", "standalone"))
  );

  return {
    repoRoot,
    configDir,
    dataRoot,
    assetsDir,
    cacheDir,
    modelCacheDir,
    renderCacheDir,
    projectsDir,
    reportsDir,
    tempDir,
    gpuArtifactsDir,
    fixturesDir,
  };
}

/**
 * Resolve a credential path without reading or logging its contents.
 */
export function resolveCredentialStatus(envVar, keyFilename, env = process.env) {
  const fromEnv = Boolean(env[envVar] && String(env[envVar]).trim().length > 0);
  const keyPath = path.join(getPaths(env).configDir, keyFilename);
  let filePresent = false;
  let mode = null;
  try {
    const st = fs.statSync(keyPath);
    filePresent = st.isFile() && st.size > 0;
    mode = (st.mode & 0o777).toString(8);
  } catch {
    filePresent = false;
  }
  return {
    configured: fromEnv || filePresent,
    source: fromEnv ? "env" : filePresent ? "config_file" : "none",
    keyFileMode: mode,
  };
}

/**
 * Resolve a read-only data file across ordered search candidates.
 * Returns the first existing absolute path, or null.
 */
export function resolveFirstExisting(candidates) {
  for (const c of candidates) {
    if (c && fs.existsSync(c)) return path.resolve(c);
  }
  return null;
}
