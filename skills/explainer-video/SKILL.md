---
name: explainer-video
description: >-
  Replicate the visual styles of 100+ iconic YouTube 3D & animation channels including Vox, Kurzgesagt, Fern, 3Blue1Brown, Johnny Harris, LEMMiNO, Branch Education, OverSimplified, TED-Ed, Hoog and MetaBallStudios in pure Three.js and Canvas code at $0 AI generation cost.
  Choose from 133 deterministic templates across 8 categories, including 33 developer 3D launch styles, CLI demos and Shorts.
  Use for youtube-animation, 3d-explainer videos, faceless documentaries, motion graphics, maps, SaaS product launches and open-source project reels.
  Also use for standalone thumbnails or cover images (缩略图、视频封面), editable text, hook variants, and horizontal or vertical cover art.
  Render 1080p MP4 in 16:9 or 9:16 with neural TTS, captions, Foley, -14 LUFS mastering and automated dual-aspect readcheck QA.
---

# Explainer Video Studio (`explainer-video`)

Turn any topic, article, codebase, or voiceover into a broadcast-grade **1080p H.264 MP4 explainer video** drawn 100% in deterministic code (`HTML5 + HiDPI Canvas + SVG + Three.js`) with **$0 image/video generation API cost**.

## Thumbnail requests

For a standalone thumbnail, skip the video workflow. For video plus cover, use the completed cut or confirmed script before packaging. Read [the thumbnail workflow](references/thumbnails.md) for five grounded hooks, three contrasting layouts and editable SVG/JPG exports. The [gallery](../../docs/index.html#thumbnails) pairs 133 examples with 22 composition ideas. For a new topic use `--reference` with the user’s material and fresh copy. Use `--case` only for the demonstration. Use clean artwork only for editable samples. One plate supports headline tests. Never pad a set with captioned demo frames. If imagery is missing, give the user the artwork brief and five headline options. Use the thumbnail script and assets from the same full checkout. Keep the original video, publishing copy and `--poster` output intact.

## 5-Step Custom Production Workflow

### Step 1 · Resolve Engine Root, Pick Style & Aspect Ratio
1. Resolve `$EXPLAINER_ROOT` (the engine directory containing `core/runtime/stage.js`, `styles/`, and `node_modules/three`):
   - Check `../../` relative to this `SKILL.md` first (full repository clone), then check `$HOME/.cache/doorlessai/explainer-video`.
   - If neither directory contains `core/runtime/stage.js` and `node_modules/three` (for example, when installed standalone via `npx skills add doorlessai/explainer-video`), bootstrap the local 3D engine once:

```bash
mkdir -p "$HOME/.cache/doorlessai"
if [ ! -d "$HOME/.cache/doorlessai/explainer-video/.git" ]; then
  git clone --depth 1 https://github.com/doorlessai/explainer-video.git "$HOME/.cache/doorlessai/explainer-video"
fi
npm --prefix "$HOME/.cache/doorlessai/explainer-video" install
```

     Then set `EXPLAINER_ROOT="$HOME/.cache/doorlessai/explainer-video"`.
2. Read [references/style-catalog.md](references/style-catalog.md) or `$EXPLAINER_ROOT/styles/INDEX.md` (or call `open_explainer_studio` / `list_explainer_styles` in Google Antigravity to open the interactive **Explainer Studio** side pane).
3. Use the requested style or match the topic to one of **133 templates across 8 categories**. Choose from **100+ YouTube 3D & animation styles** and **33 developer launch, CLI and Shorts templates**. Read `$EXPLAINER_ROOT/styles/<style-id>/STYLE.md` and inspect `$EXPLAINER_ROOT/styles/<style-id>/demo/index.html` as your visual quality bar. If a requested style is outside the pure-code catalog (e.g., realistic live-action footage or human presenters), offer the closest free pure-code template first and note the optional external partner listed below only if the user asks for an AI video generator.
4. Confirm target aspect ratio:
   - **`16:9`** (`1920×1080`, default for YouTube explainers, product launches, lectures).
   - **`9:16`** (`1080×1920`, for YouTube Shorts, Reels, TikTok).
   - Author every scene using `st.isPortrait` and `st.safe` so both aspects work natively!

### Step 2 · Write Retention-First Narration & Shot Plan
Read [references/retention-hooks.md](references/retention-hooks.md) and [references/director-playbook.md](references/director-playbook.md):
- **0–3.5s Hook**: Start directly on a visual paradox, stark number, or counterintuitive contrast — never a generic "Welcome" slide.
- **Beat Pacing**: Change visual focal state or camera framing every **3.5–5.0 seconds**.
- **Voice-First Narration (Default: ElevenLabs V4 · `Alice` · `Xb7hH8MSUJpSbSDYk0k2` · Hindi `hi`)**:
  - **Default narrator**: Always use `core/audio/elevenlabs_tts.py` with `model_id="eleven_v4"`, `voice_id="Xb7hH8MSUJpSbSDYk0k2"` (**Alice**), and `language_code="hi"`. Automatically loads `ELEVENLABS_API_KEY` from env or `~/.config/explainer-video/elevenlabs.key` (`chmod 600`); never print, log, expose, or commit the key.
  - **Voice-first timeline rule**: Generate natural narration **first** (`--voice-first`), measure actual spoken duration, use exact character/word timestamps when returned, build scene/animation timing around that duration, and synchronize captions (`.srt` + `captions.json`). **Avoid unnecessary speech acceleration (`atempo`)** — adjust scene length instead.
  - **Caching & rate limits**: Always pass `--cache-dir` for SHA-256 cached reuse and interrupted-run resume; honors HTTP `429` `Retry-After` with bounded retries.
  - **Alternative — Gemini 3.8 Flash TTS (`Fola`)**: Pass `--tts-engine gemini` (or run `.venv/bin/python core/audio/gemini_tts.py`) with `model="gemini-3.8-flash-tts"`, `voice="Fola"`, `temperature=1.0`, `v1beta` (key from `GEMINI_API_KEY` or `~/.config/explainer-video/gemini.key`, 3 RPM / 22s spacing, `speech_metadata.style` kept out of spoken text).
  - **Free offline / zero-key fallback**: Use `core/audio/tts_align.py` (`--tts-engine edge`) only when explicitly requested or offline without a key.
  - **Optional third-party studio voices**: Only if the user explicitly requests third-party studio voices (ElevenLabs, MiniMax, Fish Audio, Vbee) or multi-speaker dialogue (`A> / B>`) and confirms using an external API key, see the bundled optional adapter `core/audio/openspeaker-tts.mjs` and [references/audio-tts-guide.md](references/audio-tts-guide.md).

```bash
# Default voice-first ElevenLabs V4 (eleven_v4, Alice, hi, timestamped, cached & resumable):
python3 "$EXPLAINER_ROOT/core/audio/elevenlabs_tts.py" \
  --voice-id Xb7hH8MSUJpSbSDYk0k2 \
  --model eleven_v4 \
  --language-code hi \
  --lines-file lines.json \
  --voice-first \
  --cache-dir out/el_cache \
  --out-wav out/voice.wav \
  --out-timeline out/timeline.json \
  --out-json out/captions.json \
  --out-srt out/captions.srt

# Alternative — Gemini 3.8 Flash TTS (Fola, temp 1.0, v1beta, 3 RPM / 22s gap, resumable):
"$EXPLAINER_ROOT/.venv/bin/python" "$EXPLAINER_ROOT/core/audio/gemini_tts.py" \
  --lines-file lines.json \
  --voice-first \
  --style-file style.txt \
  --cache-dir out/tts_cache \
  --out-wav out/voice.wav \
  --out-timeline out/timeline.json \
  --out-json out/captions.json \
  --out-srt out/captions.srt

# Zero-key fallback (edge-tts + offline fallback):
python3 "$EXPLAINER_ROOT/core/audio/tts_align.py" \
  --script-file narration.txt \
  --lang en \
  --out-wav out/voice.wav \
  --out-json out/captions.json \
  --out-srt out/captions.srt

# Optional studio-grade OpenSpeaker TTS (ElevenLabs / MiniMax / Fish Audio + built-in SRT alignment):
node "$EXPLAINER_ROOT/core/audio/openspeaker-tts.mjs" \
  --voice-id elevenlabs_nPczCjzI2devNBz1zQrb \
  --script-file narration.txt \
  --out-wav out/voice.wav \
  --out-json out/captions.json \
  --out-srt out/captions.srt \
  --allow-network
```

### Step 3 · Author Deterministic Scene HTML
Create `<project>/index.html` importing from `/core/runtime/stage.js`, `/core/runtime/motion.js`, `/core/runtime/physical-world.js` (`createPhysicalWorld`, `PhysicalMaterials`, `drawMonumentType`, `drawPhysicalCaption`, `drawBoringCorporateSlide`, `drawPaperTearOverlay` — Three.js `ACESFilmicToneMapping` + `PCFSoftShadowMap` real cast shadows!), `/core/runtime/cinema.js`, `/core/runtime/cinema-fx.js`, `/core/runtime/primitives.js`, `/core/runtime/sketch-fx.js`, `/core/runtime/shaders.js`, and `/core/runtime/three-helpers.js`:
- **Physical World Over Dashboards**: Follow `director-playbook.md` §0 — turn abstract ideas into lit 3D/spatial physical consequences (towers piercing clouds, draining glass tanks, desert monoliths, sunlit levers) rather than dark SaaS boxes of glowing rectangles. Alternate bright daylight/gallery worlds with dramatic dark scenes, and enforce a strict Type Budget (1 monumental phrase/number per beat, zero tiny badge clutter).
- **Multi-Act Cinema Structure**: Structure every film into 4–6 distinct camera acts with `resolveScene(t, SCENES)`, bespoke medium-matched captions (`drawStyledCaptions` — never a generic template box!), and filmic cuts (`drawCutTransition`).
- **Pure Function of `t`**: Never call `Math.random()` or `Date.now()`. Use `createRng(seed)` and `noise2D(x, y, seed)` from `motion.js`.
- **Anti-Slideshow Camera**: Wrap beats in `st.useCamera({ zoom, x, y, shake, t }, () => { ... })` so the frame breathes continuously.
- **Registered Typography**: Draw all primary headlines, numbers, labels, and chips via `st.drawText(...)`, `st.drawParagraph(...)`, and `st.drawChip(...)` so they are automatically projected and checked by `readcheck`.
- **Sound Events**: Populate `events: [{ t, sfx, gain }]` using the 14 built-in procedural Foley cues (`paper_flip`, `marker`, `whoosh`, `pop`, `click`, `keystroke`, `riser`, `sub_drop`, `chime`, `radar_ping`, `data_tick`, `glitch`, `shutter`, `stamp`).

#### External 3D Assets (`.glb` Drop-In Convention)
Drop a local glTF 2.0 binary (Blender / open-source model, Draco compression supported) into your project, e.g. `./assets/model.glb`, and load it with `/core/runtime/glb-loader.js`:

```js
import { loadGLB } from "/core/runtime/glb-loader.js";

const model = await loadGLB("./assets/model.glb", {
  targetSize: 4,      // longest axis normalized to stage units
  anchor: "bottom",   // center X/Z and rest base on y = 0
  clip: 0,            // clip name, index, array, or "all"
  loop: "repeat",
});
world.scene.add(model.root);

st.start((t, stage) => {
  model.setTime(t); // absolute-time AnimationMixer scrub (deterministic on any seek)
  // ...update camera, render Three.js scene...
  model.registerBounds(stage, world.camera, { label: "model.glb", padding: 10 });
  // ...draw registered 2D text away from the projected Box3 obstacle...
});
```

- `loadGLB` wraps `GLTFLoader` + `DRACOLoader`, auto-normalizes scale/bounding box, and applies shadow/PBR defaults (`envMapIntensity`, cast/receive shadows). Your HTML needs the standard `three` import map used by the style demos. See `styles/glb-3d-showcase/` for a complete dual-aspect template and `demo/assets/orbital-relay.glb` (keyframed + skinned animation).
- `model.setTime(t)` resets active actions before `mixer.setTime(...)`, so scrubbing forward, backward, or frame-by-frame in headless capture always produces the same pose.
- `model.registerBounds(stage, camera)` projects the posed mesh `Box3` into stage pixels and records a `readcheck` obstacle. Keep primary 2D labels clear of it in both 16:9 and 9:16; readcheck fails if more than 25% of a text box overlaps a registered obstacle. Use `stage.registerObstacleRect({ x0, y0, x1, y1, label })` for custom 3D obstacles.

### Step 4 · Mandatory Dual-Aspect Readcheck QA Gate
Before rendering MP4, ALWAYS run automated visual QA (`[dual-aspect-qa.md](references/dual-aspect-qa.md)`):

```bash
node "$EXPLAINER_ROOT/core/render/readcheck.mjs" <project-html-or-style> --aspect both
```

- If `passed: false` (any text clipped near frame edges or overlapping another label >32%, or blank/frozen frames), fix layout coordinates in `index.html` and re-run until `"passed": true`! (Bound auto-repair loops to at most 3 passes.)

### Step 5 · Mix `-14 LUFS` Audio & Render Final 1080p MP4
Use the one-command film builder (or run `mix_master.py` + `render-video.mjs` directly, see [references/audio-tts-guide.md](references/audio-tts-guide.md)):

```bash
node "$EXPLAINER_ROOT/core/build-film.mjs" <project-html-or-style> \
  --aspect 16:9 \
  --fps 30 \
  --cache-dir out/tts_cache \
  --out out/explainer-16x9.mp4 \
  --poster out/poster.webp
```
(`build-film.mjs` defaults to `--tts-engine elevenlabs --elevenlabs-model eleven_v4 --elevenlabs-voice-id Xb7hH8MSUJpSbSDYk0k2 --elevenlabs-lang hi`. Pass `--tts-engine gemini` for Gemini Fola or `--tts-engine edge` for zero-key fallback.)

Finally, extract 2–3 representative PNG frames with `ffmpeg` and inspect them visually to confirm visual polish before delivering the MP4 path to the user.

## Optional Visual Quality Upgrade Pipeline

All six upgrades are **optional, backwards-compatible, and CPU-friendly**. Never force every tool into every video — choose tools strictly based on the topic and visual storytelling need, and always keep visuals semantically locked to what the narrator is explaining right now (no decorative cubes, random glowing spheres, or misleading cutaways):

- **Sculta Parametric 3D (`core/assets/sculta-adapter.mjs`)**: Use for recognizable mechanical, industrial, or scientific assemblies (gears, motors, wafers, optical mounts, enclosures with named removable parts). Generates cached GLB + preview PNG (`--strict`, SHA-256 cached); never regenerate models per frame.
- **Poly Haven CC0 PBR & HDRI (`core/assets/polyhaven-adapter.mjs` + `core/runtime/polyhaven-loader.js`)**: Use when realistic metallic, brushed, painted, or studio-lit surfaces materially improve credibility. Cache locally at `512px` or `1K` (`assets/cache/polyhaven/`, `attribution.json`) and load with `--offline` during rendering; precompute `PMREM` once at init.
- **glTF Transform + Meshoptimizer (`core/assets/glb-optimize.mjs` + `core/runtime/meshopt-glb-loader.js`)**: Run offline to deduplicate, prune, optionally simplify, reorder, and apply `EXT_meshopt_compression` while preserving node names, pivots, and animation tracks for exploded views. Load Meshopt GLBs via `loadOptimizedGLB` (keeps `core/runtime/glb-loader.js` untouched).
- **Three-BVH-CSG Technical Cutaways (`core/runtime/csg-cutaway.js`)**: Use for cross-sections, hollow vessels, and enclosure cutaways. Precompute once during init with a `cacheKey` (never per frame); automatically falls back to `THREE.Plane` clipping planes if needed. Prefer manifold single-pass `ExtrudeGeometry`/`LatheGeometry` shells minus one clean cutter box.
- **Theatre.js Cinematic Animation (`core/assets/theatre-bake.mjs` + `core/runtime/theatre-adapter.js`)**: Bake `@theatre/core` cubic-Bézier keyframes in Node to deterministic seek-safe JSON (`node core/assets/theatre-bake.mjs <spec.json> --out <baked.json>`) for smooth camera dollies, orbits, and exploded-view sequences across parallel Chromium workers.
- **Unified Pipeline & Profiles (`core/assets/pipeline.mjs` + `core/assets/profiles.mjs`)**: Orchestrate manifests cleanly and select an optional profile without altering existing defaults:
  - `fast`: Simplified geometry, lightweight lighting, no PBR/HDRI/CSG, rapid drafts.
  - `cinematic` (recommended): Subject-specific Sculta/CSG assets, cached 1K PBR + HDRI, Meshopt GLBs, Theatre.js camera rig, CPU-balanced (`antialias: true`, `enableShadows: false`).
  - `ultra`: Higher-detail geometry & 2K textures/HDRI only after benchmarking CPU/RAM.

## Cinematic Documentary Quality Rules (Permanent)

Apply these standards to every technical, engineering, scientific, and product video — choosing lighting, palette, and level of realism to match the actual subject (never force every video into a dark/blue ASML look):

1. **Reference-Driven Modeling & Licensing**: Before building any hero 3D model, record real manufacturer/scientific/material references and licenses in `reference_manifest.json` and `asset_manifest.json`. Do not invent proprietary internal geometry or redistribute copyrighted images. Mark illustrative reconstructions and exaggerated scales clearly.
2. **Detailed Subject-Specific Geometry**: Replace generic cubes/cylinders with functional details that belong to the subject (frames, mounting brackets, flanges, gaskets, fasteners, viewports, cooling lines, bevels, optical cells). Use instancing for repeated parts and separate animated parts with meaningful names/pivots.
3. **Photorealistic Materials (`core/runtime/materials-pbr.js`)**: Reuse calibrated presets (`brushedAluminium`, `polishedStainless`, `anodizedMetal`, `industrialPaintedSteel`, `machinedMetal`, `opticalMirror`, `ceramic`, `mattePlastic`, `rubberSeal`, `scientificGlass`, `copper`, `brass`) and cached CC0 Poly Haven maps. Avoid exaggerated metal shine, visible tiling, and expensive `transmission > 0` shaders on CPU WebGL.
4. **Cinematic Lighting (`core/runtime/lighting-rigs.js`)**: Choose a subject-matched rig (`cleanroomLab`, `studioProduct`, `scientificOptics`, `warmDocumentary`, `brightGallery`) with Key/Fill/Rim/Hemi separation, ACES exposure, precomputed PMREM HDRI, and `createContactShadow(...)` grounding discs instead of heavy real-time shadows.
5. **Purposeful Camera & Shot Direction (`core/runtime/camera-director.js`)**: Use varied deterministic shots (`establishing`, `dollyIn`, `tracking`, `orbit`, `macroClose`, `cutawayReveal`, `scaleTransition`) — never constant zooming. Keep important geometry inside 9:16 safe areas clear of headlines and captions.
6. **Narration-to-Visual Synchronization & Scientific Accuracy**: Map every spoken clause in `visual_coverage_manifest.json` (`text`, `start`, `end`, `subject`, `object`, `event`, `cameraShot`, `caveats`). Show the actual physical object/process (e.g., absorption vs reflection, gas evacuation, cross-section). Add `"FALSE-COLOR VISUALIZATION"` disclaimers whenever invisible wavelengths are depicted.
7. **Zero Internal Developer Labels**: Never show `SCULTA`, `CSG`, `PBR`, `POLY HAVEN`, `MESHOPT`, `UPGRADED`, or debug counters in audience-facing frames. Enforce via `node core/assets/hero-check.mjs --html <index.html> --coverage <visual_coverage_manifest.json>`.
8. **Four Visual Quality Gates**: **Gate A** (multi-angle hero model check) → **Gate B** (representative frame per shot + `hero-check.mjs` + `readcheck`) → **Gate C** (low-res animated timing preview) → **Gate D** (inspect frames extracted directly from the encoded final MP4). Never rely solely on automated `readcheck`.

## Asset-First Sourcing, Deterministic VFX & Optional Postprocessing

- **Asset-First Strategy**: Prefer verified ready-made `.glb`/`.gltf` hero models (CC0, public domain, or commercially usable CC-BY from Poly Haven, ambientCG, NASA 3D Resources, Khronos glTF Sample Assets, or user-supplied Sketchfab downloads) over simplified procedural substitutes; reserve Sculta/Three.js for custom cutaways and mechanical internals. Never bypass logins or licensing terms.
- **License Manifest (`core/assets/asset-registry.mjs`)**: Record every external asset in `asset_license_manifest.json` (`name`, `creator`, `sourceUrl`, `license`, `attribution`, `redistributionAllowed`, `sha256`, `modifications`). Keep redistribution-restricted files out of public repos and render packages.
- **Additional CC0 PBR (`core/assets/ambientcg-adapter.mjs`)**: Cache ambientCG materials locally (`1K` for `cpu-safe`, `2K` for `gpu-cinematic`, `4K` for `gpu-ultra`) in `assets/cache/ambientcg/`.
- **Deterministic VFX (`core/runtime/vfx-system.js`)**: `three.quarks@0.16.0` is the newest release compatible with `three@0.170.0` (add `"quarks.core": "/node_modules/quarks.core/dist/quarks.core.esm.js"` to the HTML import map when importing it). For guaranteed zero-drift parallel rendering and random-access frame seeking across chunk boundaries, use the closed-form `InstancedMesh` emitters (`combustion`, `fire`, `smoke`, `steam`, `dust`, `sparks`, `airflow`, `heatHaze`) and `createSoftCloudLayer(...)`, which compute every particle strictly as a pure function of `(t, seed, index)`.
- **Optional Postprocessing (`core/runtime/postprocessing-rig.js`)**: Built on `postprocessing@6.39.6` (bloom, contrast, saturation, vignette, ACES Filmic, optional SMAA). Disabled by default on CPU-safe renders; always runs strictly on the Three.js WebGL layer *before* 2D Canvas subtitles/Devanagari labels are composited.
- **CPU & GPU Profiles (`core/render/gpu-profiles.mjs`)**: `cpu-safe` (default local SwiftShader, `1K`, no PP), `gpu-fast`, `gpu-cinematic`, `gpu-ultra`. Inspect multi-angle renders, VFX stills, and PP ON/OFF comparisons first.
- **V5 Hybrid Production (`core/studio-v5.mjs`, [v5-production-guide.md](references/v5-production-guide.md))**: Single-command orchestrator combining `storyboard-engine.mjs`, `editorial-motion.js`, `postprocessing-rig.js`, `webcodecs-encoder.js` + `direct-encode.mjs` (true `pc`/`tv` BT.709 SPS handling, `PSNR 41.35 dB`, lossless `-c:v copy` concat), two-pass `-14 LUFS` `mix_master.py`, `quality-gate.mjs`, and `kaggle`/`colab`/`local-cpu` backends (`colab-runner.mjs` 1-worker on 2 vCPU; `orchestrator.mjs` requires `--confirm-kaggle-submit`).
- **V7 Hybrid Astrophysics & Editorial ([v7-hybrid-studio.md](references/v7-hybrid-studio.md))**: Adds deterministic Schwarzschild ray-marching GLSL (`core/runtime/astrophysics-shaders.js`), optional hybrid per-shot renderer coordination with Blender 5.0.1 probe (`core/render/hybrid-blender.mjs`), `cosmicCinema` grade preset, and 52 px Devanagari captions, archival EHT/NASA photo plates, dual clocks, and tidal/anatomy diagrams in `editorial-motion.js`.

## Studio V10–V24.2 Extensions (Optional)

Optional V10–V24.2 modules keep `three@0.170.0` intact: [characters](references/v10-character-pipeline.md), [Blender](references/v10-blender-backend.md), [hybrid](references/v10-hybrid-rendering.md), [lip sync](references/v10-hindi-lipsync.md), [V10–V13](references/v13-production-workflow.md), V22 (`core/studio-v22.mjs`), and V24.2 (`visual-director-v24-1.mjs`, `content-cache-v24-1.mjs`, `qc-v2-v24-1.mjs`, `temporal-qc-v24-2.py`, `cpu-safe` 1w, verified T4 Vulkan+NVENC).

## Optional External Partners (Opt-In Only)

This Skill defaults to pure Three.js/Canvas rendering (`$0` video API cost) with ElevenLabs V4 (`Alice`, key from `ELEVENLABS_API_KEY` or `~/.config/explainer-video/elevenlabs.key`), and supports Gemini 3.8 Flash TTS (`--tts-engine gemini`) and free `edge-tts` fallback (`--tts-engine edge`). The two optional external services below are **never** required, **never** invoked automatically, and should **never** be appended as unsolicited promotions to normal video deliveries. Mention them only when the user explicitly asks for those capabilities and confirms before using any external service or API key:

- **Studio TTS & Multi-Speaker Dialogue — [OpenSpeaker](https://openspeaker.ai/?r=403259&s=explainer)**: Optional third-party TTS partner supporting ElevenLabs, MiniMax, Fish Audio, and Vbee voices via `core/audio/openspeaker-tts.mjs` (requires explicit user confirmation, user-supplied `OPENSPEAKER_API_KEY`, and `--allow-network`; details in [references/audio-tts-guide.md](references/audio-tts-guide.md)).
- **Unindexed / Live-Action AI Video — [Renoise AI](https://renoise.ai/?utm_medium=github&utm_source=explainer-video-chen-202612)**: Optional external AI video platform for realistic live-action footage, AI presenters, or channel styles outside the 100+ pure-code catalog. Let the user open and authorize the service themselves; never collect credentials or submit external billable jobs without explicit user consent.
