# Installation Guide — OpenCinemaStudio (V24.5.1)

OpenCinemaStudio separates the **lightweight CPU core** from optional **Blender Cycles**, **neural TTS**, and **GPU AI generation** dependencies so you never download tens of gigabytes unnecessarily during setup.

## Tested Baseline Versions

| Component | Tested Version | Required For |
|---|---|---|
| Node.js | `v22.22.1` | Core engine, CLI, Three.js, tests |
| Python | `3.14.4` (Colab runtime `3.13.x`) | Audio mastering, QC, TTS, AI scripts |
| FFmpeg / ffprobe | `8.0.1` | Encoding, `BT.709`, `-14 LUFS` mastering |
| Three.js | `^0.170.0` (pinned) | Deterministic 3D WebGL rendering |
| Blender LTS (optional) | `4.5.18 LTS` | Cycles path tracing & GLB asset export |
| Diffusers / Transformers (optional GPU) | `0.43.0` / `5.24.1` | `FLUX.2-klein-4B` & `LTX-Video 2B 0.9.8` on T4 |
| PyTorch (optional GPU) | `2.14.1+cu130` | Remote CUDA inference |

## 1. Lightweight Core Setup (CPU-Only, Zero Paid APIs)

```bash
git clone https://github.com/rsssss00123654-web/OpenCinemaStudio.git
cd OpenCinemaStudio

# Install pinned Node dependencies
npm ci

# Install Chromium for headless rendering & dual-aspect readcheck QA
npx playwright-core install chromium

# Install lightweight Python DSP/QC requirements (optional for JS-only renders)
python3 -m pip install -r requirements-core.txt
```

## 2. Verify Installation

```bash
# Check required & optional tools without exposing credentials
npm run doctor

# Run standalone unit tests (zero external repo or GPU required)
npm run test:standalone

# Run CPU-safe dual-aspect smoke check (16:9 and 9:16)
npm run smoke

# Optional GPU hardware probe (for CUDA machines / remote T4 runtimes)
npm run doctor:gpu
```

## 3. External Credentials & Cache Reuse (Optional)

The public source repository never requires private data or an existing production workspace. Configure optional external locations via environment variables (see `.env.example`):

- **Credentials** (`chmod 600`, stored **outside** Git):
  - `ELEVENLABS_API_KEY` or `${OCS_CONFIG_DIR}/elevenlabs.key` (default `~/.config/explainer-video/elevenlabs.key`)
  - `GEMINI_API_KEY` or `${OCS_CONFIG_DIR}/gemini.key`
  - `KAGGLE_USERNAME` / `KAGGLE_API_TOKEN` for Kaggle T4 GPU jobs
  - Colab CLI uses `colab --auth adc` (never paste OAuth tokens into `.env`)
- **Reusable Caches & External Data** (avoid duplicating large weights/assets across checkouts):
  - `OCS_CONFIG_DIR`: Credential/config folder (default `~/.config/explainer-video`)
  - `OCS_DATA_ROOT`: Mutable data root (default repo root)
  - `OCS_ASSETS_DIR` / `OCS_CACHE_DIR`: Shared asset and download caches
  - `OCS_MODEL_CACHE_DIR`: Shared AI model weights (default `~/.cache/opencinemastudio/models`)
  - `OCS_RENDER_CACHE_DIR`: Content-addressed shot/frame cache
  - `OCS_PROJECTS_DIR` / `OCS_REPORTS_DIR` / `OCS_TEMP_DIR` / `OCS_GPU_ARTIFACTS_DIR`
  - `OCS_ALIGN_PYTHON`: Optional WhisperX virtual environment Python path

## 4. External Asset Manifests

Download only assets required for the current production and verify licenses, attribution, and SHA-256 hashes. See `core/assets/external-asset-manifest.example.json` for the schema.

## 5. Optional Blender 4.5 LTS & Poly Haven CC0 PBR

- Install official **Blender 4.5 LTS** from https://www.blender.org/ and set `BLENDER_LTS_BIN=/path/to/blender`.
- Fetch individual CC0 PBR maps/HDRIs on demand:
  ```bash
  node -e 'import("./core/assets/polyhaven-adapter.mjs").then(m => m.fetchPolyHavenTexture("dark_rock", { resolution: "1k" }))'
  ```

## 6. Optional Generative AI Models (Cloud T4 GPU Only)

Do **not** download these models on CPU-only machines. On a Kaggle or Colab Tesla T4 runtime, the pipeline pulls:
- `black-forest-labs/FLUX.2-klein-4B` (BF16 encoder stage → kernel restart → FP16 inference)
- `mcmonkey/google_t5-v1_1-xxl_encoderonly` + `google/flan-t5-xxl` `tokenizer.json` (BF16 encoder stage → delete weights)
- `Lightricks/LTX-Video` `ltxv-2b-0.9.8-distilled.safetensors` (FP16 tiled/sliced VAE)
