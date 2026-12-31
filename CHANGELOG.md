# Changelog

## v24.5.1 (2026-12-31) — Standalone Repository Stabilization
- Added centralized configurable path resolver (`core/config/paths.mjs`) supporting `OCS_CONFIG_DIR`, `OCS_DATA_ROOT`, `OCS_ASSETS_DIR`, `OCS_CACHE_DIR`, `OCS_MODEL_CACHE_DIR`, `OCS_RENDER_CACHE_DIR`, `OCS_PROJECTS_DIR`, `OCS_REPORTS_DIR`, `OCS_TEMP_DIR`, `OCS_GPU_ARTIFACTS_DIR`, and `OCS_ALIGN_PYTHON`.
- Added safe environment validator (`core/scripts/validate-env.mjs`, `npm run doctor` / `npm run doctor:gpu`) without printing credentials.
- Added minimal deterministic synthetic standalone fixtures (`core/tests/fixtures/standalone/`, `128 KB`, zero historical project media) so all standalone unit tests run independently of any private workspace.
- Fixed test artifact write path (`gpu-resource-manager-v18.test.mjs`) to avoid dirtying repo `reports/`.
- Fixed `studio-v15` CLI test to exercise `prepare --out <tmp>` directly instead of checking a stale historical file.
- Added `core/assets/external-asset-manifest.example.json`, updated `INSTALL.md` and `.env.example`, and added lightweight GitHub Actions CI (`.github/workflows/ci.yml`: unit tests, CPU-safe readcheck smoke test, repo integrity, and Gitleaks secret scanning with `permissions: contents: read`).

## v24.5 (2026-12-30) — Initial OpenCinemaStudio Public Baseline
- Recovered isolated **Blender 4.5.18 LTS** with full `CYCLES` + OpenImageDenoise on CPU VM.
- Completed 4-route controlled visual benchmark (`compare_subject1_geo.jpg`, `compare_nozzle_repaired.jpg`).
- Built and exported reusable `367 KB` `rocket_nozzle_hero.glb` (36 geometric cooling channels, brushed Inconel/titanium/copper alloys, seated manifolds; `38×` smaller than v1).
- Achieved **`15.52 FPS`** sustained hardware Vulkan WebGL2 + `h264_nvenc` rendering on Tesla T4 (`2,136` frames in `137.65s`).
- Migrated sanitized V1–V24.5 codebase cleanly into `OpenCinemaStudio` (zero secrets, zero node_modules, zero model weights, zero rendered media).

## V24.4
- Extended `core/runtime/materials-pbr.js` with 11 geological/volcanic PBR presets + deterministic fBM texture maps + `applyLavaCoolingProgress()`.
- Added `volcanicDusk`, `subsurfaceMagma`, and `geologicalDaylight` lighting rigs.
- Extended `core/assets/asset-registry.mjs` to a 13-category quality-aware library.
- Added `core/qc/visual-critic-v24-4.py` (WCAG contrast, empty-screen gradient check, bloom/shadow checks) and `core/render/readcheck-batch-v24-4.mjs` (bounded resumable runner).

## V24.3
- Added `core/production/prompt-intelligence-v24-3.mjs` (multi-engine prompt compiler across 7 genres) and `core/qc/prompt-quality-gate-v24-3.mjs`.
- Demonstrated `14.95 FPS` deterministic Tesla T4 Vulkan WebGL2 + `h264_nvenc` rendering.

## V24.2
- Verified real hardware Vulkan WebGL2 + `h264_nvenc` on Tesla T4 (`12.97 FPS`, `21.79×` vs CPU 1w on `s08` 30f).
- Added `core/qc/temporal-qc-v24-2.py`; set `cpu-safe` default workers to `1`.

## V24.1 & Earlier (V1–V24)
- Built on upstream `doorlessai/explainer-video` (133 deterministic style templates, `readcheck`, Foley mixer, `SKILL.md`).
- Added `visual-director-v24-1.mjs`, `content-cache-v24-1.mjs`, `composition-engine-v24-1.js`, `scientific-validator-v24-1.mjs`, `qc-v2-v24-1.mjs`, ElevenLabs V4 & Gemini TTS adapters, Kaggle/Colab GPU orchestration, Sculta/Poly Haven/ambientCG/CSG/Theatre.js integrations.
