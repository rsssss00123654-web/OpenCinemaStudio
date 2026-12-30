# Explainer Video Studio V7 — Hybrid Cinematic Architecture

V7 extends the deterministic V5/V6 production engine without breaking existing Three.js, CPU, Colab, Kaggle, or TTS workflows.

## Reusable V7 Studio Modules

- **`core/runtime/astrophysics-shaders.js`** — Real-time deterministic Schwarzschild null-geodesic ray-marching GLSL shader (`a = -1.5 h² r / |r|⁵`), Keplerian-sheared turbulent accretion disk, blackbody thermal ramp, relativistic Doppler beaming, real equirectangular starfield lensing, and clearly labeled theoretical interior mode.
- **`core/render/hybrid-blender.mjs`** — Optional hybrid per-shot renderer manifest validator and local Blender probe (`threejs`, `glsl_raymarch`, `blender_cycles`, `blender_eevee`, `archival_image`, `editorial_motion`, `ffmpeg_composite`).
- **`core/runtime/editorial-motion.js` (V7 additions)** — Mobile-first 52 px kinetic Hindi captions (`drawV7KineticCaptions`), frameless high-legibility editorial callout cards (`drawFramelessCard`), licensed archival photo plates with Ken Burns motion (`drawArchivalPhotoPlate`), synchronized dual clocks (`drawDualClockComparison`), mass-dependent tidal-force comparisons (`drawTidalForceDiagram`), and to-scale shadow/photon-sphere/horizon diagrams (`drawAnatomyDiagram`).
- **`core/runtime/postprocessing-rig.js`** — Added `cosmicCinema` color-grade preset.

## Blender 5.0.1 Hybrid Status

- Local Google Cloud VM has **Blender 5.0.1** installed (`/usr/bin/blender`).
- Use Blender offline for optional complex hero stills/sequences when CPU or remote GPU budget warrants it; keep real-time GLSL ray-marching + Three.js + WebCodecs as the fast deterministic backbone for full 60 FPS timelines.

## Asset & Scientific Standards

- Prefer public-domain NASA/GSFC SVS maps (e.g., Gaia DR2 Deep Star Map 2020, SVS #4851) and CC BY 4.0 radio observations (e.g., EHT Collaboration M87* `eso1907a`, Sgr A* `eso2208`).
- Always record source URL, creator, license, attribution, SHA-256, and modifications in `asset_license_manifest.json` via `core/assets/asset-registry.mjs`.
- Clearly label theoretical interiors, illustrative plasma colors, and non-vacuum cinematic sound design. Never present wormholes or speculative interiors as established fact.

## Mandatory V7 Quality Gates

1. Local visual inspection of representative frames across **all scenes** before launching GPU render.
2. Hardware WebGL2 verification on GPU (reject SwiftShader/llvmpipe).
3. True CFR `60/1` normalization (`r_frame_rate == avg_frame_rate == 60/1`) with accurate `bt709`/`tv` metadata.
4. `core/qc/quality-gate.mjs` pass (`-14 LUFS`, `≤ -1.0 dBTP`, A/V sync, no long black/frozen segments, valid captions & licenses).
5. Visual inspection of decoded final MP4 frames + contact sheet.
6. Explicit GPU session shutdown and `Active assignments: 0` confirmation.
