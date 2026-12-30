#!/usr/bin/env node
/**
 * explainer-video · core/assets/ambientcg-adapter.mjs
 * Lightweight CC0 AmbientCG PBR texture downloader + local offline cache.
 * Complements existing Poly Haven integration without replacing it.
 * License: CC0 1.0 (https://docs.ambientcg.com/license/)
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const CACHE_ROOT = path.resolve("assets/cache/ambientcg");
const USER_AGENT = "explainer-video/4.0 (+https://github.com/doorlessai/explainer-video)";

export const AMBIENTCG_RESOLUTION_BY_PROFILE = Object.freeze({
  "cpu-safe": "1K",
  "gpu-fast": "1K",
  "gpu-cinematic": "2K",
  "gpu-ultra": "4K",
});

export function getCachedAmbientCG(assetId, resolution = "1K", cacheRoot = CACHE_ROOT) {
  const dir = path.join(cacheRoot, assetId, resolution);
  const manifestPath = path.join(dir, "manifest.json");
  if (!fs.existsSync(manifestPath)) return null;
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  return { ...manifest, cached: true, dir };
}

export async function fetchAmbientCGTexture(assetId, { resolution = "1K", offline = false, cacheRoot = CACHE_ROOT } = {}) {
  const hit = getCachedAmbientCG(assetId, resolution, cacheRoot);
  if (hit) return hit;
  if (offline) {
    throw new Error(`AmbientCG asset "${assetId}" (${resolution}) not found in offline cache: ${cacheRoot}`);
  }
  const url = `https://ambientcg.com/api/v2/full_json?id=${encodeURIComponent(assetId)}&include=downloadData`;
  const resp = await fetch(url, { headers: { "User-Agent": USER_AGENT } });
  if (!resp.ok) throw new Error(`AmbientCG API HTTP ${resp.status} for "${assetId}"`);
  const json = await resp.json();
  const asset = json.foundAssets?.[0];
  if (!asset) throw new Error(`AmbientCG asset not found: "${assetId}"`);

  const dl = asset.downloadFolders?.default?.downloadFiletypeCategories?.zip?.downloads || [];
  const pick = dl.find((d) => String(d.attribute || "").toUpperCase().startsWith(`${resolution.toUpperCase()}-JPG`))
    || dl.find((d) => String(d.attribute || "").toUpperCase().startsWith(`${resolution.toUpperCase()}-PNG`));
  if (!pick) throw new Error(`No ${resolution} zip download found for AmbientCG "${assetId}"`);

  const dir = path.join(cacheRoot, assetId, resolution);
  fs.mkdirSync(dir, { recursive: true });
  const zipPath = path.join(dir, `${assetId}_${resolution}.zip`);
  const fileResp = await fetch(pick.downloadLink, { headers: { "User-Agent": USER_AGENT } });
  if (!fileResp.ok) throw new Error(`AmbientCG download HTTP ${fileResp.status}`);
  fs.writeFileSync(zipPath, Buffer.from(await fileResp.arrayBuffer()));

  const manifest = {
    id: assetId,
    resolution,
    license: "CC0 1.0 Universal (AmbientCG)",
    sourceUrl: `https://ambientcg.com/view?id=${assetId}`,
    zipPath,
    sizeBytes: fs.statSync(zipPath).size,
    downloadedAt: new Date().toISOString(),
  };
  fs.writeFileSync(path.join(dir, "manifest.json"), JSON.stringify(manifest, null, 2));
  return { ...manifest, cached: false, dir };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const id = args[0];
  if (!id || id === "--help") {
    console.log("Usage: node core/assets/ambientcg-adapter.mjs <assetId> [--res 1K|2K|4K] [--offline]");
    process.exit(0);
  }
  const ri = args.indexOf("--res");
  const res = ri >= 0 && args[ri + 1] ? args[ri + 1] : "1K";
  fetchAmbientCGTexture(id, { resolution: res, offline: args.includes("--offline") })
    .then((r) => console.log(JSON.stringify(r, null, 2)))
    .catch((e) => { console.error(e.message); process.exit(1); });
}
