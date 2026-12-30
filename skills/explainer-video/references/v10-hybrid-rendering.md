# V10 Hybrid Rendering Architecture

## Shot-Level Routing (`core/production/shot-router.mjs`)
| Shot Type | Default Renderer | Fallback |
|---|---|---|
| `diagram`, `exploded_cad`, `motion_graphics`, `education` | `threejs` (ANGLE Vulkan / CPU-safe) | `local-cpu` |
| `cinematic_hero_character`, `macro_material_hero` | `blender_cycles_gpu` (when CUDA verified) | `threejs` |
| `atmospheric_broll` (optional non-deterministic) | `generative_optional` (ComfyUI + Wan 2.1 1.3B only if installed & approved) | `threejs` |
| `composite` | `ffmpeg_composite` (`60/1` CFR, `yuv420p`, `bt709`/`tv`, `48 kHz`) | — |

## Optional Generative Video (`core/render/generative/`)
- **Feasible on Tesla T4 (15 GB):** `wan2.1-t2v-1.3b` (Apache-2.0, ~10 GB VRAM with `umt5_xxl_fp8`).
- **Rejected on Tesla T4:** `hunyuan-video-13b` (24+ GB recommended, stricter license).
- **Safety Gate:** Zero weights are downloaded automatically; `planGenerativeShot()` refuses execution unless `ComfyUI` is reachable **and** `approved: true`.

## Quality Profiles (`core/render/gpu-profiles.mjs`)
Existing V4 profiles (`cpu-safe`, `gpu-fast`, `gpu-cinematic`, `gpu-ultra`) remain untouched. V10 adds:
- `character-cinematic`
- `blender-eevee`
- `blender-cycles`
- `hybrid-cinematic`
