# Installation Guide — OpenCinemaStudio (V24.5)

OpenCinemaStudio separates the **lightweight CPU core** from optional **Blender Cycles**, **neural TTS**, and **GPU AI generation** dependencies so you never download tens of gigabytes unnecessarily during setup.

## Tested Baseline Versions

| Component | Tested Version | Required For |
|---|---|---|
| Node.js | `v22.22.1` | Core engine, CLI, Three.js, tests |
| Python | `3.14.4` (Colab runtime `3.13.x`) | Audio mastering, QC, TTS, AI scripts |
| FFmpeg | `8.0.1` | Encoding, `BT.709`, `-14 LUFS` mastering |
| Three.js | `^0.170.0` (pinned) | Deterministic 3D WebGL rendering |
| Blender LTS (optional) | `4.5.18 LTS` | Cycles path tracing & GLB asset export |
| Diffusers / Transformers (optional GPU) | `0.43.0` / `5.24.1` | `FLUX.2-klein-4B` & `LTX-Video 2B 0.9.8` on T4 |
| PyTorch (optional GPU) | `2.14.1+cu130` | Remote CUDA inference |

## 1. Lightweight CPU Setup

```bash
# Node packages (Three.js ^0.170.0, Playwright, glTF Transform, Meshopt, etc.)
npm install

# Install Chromium for headless rendering & readcheck QA
npx playwright install chromium

# Core Python packages (audio DSP, Pillow/NumPy QC, edge-tts fallback)
python3 -m pip install -r requirements-core.txt
```

## 2. Verify Installation

```bash
node --test core/tests/*.test.mjs
node core/render/readcheck.mjs algorithm-manim-canvas --aspect both
```

## 3. Optional Voiceover Configuration

Store keys **outside** the repository (`chmod 600`):
- **ElevenLabs V4:** `~/.config/explainer-video/elevenlabs.key` or `ELEVENLABS_API_KEY`
- **Gemini 3.8 Flash TTS:** `~/.config/explainer-video/gemini.key` or `GEMINI_API_KEY`
- **Zero-key fallback:** `core/audio/tts_align.py` (`edge-tts`) requires no API key.

## 4. Optional Blender 4.5 LTS & Poly Haven CC0 PBR

- Install official **Blender 4.5 LTS** from https://www.blender.org/ and set `BLENDER_BIN=/path/to/blender`.
- Download individual CC0 textures/HDRIs on demand via the built-in adapter:
  ```bash
  node -e 'import("./core/assets/polyhaven-adapter.mjs").then(m => m.fetchPolyHavenTexture("dark_rock", { resolution: "1k" }))'
  ```

## 5. Optional Generative AI Models (Cloud T4 GPU Only)

Do **not** download these models on CPU-only machines. On a Kaggle or Colab Tesla T4 runtime, the pipeline pulls:
- `black-forest-labs/FLUX.2-klein-4B` (BF16 encoder stage → kernel restart → FP16 inference)
- `mcmonkey/google_t5-v1_1-xxl_encoderonly` + `google/flan-t5-xxl` `tokenizer.json` (BF16 encoder stage → delete weights)
- `Lightricks/LTX-Video` `ltxv-2b-0.9.8-distilled.safetensors` (FP16 tiled/sliced VAE)
