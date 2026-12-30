#!/usr/bin/env node
/**
 * explainer-video · core/render/kaggle/package-job.mjs
 * Secure, allowlist-based Kaggle render job packager with secret scanner,
 * SHA-256 manifest, and reproducible dependency spec.
 * NEVER copies home directory, .env, *.key, SSH keys, Kaggle creds, .git, or old MP4s.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const FORBIDDEN_PATH_RE = /(^|[\\/])(\.env(\.|$)|\.git([\\/]|$)|\.ssh([\\/]|$)|\.kaggle([\\/]|$)|\.backups([\\/]|$)|node_modules([\\/]|$)|\.venv([\\/]|$)|el_alice_cache([\\/]|$)|tts_cache([\\/]|$)|qa([\\/]|$)|access_token|kaggle\.json|id_rsa|id_ed25519)/i;
const FORBIDDEN_EXT_RE = /\.(key|pem|p12|pfx|kdbx|mp4|mov|mkv|avi|wav)$/i;
const SECRET_CONTENT_RE = /(AIza[0-9A-Za-z_\-]{30,}|sk_[A-Za-z0-9]{20,}|ghp_[0-9A-Za-z]{30,}|-----BEGIN (RSA|OPENSSH|EC|PRIVATE) KEY-----|ELEVENLABS_API_KEY\s*=\s*['"]?[A-Za-z0-9]{16,}|GEMINI_API_KEY\s*=\s*['"]?[A-Za-z0-9]{16,})/;

export function sha256File(filePath) {
  const h = crypto.createHash("sha256");
  h.update(fs.readFileSync(filePath));
  return h.digest("hex");
}

function collectFiles(rootDir, relPath, out) {
  const full = path.join(rootDir, relPath);
  if (!fs.existsSync(full)) return;
  const st = fs.statSync(full);
  if (st.isDirectory()) {
    for (const entry of fs.readdirSync(full)) {
      const nextRel = path.join(relPath, entry);
      if (FORBIDDEN_PATH_RE.test(nextRel)) continue;
      collectFiles(rootDir, nextRel, out);
    }
    return;
  }
  if (FORBIDDEN_PATH_RE.test(relPath) || FORBIDDEN_EXT_RE.test(relPath)) return;
  out.push(relPath);
}

export function scanFileForSecrets(fullPath) {
  const ext = path.extname(fullPath).toLowerCase();
  if (![".js", ".mjs", ".cjs", ".json", ".html", ".css", ".py", ".md", ".txt", ".sh", ".yml", ".yaml"].includes(ext)) {
    return null;
  }
  const st = fs.statSync(fullPath);
  if (st.size > 2 * 1024 * 1024) return null;
  const txt = fs.readFileSync(fullPath, "utf8");
  const m = txt.match(SECRET_CONTENT_RE);
  return m ? m[0].slice(0, 10) + "..." : null;
}

export function packageRenderJob({
  repoRoot = process.cwd(),
  projectDir,
  outDir,
  extraIncludes = [],
  jobConfig = {},
} = {}) {
  const absRepo = path.resolve(repoRoot);
  const absOut = path.resolve(outDir);
  fs.mkdirSync(absOut, { recursive: true });

  const relProj = path.relative(absRepo, path.resolve(projectDir));
  const includeRoots = [
    relProj,
    "core/runtime",
    "core/assets",
    "assets/cache/polyhaven",
    "package.json",
    "package-lock.json",
    ...extraIncludes,
  ];

  const relFiles = new Set();
  for (const r of includeRoots) {
    collectFiles(absRepo, r, { push: (f) => relFiles.add(f) });
  }

  const sorted = [...relFiles].sort();
  const secretHits = [];
  const manifestFiles = [];
  let totalBytes = 0;

  for (const rel of sorted) {
    const full = path.join(absRepo, rel);
    const hit = scanFileForSecrets(full);
    if (hit) secretHits.push({ file: rel, matchPrefix: hit });
    const sz = fs.statSync(full).size;
    totalBytes += sz;
    manifestFiles.push({ path: rel, bytes: sz, sha256: sha256File(full) });
  }

  if (secretHits.length > 0) {
    throw new Error(`Secret scan BLOCKED packaging: ${JSON.stringify(secretHits)}`);
  }

  const manifest = {
    schemaVersion: 1,
    createdAt: new Date().toISOString(),
    project: relProj,
    fileCount: manifestFiles.length,
    uncompressedBytes: totalBytes,
    jobConfig,
    files: manifestFiles,
  };
  const manifestPath = path.join(absOut, "job_manifest.json");
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));

  const archivePath = path.join(absOut, "render_job.tar.gz");
  const listPath = path.join(absOut, "files.list");
  fs.writeFileSync(listPath, sorted.join("\n") + "\n");
  execFileSync("tar", ["-czf", archivePath, "-C", absRepo, "-T", listPath]);
  fs.unlinkSync(listPath);

  const archiveSha256 = sha256File(archivePath);
  const archiveBytes = fs.statSync(archivePath).size;
  return {
    ok: true,
    archivePath,
    archiveBytes,
    archiveSha256,
    manifestPath,
    fileCount: manifestFiles.length,
    uncompressedBytes: totalBytes,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const get = (f, d = null) => {
    const i = args.indexOf(f);
    return i >= 0 && i + 1 < args.length ? args[i + 1] : d;
  };
  const project = get("--project");
  const out = get("--out");
  const extraRaw = get("--extra", "");
  const extraIncludes = extraRaw ? extraRaw.split(",").map((s) => s.trim()).filter(Boolean) : [];
  if (!project || !out) {
    console.log("Usage: node core/render/kaggle/package-job.mjs --project <dir> --out <dir> [--extra a,b]");
    process.exit(1);
  }
  const res = packageRenderJob({ projectDir: project, outDir: out, extraIncludes });
  console.log(JSON.stringify(res, null, 2));
}
