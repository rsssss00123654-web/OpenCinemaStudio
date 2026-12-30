# V11 Universal AI Video Studio Guide

- **Clean Characters:** `core/render/blender/export-character.py` strips MPFB2 `HelperGeometry`/`JointCubes` cleanly via `bpy.ops.mpfb.delete_helpers()` before GLB export.
- **Live Skeletal IK:** `core/runtime/skeletal-ik-v11.js` drives real Three.js bone quaternions (`solveLiveArmIK`, `getHandWorldPosition`, `attachPropToHand`).
- **ARKit-52 Facial Rigs:** Load `facecap.glb` with `KTX2Loader` + `MeshoptDecoder` and map `_L`/`_R` suffix aliases.
- **Audio DSP:** `core/audio/audio-engine-v11.py` (`comedy`, `documentary`, `horror`, `education`, `cinematic`, `ad`, `reel`).
- **Lip Sync Router:** `core/audio/lipsync-router-v11.mjs` selects honestly across `indicmfa`, `whisperx_indic_ctc`, `v10_g2p_rms`, and `rhubarb_phonetic`.
- **Universal Director:** `core/production/universal-director-v11.mjs` (19 genres, 4 aspects: `9:16`, `16:9`, `1:1`, `4:5`).
- **GPU Job Controller:** `core/render/gpu-job-controller-v11.mjs` (provider-neutral manifests, heartbeats, retries; never assumes dual T4 = 30 GB unified VRAM).
- **Live Verified Benchmarks:** See `reports/v11_benchmark_results.json` — Colab T4 Blender Cycles CUDA **`1.164s`/frame (`34.04×` vs CPU)**.
- **Rollback:** `tar -xzf .backups/pre-studio-v11-20261228T180446Z/source_backup.tar.gz -C ~/explainer-video`.
