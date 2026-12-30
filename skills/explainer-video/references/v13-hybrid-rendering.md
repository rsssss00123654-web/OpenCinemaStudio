# Studio V13 — Hybrid Multi-Genre Rendering Router & Live Adapters

## Router (`core/render/hybrid-router-v13.mjs`)
`selectBackendV13({ shot, genre, available })` chooses the shot renderer with explicit non-silent fallback reporting (`silentFallback: false`).

## Live Adapter Probe (`core/render/adapters/multi-genre-adapters.mjs`)
Compatible CPU tools are installed inside isolated environments (`.venv-adapters` Python `3.12.16`, `.venv-align` Python `3.12.16`, and `core/render/adapters/node_tools/`):
| Adapter | License | Status | Real Adapter / Location |
|---|---|---|---|
| `hyperframes` `0.10.81` | Apache-2.0 | `INSTALLED_AND_VERIFIED` | `core/render/adapters/hyperframes-adapter.mjs` |
| `echarts` `6.1.0` | Apache-2.0 | `INSTALLED_AND_VERIFIED` | `core/render/adapters/echarts-adapter.mjs` (SSR SVG) |
| `opentimelineio` `0.18.1` | Apache-2.0 | `INSTALLED_AND_VERIFIED` | `core/render/adapters/otio_adapter.py` (interchange, NOT renderer) |
| `pyscenedetect` `0.7.4` | BSD-3-Clause | `INSTALLED_AND_VERIFIED` | `core/render/adapters/scenedetect_adapter.py` |
| `maplibre` `6.23.1` | BSD-3-Clause | `INSTALLED_LIBRARY` | `core/render/adapters/node_tools/` |
| `motion_canvas` `3.17.2` | MIT | `INSTALLED_LIBRARY` | `core/render/adapters/node_tools/` |
| `whisperx` `3.8.6` | MIT | `INSTALLED_NOT_MODEL_TESTED` | `core/audio/whisperx-aligner.py` (`.venv-align`, CPU PyTorch `2.8.0+cpu`; HF weights pending) |
| `manim` `0.22.1` | MIT | `BLOCKED_SYSTEM_DEPS` | Needs `libpango1.0-dev` + `libcairo2-dev` for `manimpango<1.0` |
| `freemocap` | AGPL-3.0 | `OPTIONAL_AGPL_NOT_INSTALLED` | Copyleft review required |
| `musetalk` / `liveportrait` / `comfyui` | MIT / GPL-3.0 | `OPTIONAL_GPU_REQUIRED` | Requires `≥8–10 GB` NVIDIA VRAM |
