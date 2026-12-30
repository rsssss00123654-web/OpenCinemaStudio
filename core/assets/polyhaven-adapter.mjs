#!/usr/bin/env node
/**
 * explainer-video · core/assets/polyhaven-adapter.mjs
 * Official Poly Haven CC0 Public API downloader & offline local cache.
 *
 * - Compliant descriptive User-Agent per Poly Haven API guidelines.
 * - Defaults to 1K resolution (CPU VM friendly; supports 512 / 1k / 2k).
 * - Downloads PBR texture maps (Diffuse, Roughness, Normal GL, optional Metal)
 *   and studio/industrial HDRI environment maps (.hdr).
 * - Writes local `manifest.json` + repository-wide `attribution.json` (CC0).
 * - Strictly offline-safe: checks local cache first and supports `--offline`.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(__dirname, "../..");
export const DEFAULT_POLYHAVEN_CACHE = path.join(REPO_ROOT, "assets/cache/polyhaven");
export const POLYHAVEN_API = "https://api.polyhaven.com";
export const USER_AGENT = "doorlessai-explainer-video/4.0 (+https://github.com/doorlessai/explainer-video)";

async function fetchJson(url, timeoutMs = 25000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers: { "User-Agent": USER_AGENT }, signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function downloadFile(url, destPath, timeoutMs = 60000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers: { "User-Agent": USER_AGENT }, signal: ctrl.signal });
    if (!res.ok) throw new Error(`Download failed HTTP ${res.status}: ${url}`);
    const buf = Buffer.from(await res.arrayBuffer());
    fs.mkdirSync(path.dirname(destPath), { recursive: true });
    fs.writeFileSync(destPath, buf);
    return buf.length;
  } finally {
    clearTimeout(timer);
  }
}

function recordAttribution(cacheDir, entry) {
  const attrPath = path.join(cacheDir, "attribution.json");
  let list = [];
  if (fs.existsSync(attrPath)) {
    try {
      list = JSON.parse(fs.readFileSync(attrPath, "utf-8"));
    } catch {
      list = [];
    }
  }
  const idx = list.findIndex((x) => x.id === entry.id && x.type === entry.type);
  if (idx >= 0) list[idx] = entry;
  else list.push(entry);
  fs.mkdirSync(cacheDir, { recursive: true });
  fs.writeFileSync(attrPath, JSON.stringify(list, null, 2));
}

function pickFormatUrl(resObj, prefer = ["jpg", "png"]) {
  if (!resObj) return null;
  for (const fmt of prefer) {
    if (resObj[fmt]?.url) return { ext: fmt, url: resObj[fmt].url, size: resObj[fmt].size || null };
  }
  const first = Object.keys(resObj)[0];
  return first ? { ext: first, url: resObj[first].url, size: resObj[first].size || null } : null;
}

export async function searchPolyHaven({ type = "textures", category = null, limit = 15 } = {}) {
  const qs = new URLSearchParams({ type });
  if (category) qs.set("categories", category);
  const data = await fetchJson(`${POLYHAVEN_API}/assets?${qs.toString()}`);
  return Object.entries(data)
    .slice(0, limit)
    .map(([id, meta]) => ({
      id,
      name: meta.name,
      categories: meta.categories || [],
      tags: meta.tags || [],
      download_count: meta.download_count || 0,
    }));
}

export async function fetchPolyHavenTexture(assetId, {
  resolution = "1k",
  cacheDir = DEFAULT_POLYHAVEN_CACHE,
  offline = false,
} = {}) {
  const dir = path.join(cacheDir, "textures", assetId, resolution);
  const manifestPath = path.join(dir, "manifest.json");
  if (fs.existsSync(manifestPath)) {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf-8"));
    const allPresent = Object.values(manifest.maps || {}).every((p) => fs.existsSync(p));
    if (allPresent) return { ...manifest, cached: true };
  }
  if (offline) {
    throw new Error(`Offline mode: Poly Haven texture "${assetId}" (${resolution}) is not cached at ${dir}.`);
  }

  const [info, files] = await Promise.all([
    fetchJson(`${POLYHAVEN_API}/info/${encodeURIComponent(assetId)}`),
    fetchJson(`${POLYHAVEN_API}/files/${encodeURIComponent(assetId)}`),
  ]);

  const mapCandidates = {
    map: ["Diffuse", "col_01", "Albedo"],
    roughnessMap: ["Rough", "rough_01", "Roughness"],
    normalMap: ["nor_gl", "Normal"],
    metalnessMap: ["Metal", "metalness", "Metallic"],
    aoMap: ["AO", "ao"],
  };

  const maps = {};
  let totalBytes = 0;
  for (const [slot, keys] of Object.entries(mapCandidates)) {
    for (const k of keys) {
      const slotRes = files[k]?.[resolution] || (resolution === "1k" ? files[k]?.["512"] : null);
      const picked = pickFormatUrl(slotRes, slot === "normalMap" ? ["png", "jpg"] : ["jpg", "png"]);
      if (picked) {
        const dest = path.join(dir, `${assetId}_${k}_${resolution}.${picked.ext}`);
        totalBytes += await downloadFile(picked.url, dest);
        maps[slot] = dest;
        break;
      }
    }
  }
  if (!maps.map && !maps.roughnessMap && !maps.normalMap) {
    throw new Error(`No downloadable ${resolution} texture maps found for Poly Haven asset "${assetId}".`);
  }

  const manifest = {
    id: assetId,
    type: "texture",
    name: info.name || assetId,
    license: "CC0-1.0",
    source: `https://polyhaven.com/a/${assetId}`,
    attribution: `Asset "${info.name || assetId}" from Poly Haven (https://polyhaven.com), CC0 1.0 Public Domain.`,
    authors: info.authors || {},
    resolution,
    totalBytes,
    maps,
    fetchedAt: new Date().toISOString(),
  };
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
  recordAttribution(cacheDir, {
    id: manifest.id,
    type: manifest.type,
    name: manifest.name,
    license: manifest.license,
    source: manifest.source,
    resolution: manifest.resolution,
    attribution: manifest.attribution,
  });
  return { ...manifest, cached: false };
}

export async function fetchPolyHavenHdri(assetId, {
  resolution = "1k",
  cacheDir = DEFAULT_POLYHAVEN_CACHE,
  offline = false,
} = {}) {
  const dir = path.join(cacheDir, "hdris", assetId, resolution);
  const manifestPath = path.join(dir, "manifest.json");
  if (fs.existsSync(manifestPath)) {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf-8"));
    if (manifest.hdriPath && fs.existsSync(manifest.hdriPath)) return { ...manifest, cached: true };
  }
  if (offline) {
    throw new Error(`Offline mode: Poly Haven HDRI "${assetId}" (${resolution}) is not cached at ${dir}.`);
  }

  const [info, files] = await Promise.all([
    fetchJson(`${POLYHAVEN_API}/info/${encodeURIComponent(assetId)}`),
    fetchJson(`${POLYHAVEN_API}/files/${encodeURIComponent(assetId)}`),
  ]);
  const hdriEntry = files.hdri?.[resolution]?.hdr || files.hdri?.["1k"]?.hdr;
  if (!hdriEntry?.url) {
    throw new Error(`No ${resolution} .hdr found for Poly Haven HDRI "${assetId}".`);
  }
  const dest = path.join(dir, `${assetId}_${resolution}.hdr`);
  const totalBytes = await downloadFile(hdriEntry.url, dest);
  const manifest = {
    id: assetId,
    type: "hdri",
    name: info.name || assetId,
    license: "CC0-1.0",
    source: `https://polyhaven.com/a/${assetId}`,
    attribution: `HDRI "${info.name || assetId}" from Poly Haven (https://polyhaven.com), CC0 1.0 Public Domain.`,
    authors: info.authors || {},
    resolution,
    totalBytes,
    hdriPath: dest,
    fetchedAt: new Date().toISOString(),
  };
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
  recordAttribution(cacheDir, {
    id: manifest.id,
    type: manifest.type,
    name: manifest.name,
    license: manifest.license,
    source: manifest.source,
    resolution: manifest.resolution,
    attribution: manifest.attribution,
  });
  return { ...manifest, cached: false };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const get = (f, d = null) => {
    const i = args.indexOf(f);
    return i >= 0 && i + 1 < args.length ? args[i + 1] : d;
  };
  const cmd = args[0];
  if (!cmd || cmd === "--help") {
    console.log("Usage:\n  node core/assets/polyhaven-adapter.mjs search --type textures|hdris [--category metal] [--limit 10]\n  node core/assets/polyhaven-adapter.mjs texture <asset_id> [--res 1k] [--offline]\n  node core/assets/polyhaven-adapter.mjs hdri <asset_id> [--res 1k] [--offline]");
    process.exit(0);
  }
  const run = async () => {
    if (cmd === "search") {
      console.log(JSON.stringify(await searchPolyHaven({ type: get("--type", "textures"), category: get("--category"), limit: Number(get("--limit", "10")) }), null, 2));
    } else if (cmd === "texture") {
      console.log(JSON.stringify(await fetchPolyHavenTexture(args[1], { resolution: get("--res", "1k"), offline: args.includes("--offline") }), null, 2));
    } else if (cmd === "hdri") {
      console.log(JSON.stringify(await fetchPolyHavenHdri(args[1], { resolution: get("--res", "1k"), offline: args.includes("--offline") }), null, 2));
    } else {
      throw new Error(`Unknown command: ${cmd}`);
    }
  };
  run().catch((e) => {
    console.error("[polyhaven]", e.message);
    process.exit(1);
  });
}
