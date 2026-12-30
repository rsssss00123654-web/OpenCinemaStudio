# Explainer Video Studio V5 — Architecture, Backends & Production Reference

## Unified Single-Command CLI (`core/studio-v5.mjs`)
```bash
node core/studio-v5.mjs \
  --topic "How a Jet Engine Generates Thrust" \
  --lang hi --duration 60 --aspect 9:16 --fps 60 \
  --style industrial-documentary --profile gpu-cinematic \
  --voice alice --backend auto --encode-mode webcodecs_mp4 \
  --project-dir projects/my-v5-video
```

## Direct Video Encoding & Color-Range Fix (`core/runtime/webcodecs-encoder.js`, `core/render/direct-encode.mjs`)
- **Root cause fixed (PSNR `27.90 → 41.35 dB`, SSIM `0.9794 → 0.9892`, MAD `11.07 → 1.95`):** Chromium's `VideoEncoder` outputs full-range `yuvj420p` (`pc`, `0..255`) with `iec61966-2-1` transfer. Stamping `video_full_range_flag=0` (`tv`) caused double-stretch crushing blacks and clipping whites.
- `remuxAnnexBToMp4()` now probes raw `.h264` SPS color metadata first:
  - Default (`normalizeToTvRange: false`): preserves true `pc` range & `iec61966-2-1` transfer with zero re-encode (`-c:v copy`).
  - Broadcast TV (`normalizeToTvRange: true`): performs genuine pixel-domain `pc -> tv` BT.709 conversion (`PSNR 40.68 dB`, `SSIM 0.9873`).
- Lossless segment concat (`concatVideoSegments`) stitches independently encoded IDR-starting segments with `-c:v copy` and `48 kHz` stereo AAC (`-shortest`).

## GPU Backends & Production Runners
- **Google Colab (`core/render/colab/colab-runner.mjs`, `colab --auth adc`):**
  - Lib path: `/usr/lib64-nvidia` (auto-detected by `core/render/kaggle/nvidia-icd-bootstrap.py`).
  - Verified live on Tesla T4 (`2 vCPU`, `12.67 GiB RAM`): `canvas_data_url` `21.77 FPS`, **WebCodecs H.264 `49.82 FPS`**, **FFmpeg `h264_nvenc` `36.30 FPS`**. Optimal workers on 2 vCPU: **`1`**.
- **Kaggle (`core/render/kaggle/orchestrator.mjs`):**
  - Lib path: `/usr/local/nvidia/lib64`. Supports both `render_job.tar.gz` and auto-extracted `render_job/`.
  - Requires `--confirm-kaggle-submit`. Dual-GPU claims strictly gated by `verify_dual_gpu_isolation()`.
- **Unified Selector (`core/render/backend-manager.mjs`):** `local-cpu`, `kaggle`, `colab`, `auto`.

## Core V5 Modules
- **Editorial Motion (`core/runtime/editorial-motion.js`):** Original unified-canvas-safe kinetic captions, corner brackets, highlight bars, lower thirds, metric cards, cursor pointers, title sequences & transitions. *(No Bronze Editorial Reel source was present locally; all helpers are original deterministic code.)*
- **Camera Director (`core/runtime/camera-director.js`):** Deterministic `evaluateShotList`, `orbitShot`, `craneShot`, `explodedFactor`, `ruleOfThirdsOffset`, `drawLeaderCallout`.
- **Cinematic Postprocessing (`core/runtime/postprocessing-rig.js`):** `postprocessing@6.39.6` (`colorGrade` presets: `neutral`, `documentary`, `industrial`, `warmCinema`, `cleanTech`, optional subtle `filmGrain`, bloom, vignette, ACES Filmic).
- **VFX (`core/runtime/vfx-system.js`):** `three.quarks@0.16.0` (compatible with `three@0.170.0`) + zero-drift closed-form `InstancedMesh` presets (`combustion`, `fire`, `smoke`, `steam`, `dust`, `sparks`, `airflow`, `heatHaze`) + `createSoftCloudLayer`.
- **Assets & Licensing (`core/assets/`):** Poly Haven CC0, ambientCG CC0, NASA Public Domain (`asset-registry.mjs` SHA-256 + license allowlist), Sculta parametric parts, `three-bvh-csg` cutaways, glTF Transform + Meshoptimizer.
- **Audio & Pronunciation (`core/audio/mix_master.py`, `pronunciation_hi.json`):** Optional ambience bed, sidechain music ducking (`-9 dB`), 75 Hz HPF + gentle presence EQ, two-pass EBU R128 mastering (`-14 LUFS`, `≤ -1.2 dBTP`), final measured stats reported.
- **Storyboard & Automated QC (`core/production/storyboard-engine.mjs`, `core/qc/quality-gate.mjs`):** Topic→storyboard JSON + automated `ffprobe`/`blackdetect`/`freezedetect`/`loudnorm`/A-V sync/caption/license report.

## Optional Generative AI Video Backend — Tesla T4 (`15 GB` VRAM) Audit
No huge weights were downloaded or made mandatory; coded Three.js + PBR + VFX remains primary (`$0` cost, exact deterministic physics & Devanagari captions):

| Model | Typical VRAM (FP16) | Tesla T4 (15 GB) Feasibility | Recommendation |
|---|---:|---|---|
| **Wan 2.1 (1.3B T2V)** | ~8–12 GB | Feasible (480p, slow ~1–3 min/clip) | Best optional candidate via Diffusers offload |
| **Wan 2.1 (14B T2V/I2V)** | ~28–48+ GB | Not feasible in FP16 (heavy CPU offload impractical) | Requires A100/L40S; skip on free T4 |
| **HunyuanVideo (13B)** | ~24–45+ GB | Exceeds 15 GB T4 VRAM without aggressive INT4/offload | Not recommended on free T4 |
| **SkyReels / LongCat** | ~16–40+ GB | Marginal / exceeds T4 VRAM at 720p+ | Skip on free T4; use coded 3D instead |
