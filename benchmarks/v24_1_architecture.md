# Universal Hybrid AI Studio V24.1 — Architecture

## Additive Upgrades (Zero Rewrites, Zero New npm Dependencies)
- **`core/cache/content-cache-v24-1.mjs`** — Versioned SHA-256 content-addressed cache with atomic manifest writes, hit/miss telemetry, category invalidation, and explicit ephemeral-cloud warning.
- **`core/production/visual-director-v24-1.mjs`** — Universal shot-level manifest router (`FAST` / `BALANCED` / `CINEMATIC`), shared `VISUAL_STYLE_SPEC_DEFAULT`, `routeOptimalEngine`, `buildShotManifest`, and dependency-aware `planIncrementalBuild`.
- **`core/production/v24-1-cli.mjs`** — Lightweight CLI wrapping `qc`, `validate-claims`, `plan`, and `cache-stats`.
- **`core/runtime/materials-pbr.js`** *(extended)* — Added `goldContact`, `pcbSubstrate`, `carbonFiber`, `concrete`, `wood`, `fabric`, `skinSurface`, `siliconDieEtched`, `hbmStack`, plus cached `createMaterialRegistry()`.
- **`core/runtime/lighting-rigs.js`** *(extended)* — Added all 10 reusable presets (`product_reveal`, `dark_tech_docu`, `soft_industrial`, `scientific_lab`, `macro_photo`, `outdoor_docu`, `historical`, `character_closeup`, `cinematic_night`, `natural_daylight`).
- **`core/runtime/composition-engine-v24-1.js`** — Pure-JS safe-zone profiles (`youtube_shorts_9x16`, `instagram_reels_9x16`, `youtube_16x9`, `square_1x1`), `evaluateComposition`, `detectCollisions`, `projectThreeBounds`, and debug-only overlay drawer.
- **`core/qc/scientific-validator-v24-1.mjs`** — Structural claim validator + exact matrix multiplication checker (`validateMatrixProduct`).
- **`core/qc/qc-v2-v24-1.mjs`** — Objective container, BT.709, A/V sync, `ebur128`, `blackdetect`, `freezedetect`, and `cropdetect` validator separated from subjective review.
- **`projects/ai-chip-tech-explainer-v24-1/render_v24_1.mjs`** — Parallel multi-worker chunk renderer + built-in `1w` vs `2w` micro-benchmark + true `RGBA` overlay verification.

## Shot-Level Hybrid Routing (`ai-chip-tech-explainer-v24-1`)
1. `SHOT 01` (`0.00–3.93s`): `flux2+ltx` *(cache hit from V24)* + `RGBA` overlay
2. `SHOT 02` (`3.93–7.16s`): `threejs` PBR exploded chip package (`product_reveal`)
3. `SHOT 03` (`7.16–14.12s`): `hyperframes_mg` / HiDPI Canvas qualified CPU vs AI Chip
4. `SHOT 04` (`14.12–20.56s`): `hyperframes_mg` / HiDPI Canvas verified `4×4` matrix product
5. `SHOT 05` (`20.56–28.07s`): `threejs` PBR HBM3E ↔ Compute Die carrier (`dark_tech_docu`)
6. `SHOT 06` (`28.07–32.10s`): `flux2+ltx` *(cache hit from V24)* + `RGBA` overlay
