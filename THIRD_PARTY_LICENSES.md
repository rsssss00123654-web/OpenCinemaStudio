# Third-Party Licenses & Attribution

OpenCinemaStudio integrates open-source frameworks, libraries, creative assets, and optional cloud/AI tools. All mandatory copyright notices and license terms remain in effect.

## Upstream Codebases
- **doorlessai/explainer-video** — MIT License, Copyright (c) 2026 Crazy Mei (`@CrazyKaomei` / `github.com/kaomei`). Full license text preserved in [`LICENSE-UPSTREAM-MIT`](LICENSE-UPSTREAM-MIT).
- **OpenCinemaStudio initial repository license** — Apache License 2.0 preserved in [`LICENSE`](LICENSE). *(Owner review recommended before altering combined license declarations.)*

## Core Open-Source Dependencies
- **Three.js (`^0.170.0`)** — MIT License (`https://github.com/mrdoob/three.js`).
- **Playwright / Chromium** — Apache-2.0 / BSD-3-Clause.
- **FFmpeg** — LGPL-2.1+ / GPL-2.0+ (depending on build configuration).
- **Blender (`4.5 LTS`, optional)** — GPL-3.0 (`https://www.blender.org/`).
- **glTF Transform & Meshoptimizer (optional)** — MIT License (`https://github.com/donmccurdy/glTF-Transform`).
- **HyperFrames, Theatre.js, ECharts, MapLibre, OpenTimelineIO (optional)** — Respective upstream licenses (installed on demand; not vendored inside `core/`).

## Assets & Textures
- **Poly Haven CC0 (`dark_rock`, `metal_plate`, `metal_plate_02`, `qwantani_sunrise_puresky`, `blocky_photo_studio`)** — CC0 1.0 Public Domain (`https://polyhaven.com/license`). Downloaded on demand via `core/assets/polyhaven-adapter.mjs`; **not** redistributed bulk in Git.
- **`assets/examples/rocket_nozzle_hero.glb`** — Original procedural generic civilian rocket nozzle created locally in Blender 4.5.18 LTS for OpenCinemaStudio V24.5 (contains no third-party textures or proprietary logos).

## Optional AI Models (Not Redistributed in Repository)
- **FLUX.2-klein-4B** (`black-forest-labs/FLUX.2-klein-4B`) — Subject to Black Forest Labs model license terms on Hugging Face.
- **LTX-Video 2B 0.9.8 distilled** (`Lightricks/LTX-Video`) — Subject to Lightricks model license terms on Hugging Face.
- **T5-XXL Encoder** (`mcmonkey/google_t5-v1_1-xxl_encoderonly` / `google/flan-t5-xxl`) — Apache-2.0.

## Optional Audio / TTS Services
- **ElevenLabs API (`eleven_v4`)** — User-supplied key, ElevenLabs Terms of Service.
- **Google Gemini TTS (`gemini-3.8-flash-tts`)** — User-supplied key, Google API Terms.
- **`edge-tts`** — LGPL-3.0 Python wrapper (optional fallback; Microsoft speech service terms apply).
