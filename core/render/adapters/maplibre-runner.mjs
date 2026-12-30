#!/usr/bin/env node
/**
 * explainer-video · core/render/adapters/maplibre-runner.mjs
 * Real headless MapLibre GL JS (6.23.1, BSD-3-Clause) static map renderer.
 * Uses self-contained offline GeoJSON (NO public tile scraping, NO bulk downloads!).
 * Renders a deterministic 2D/3D pitched PNG still via existing Playwright Chromium.
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

import http from "node:http";
import { launchHeadlessBrowser } from "../browser.mjs";

const DIST_DIR = path.resolve("core/render/adapters/node_tools/node_modules/maplibre-gl/dist");

function buildOfflineMapHtml({
  width = 1280,
  height = 720,
  center = [78.96, 22.59],
  zoom = 4.2,
  pitch = 35,
  bearing = -10,
  title = "भारत — ऐतिहासिक मार्ग",
  routeCoords = [
    [77.21, 28.61], // Delhi
    [78.01, 27.18], // Agra
    [75.79, 26.91], // Jaipur
    [72.88, 19.08], // Mumbai
  ],
} = {}) {
  const indiaPoly = [[68.2,23.6],[70.0,21.0],[72.8,19.0],[74.0,15.5],[76.2,9.8],[77.6,8.1],[80.3,13.1],[83.3,17.7],[86.9,21.5],[89.0,22.0],[91.7,26.1],[96.0,28.0],[92.5,27.5],[88.2,27.3],[84.0,27.8],[80.0,29.5],[77.5,32.5],[74.8,34.1],[73.0,30.0],[70.5,27.0],[68.2,23.6]];
  const geoRoute = { type: "Feature", properties: { name: "route" }, geometry: { type: "LineString", coordinates: routeCoords } };
  const geoLand = { type: "Feature", properties: { name: "India (simplified illustrative polygon)" }, geometry: { type: "Polygon", coordinates: [indiaPoly] } };
  const geoStops = {
    type: "FeatureCollection",
    features: [
      { type: "Feature", properties: { label: "दिल्ली" }, geometry: { type: "Point", coordinates: [77.21, 28.61] } },
      { type: "Feature", properties: { label: "आगरा" }, geometry: { type: "Point", coordinates: [78.01, 27.18] } },
      { type: "Feature", properties: { label: "जयपुर" }, geometry: { type: "Point", coordinates: [75.79, 26.91] } },
      { type: "Feature", properties: { label: "मुंबई" }, geometry: { type: "Point", coordinates: [72.88, 19.08] } },
    ],
  };

  return `<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="/maplibre-gl.css">
<style>
html,body,#map{margin:0;padding:0;width:${width}px;height:${height}px;background:#0b1220;overflow:hidden;}
.hud{position:fixed;top:24px;left:28px;color:#f8fafc;font:700 32px/1.2 'Noto Sans Devanagari','DejaVu Sans',sans-serif;text-shadow:0 2px 12px rgba(0,0,0,.7);pointer-events:none;z-index:2;}
.sub{font:500 14px/1.4 sans-serif;color:#94a3b8;margin-top:4px;}
.attr{position:fixed;bottom:10px;right:14px;color:#94a3b8;font:11px sans-serif;z-index:2;}
</style></head><body>
<div id="map"></div>
<div class="hud">${title}<div class="sub">Offline MapLibre GL JS 6.23.1 · Simplified illustrative vector geometry</div></div>
<div class="attr">MapLibre GL JS (BSD-3-Clause) · Local offline GeoJSON</div>
<script type="module">
import * as maplibregl from '/maplibre-gl.mjs';
const map = new maplibregl.Map({
  container: 'map',
  preserveDrawingBuffer: true,
  attributionControl: false,
  interactive: false,
  fadeDuration: 0,
  center: ${JSON.stringify(center)},
  zoom: ${zoom},
  pitch: ${pitch},
  bearing: ${bearing},
  style: {
    version: 8,
    sources: {
      land: { type: 'geojson', data: ${JSON.stringify(geoLand)} },
      route: { type: 'geojson', data: ${JSON.stringify(geoRoute)} },
      stops: { type: 'geojson', data: ${JSON.stringify(geoStops)} }
    },
    layers: [
      { id: 'bg', type: 'background', paint: { 'background-color': '#0b192c' } },
      { id: 'land-fill', type: 'fill', source: 'land', paint: { 'fill-color': '#1e293b', 'fill-outline-color': '#475569' } },
      { id: 'land-edge', type: 'line', source: 'land', paint: { 'line-color': '#64748b', 'line-width': 2.5 } },
      { id: 'route-line', type: 'line', source: 'route', paint: { 'line-color': '#f59e0b', 'line-width': 5, 'line-dasharray': [2, 1.5] } },
      { id: 'stops-dot', type: 'circle', source: 'stops', paint: { 'circle-radius': 8, 'circle-color': '#f97316', 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 2.5 } }
    ]
  }
});
window.__MAP_READY__ = false;
map.on('idle', () => { window.__MAP_READY__ = true; });
map.on('error', (e) => { console.error('MAP_ERR', e?.error?.message || e); });
</script></body></html>`;
}

export { buildOfflineMapHtml };

export async function renderMapStill({ outPath = "projects/studio-v14-stills/maplibre_india_route.png", width = 1280, height = 720, ...opts } = {}) {
  const html = buildOfflineMapHtml({ width, height, ...opts });
  const srv = http.createServer((req, res) => {
    const urlPath = (req.url || "/").split("?")[0];
    if (urlPath === "/") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(html);
      return;
    }
    const fp = path.join(DIST_DIR, path.basename(urlPath));
    if (fs.existsSync(fp)) {
      const ext = path.extname(fp);
      res.writeHead(200, { "Content-Type": ext === ".css" ? "text/css" : "text/javascript" });
      fs.createReadStream(fp).pipe(res);
      return;
    }
    res.writeHead(404);
    res.end();
  });
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  const port = srv.address().port;
  const browser = await launchHeadlessBrowser();
  try {
    const page = await browser.newPage({ viewport: { width, height } });
    await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
    await page.waitForFunction("window.__MAP_READY__ === true", { timeout: 25000 });
    await page.waitForTimeout(400);
    fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });
    await page.screenshot({ path: outPath });
    return { ok: true, outPath, bytes: fs.statSync(outPath).size, width, height, engine: "maplibre-gl 6.23.1", offlineGeoJson: true };
  } finally {
    await browser.close();
    srv.close();
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const outIdx = process.argv.indexOf("--out");
  const outPath = outIdx >= 0 ? process.argv[outIdx + 1] : "projects/studio-v14-stills/maplibre_india_route.png";
  renderMapStill({ outPath }).then((r) => console.log(JSON.stringify(r, null, 2))).catch((e) => { console.error(e); process.exit(1); });
}
