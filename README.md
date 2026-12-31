# OpenCinemaStudio (V24.6)

**OpenCinemaStudio** is an open-source, **hybrid AI video production framework** combining deterministic 3D/2D code rendering (`Three.js`, `Canvas`, `Blender 4.5 LTS Cycles`), generative visual/motion models (`FLUX.2-klein-4B`, `LTX-Video 2B`), neural voice-first TTS (`ElevenLabs V4`, `Gemini TTS`, `edge-tts`), automated quality control (`QC V2`, `Temporal QC`, `Visual Critic`), and cloud GPU orchestration (`Kaggle` / `Colab` Tesla T4).

> **Important Note:** OpenCinemaStudio is **not** a standalone trained AI video foundation model. It orchestrates existing deterministic renderers, open-source 3D tools, and optional generative models into a reproducible documentary and explainer production pipeline.

---

## Architecture

```mermaid
flowchart LR
  A["Research & Screenplay"] --> B["Voice-First TTS & Word Timestamps"]
  B --> C["Prompt Intelligence V3 & Gate"]
  C --> D1["FLUX.2-klein-4B Keyframes"]
  C --> D2["LTX-Video 2B Motion Clips"]
  C --> D3["Blender 4.5 LTS Cycles / GLB Export"]
  C --> D4["Three.js + Poly Haven HDRI / PBR"]
  D1 --> E["Hybrid RGBA Compositor & FFmpeg BT.709"]
  D2 --> E
  D3 --> D4
  D4 --> E
  E --> F["QC V2 · Temporal QC · Visual Critic"]
  F --> G["Final 1080p MP4 + SRT + Storyboard"]
```

## Origin & Attribution

OpenCinemaStudio builds directly upon [**doorlessai/explainer-video**](https://github.com/doorlessai/explainer-video) (MIT License, preserved in [`LICENSE-UPSTREAM-MIT`](LICENSE-UPSTREAM-MIT)). The repository baseline initialized on GitHub carries the Apache 2.0 [`LICENSE`](LICENSE). Full third-party credits and model/asset licenses live in [`THIRD_PARTY_LICENSES.md`](THIRD_PARTY_LICENSES.md).

---

## Capability Status Matrix (V24.5 Baseline)

| Capability | Status | Notes |
|---|---|---|
| 133 deterministic style templates (`styles/`) | **Tested** | Pure `Three.js` / `Canvas` / `SVG` deterministic `t` functions |
| `Blender 4.5.18 LTS` Cycles + GLB export (`Route D`) | **Tested** | `367 KB` ribbed rocket nozzle GLB matching Cycles closely |
| `Three.js ^0.170.0` PBR + `Poly Haven` HDRI / CC0 maps | **Tested** | Material System V3 + real CC0 `dark_rock` / metal / HDRI |
| `FLUX.2-klein-4B` (BF16 enc → FP16) on Tesla T4 | **Tested** | Isolated encoder/inference stages, `~4.7–6.2s`/image |
| `LTX-Video 2B 0.9.8` distilled (T5 BF16 → FP16) | **Tested** | `~17.3–18.7s` per `512×768×97f` clip on Tesla T4 |
| Hardware Vulkan WebGL2 + `h264_nvenc` rendering | **Tested** | Verified on single Tesla T4 (`12.03–15.52 FPS` @ `1080×1920`) |
| Prompt Intelligence V3 + Prompt Quality Gate | **Tested** | Rejects vague/contradictory/overloaded short shots |
| Visual Critic V3 (`core/qc/visual-critic-v24-4.py`) | **Tested** | Deterministic WCAG contrast, empty-screen, bloom/shadow checks (`UNAVAILABLE_NO_VLM_LOADED`) |
| Automated QC V2 + Temporal QC + `-14 LUFS` mastering | **Tested** | Exact frame count, `BT.709`, A/V delta, SRT bounds |
| Voice-first TTS (`ElevenLabs V4`, `Gemini`, `edge-tts`) | **Tested** | `edge-tts` zero-key fallback verified; keys kept outside repo |
| Simultaneous physical dual-T4 GPU scaling | **Not yet verified** | Single-T4 multi-worker verified; Kaggle dual-T4 queue-limited |
| Legacy 133-style full readcheck sweep | **Partially tested** | `15/133` checkpointed (`7 PASS`, `0 FAIL`, `8 TIMED_OUT` >15–30s on CPU SwiftShader, `118 UNTESTED`) |
| Model-assisted VLM visual critic | **Planned / Optional** | No large VLM bundled; relies on deterministic checks + human review |

---

## Measured Historical Benchmarks (Tesla T4, `1080×1920`, `30 FPS`)

| Release | Documentary Workload | Deterministic Frames | Throughput |
|---|---|---|---|
| V24.2 | AI Chip Explainer (9 shots) | `768f` | `12.97 FPS` (`~21.8×` vs CPU 1w on `s08` 30f) |
| V24.3 | Submarine Internet (11 shots) | `1,595f` | `14.95 FPS` |
| V24.4 | Volcano Geological PBR V3 (12 shots) | `1,659f` | `12.03 FPS` |
| **V24.5** | **Rocket Thrust in Vacuum (Route D GLB + 2K HDRI)** | **`2,136f`** | **`15.52 FPS`** |
| **V24.6** | **GPS Documentary (2K Earth PBR + Blender GPS GLB + Trilateration)** | **`4,186f`** | **`19.94 FPS`** |

*(Workloads differ in shader and asset complexity; figures are historical measurements, not guaranteed speeds.)*

---

## Quick Start (Lightweight CPU Mode)

See [`INSTALL.md`](INSTALL.md) for full instructions.

```bash
git clone https://github.com/rsssss00123654-web/OpenCinemaStudio.git
cd OpenCinemaStudio
npm ci
npx playwright-core install chromium
python3 -m pip install -r requirements-core.txt

# Validate environment without exposing credentials
npm run doctor

# Run all 99 standalone unit tests (zero external workspace, zero GPU, zero paid APIs)
npm run test:standalone

# Dual-aspect readcheck smoke test (16:9 and 9:16)
npm run smoke

# Run V24.1–V24.5 CLI QC on an existing MP4
node core/production/v24-1-cli.mjs qc --file <video.mp4> --duration <sec>
```

---

## GPU Allocation Policy

OpenCinemaStudio enforces a free-tier-first GPU allocation order:
1. Request **Kaggle GPU** first (prefer Dual Tesla T4 where supported).
2. Poll for **5–7 minutes**; cancel queued work and verify `0` remaining matches before fallback.
3. Fall back to **Google Colab Tesla T4** (`colab --auth adc`).
4. Never duplicate active jobs or consume paid GPU credits without explicit authorization.
5. Terminate cloud GPU sessions immediately after verified output retrieval.

---

## Security & Credentials

- **Zero secrets** are stored in this repository. Copy [`.env.example`](.env.example) locally or place key files at `~/.config/explainer-video/*.key` (`chmod 600`).
- Read [`SECURITY.md`](SECURITY.md) before contributing or running cloud GPU jobs.

## License

- Repository initial license file: [`LICENSE`](LICENSE) (Apache 2.0).
- Upstream `doorlessai/explainer-video` license: [`LICENSE-UPSTREAM-MIT`](LICENSE-UPSTREAM-MIT) (MIT).
- Full dependency, model, and asset notices: [`THIRD_PARTY_LICENSES.md`](THIRD_PARTY_LICENSES.md).
