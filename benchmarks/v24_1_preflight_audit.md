# Universal Hybrid AI Studio V24.1 — Preflight Audit

**Date:** `2026-12-30`
**Root:** `$HOME/explainer-video`
**Backup:** `.backups/pre-v24-1-20261230T042604Z/source_backup.tar.gz` (`63 MiB`)

## Verified Environment Inventory
- **Host:** Google Cloud `e2-standard-4`, Ubuntu Linux `7.0.0-1021-gcp`, `4` vCPU, `15 GiB` RAM (`12 GiB` available), `72G` free / `96G` root disk
- **Runtime:** Node.js `v22.22.1`, Python `3.14.4`, FFmpeg `8.0.1`, Blender `5.0.1`
- **Core dependency:** `three: ^0.170.0` (preserved unchanged, `12` direct deps)
- **Adapters present:** `echarts-adapter.mjs`, `hyperframes-adapter.mjs`, `maplibre-runner.mjs`, `motion-canvas-runner.mjs`, `otio_adapter.py`, `scenedetect_adapter.py`, `colab/{colab-client,colab-runner}.mjs`, `kaggle/{kaggle-client,adaptive-pool,capture-pipeline,dual-gpu-runner,nvidia-icd-bootstrap,orchestrator,package-job,merge-frames}`
- **Local asset inventory:** `295M` (`assets/cache/sculta/wafer-assembly-9bb10442cc76.glb`, `assets/cache/polyhaven/attribution.json`, characters, props, astronomy plates)
- **Local HF cache:** `104K` (no persistent FLUX.2 / LTX weights on local VM; reused verified V24 generated clips from `projects/ai-chip-tech-explainer-v24/gen/out/` via `ContentCacheV241`)

## V24 Baseline Verified (`projects/ai-chip-tech-explainer-v24/out/ai-chip-hindi-9x16-1080p.mp4`)
- **Resolution / FPS / Frames:** `1080×1920`, `30/1 FPS`, `963` exact frames, `32.100s`
- **Audio:** `AAC 48kHz stereo`, `eleven_v4` **George** (`397` chars), `-14.0 LUFS` / `-1.1 dBFS`
- **Size / SHA-256:** `12,458,537 bytes` / `c1b1bd5e60575ba2c646b9f47cf811cdcef5d7fea8a7db103b190b72cf7bb973`
- **Recorded V24 Timings:** Local CPU render `444.3s` (`middle_s2_s5`: `387.4s`), RGBA overlay rebuild + composite `141.0s`, GPU generative inference `47.05s` (`6.32+4.75+18.68+17.30s`), Colab session `25m 31s`

## Safety & Baseline Integrity
- **Protected checksums:** **`192 / 192 OK`, `0 FAILED`**
- **SKILL.md:** `23,719 bytes` (`< 24,000` limit), `4` partner URL matches (`renoise` / `openspeaker`)
- **Secrets scan:** No `.env` / `.key` files inside `core/` or `projects/ai-chip-tech-explainer-v24/`; only expected test fixtures & binary strings matched pattern scan
- **Identified V24 Gaps Addressed in V24.1:**
  1. Misleading sequential CPU depiction in `SHOT 03` + unverified `"3,931+"` counter → corrected to multi-core parallel CPU + conceptual disclaimer.
  2. Real-time `PCFSoftShadowMap` overhead on CPU SwiftShader → switched to baked `createContactShadow` + parallel multi-worker chunk rendering.
  3. Floating 3D slab in `SHOT 05` & edge-tight framing in `SHOT 02`/`05` → full PCB carrier board, copper trim, SMD banks, vertical guide lines, 3D bbox safe-zone validation (`composition-engine-v24-1.js`).
  4. No unified content-addressed cache or incremental build planner → added `ContentCacheV241`, `visual-director-v24-1.mjs`, `v24-1-cli.mjs`, `qc-v2-v24-1.mjs`.
