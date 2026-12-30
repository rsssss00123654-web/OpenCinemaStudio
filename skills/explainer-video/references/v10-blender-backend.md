# V10 Isolated Blender 4.5.18 LTS Backend

## Why Portable Blender 4.5.18 LTS?
System `/usr/bin/blender` (`5.0.1`) links against `/usr/bin/python3.14`, which lacks `numpy` and breaks both `io_scene_gltf2` and `MPFB2`. Installing official portable **Blender `4.5.18 LTS`** at `~/.local/tools/blender-lts` resolves every blocker without touching system Python:
- Bundled Python **`3.11.15`** + **NumPy `1.26.4`**
- `io_scene_gltf2`, `rigify`, FBX/BVH import, and **MPFB2 `v2.0.18`** enabled cleanly

## Modules (`core/render/blender/`)
- `blender-client.mjs` — auto-discovers `~/.local/tools/blender-lts`, probes Python/NumPy/addons/CUDA/OptiX.
- `blender-runner.mjs` — deterministic frame rendering with checkpoint/resume, transparent PNG output, and `exportMpfbCharacterGlb()`.
- `scene-builder.py` — GLB import, 3-point area lighting, `AgX` color management.
- `render-profiles.py` — `blender-eevee`, `blender-cycles`, `blender-cycles-preview`, `hybrid-cinematic`.
- `export-character.py` — generates distinct CC0 MPFB2 human GLBs.

## Verified Hardware Limits
- **Local CPU VM:** Cycles CPU renders cleanly (`AgX`). **`BLENDER_EEVEE_NEXT` fails** headless due to missing `libEGL.so.1` on the CPU-only VM.
- **Colab/Kaggle Tesla T4:** `CUDA` / `OPTIX` auto-probing is wired in `render-profiles.py` (**not yet live-verified on remote GPU**).
