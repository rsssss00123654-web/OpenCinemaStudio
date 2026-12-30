# V24.5 Root-Cause Investigation & 4-Route Controlled Benchmark Report

## Root-Cause Diagnosis (V24.4 Weaknesses)
1. **Stretched / Procedural Material Look:** Procedural fBM magma lacked natural crack sharpness and repeated horizontally; on the initial rocket nozzle benchmark (`C-v1`), Poly Haven's `metal_plate` (mottled tread plate) combined with `uv.cylinder_project()` produced rusty vertical stretching across the throat taper.
2. **Low-Detail Primitive Geometry:** Simple cones/cylinders lacked regenerative cooling flutes, structural collars, fasteners, actuator struts, and feedline manifolds.
3. **Model Reuse Gap:** Earlier audits checked only apt `Blender 5.0.1` (no Cycles), missing isolated **`Blender 4.5.18 LTS`** at `~/.local/tools/blender-4.5.18-linux-x64/blender` which exposes full **`CYCLES` + OpenImageDenoise**.

## Controlled Benchmark Evidence
- **Subject 1 Sheet:** `projects/rocket-vacuum-documentary-v24-5/benchmark/out/compare_subject1_geo.jpg`
  - **Route A (`V24.4 Procedural`):** Smooth pastel-orange waves.
  - **Route B (`Three.js + CC0 Poly Haven dark_rock PBR + HDRI`):** Sharp photographic basalt grain and depth (`3,431 ms`, `0` errors).
  - **Route C (`Blender 4.5.18 Cycles + OIDN`):** True ray-traced boulder contact shadows & bounce glow (`31.89s`, peak `431.5 MB` RAM).
- **Subject 2 Sheet:** `projects/rocket-vacuum-documentary-v24-5/benchmark/out/compare_subject2_nozzle.jpg` & `compare_nozzle_repaired.jpg`
  - **Route A (`Toy Cone`):** Flat primitive cone/cylinder (`2,634 ms`).
  - **Route C-v1 (`Rusty UV Bug`):** Exposed `metal_plate` tread stretching (`25.90s`, `14.37 MB` GLB).
  - **Route C-v2 (`Cycles Hero Repaired`):** 36 real geometric cooling channels, brushed Inconel/titanium/braze-copper/carbon-phenolic alloys, hex flange bolts, actuator struts, seated twin manifolds (`26.13s`, `399 MB` RAM).
  - **Route D-v2 (`Three.js GLB + 2K HDRI`):** **`375,376` bytes (`367 KB`, `38×` smaller!)**, **`3,167 ms`** cold SwiftShader load, near-identical metallic reflections to Cycles, **`15.52 FPS`** sustained on Tesla T4 Vulkan WebGL2 + NVENC.

## Winning Hybrid Architecture V2
- **Photorealistic Launch / Orbital / Airliner Plates:** `FLUX.2-klein-4B` + `LTX-Video 2B`.
- **Hero Rocket Engine / Spacecraft Mechanics (`s04, s05, s07, s08, s09, s10`):** **Route D-v2** (`Blender 4.5.18`-authored `367 KB` GLB in Three.js Vulkan WebGL2 + `2K` Poly Haven HDRI).
- **Conceptual Physics Analogy (`s03`):** Deterministic minimalist vector/canvas animation (zero malformed AI hands).

## Targeted Pre-Production Repair Proof
- Visually inspected all 5 `FLUX.2` keyframes; **rejected `s08_thrust_space_keyframe.png`** because its inverted exhaust triangle exited the wrong side behind the visible nozzle, contradicting Newton's Third Law. Rerouted `s08` cleanly to our physically accurate Route D `rocket_nozzle_hero.glb` firing in a 3/4 orbital tracking shot.
