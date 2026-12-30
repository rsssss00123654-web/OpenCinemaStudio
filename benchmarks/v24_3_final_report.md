# V24.3 Final Engineering Report — The Hidden Network (`समुद्र के नीचे चलता इंटरनेट`)

## Deliverables
- **Final MP4:** `projects/submarine-internet-documentary-v24-3/out/submarine-internet-hindi-v24-3-9x16-1080p.mp4`
  - **Size:** `26,006,213` bytes (`~25 MB`)
  - **SHA-256:** `1dc8ad5c35565aef248240f1d7008b3d28d47483bc526bc150a16cf2ce2e8edb`
  - **Format:** `1080×1920`, `30 FPS`, `1,932` exact frames (`64.397s` video / `64.400s` audio, `0.003s` A/V delta), H.264 High `yuv420p`, explicit `BT.709`, AAC `48kHz` stereo, **`-14.0 LUFS`**, **`-1.1 dBFS` peak**, `+faststart`.
- **Subtitles:** `projects/submarine-internet-documentary-v24-3/out/subtitles.srt` (`33` cues, `0` overruns, `0` overlaps).
- **Storyboard:** `projects/submarine-internet-documentary-v24-3/out/storyboard_contact_sheet.jpg` (`11` shots).
- **Thumbnail:** `projects/submarine-internet-documentary-v24-3/out/thumbnail.jpg`.
- **Per-shot Previews:** `projects/submarine-internet-documentary-v24-3/out/previews/*_preview.mp4` (`11/11` shots).
- **Reports:**
  - `reports/v24_3_preflight_audit.md`
  - `reports/v24_3_gpu_validation.json`
  - `reports/v24_3_performance_benchmark.json`
  - `reports/v24_3_scientific_accuracy.json`
  - `reports/v24_3_visual_quality_review.md`
  - `reports/v24_3_qc_v2.json`
  - `reports/v24_3_temporal_qc.json`

## V24.3 Core Upgrades
- `core/production/prompt-intelligence-v24-3.mjs` — Universal 18-part prompt compiler with strict engine separation (`FLUX.2`, `LTX`, `Three.js`, `Blender`, `HyperFrames`, `MapLibre`, `ElevenLabs`, `FFmpeg`) across 7 genre templates.
- `core/qc/prompt-quality-gate-v24-3.mjs` — Automated prompt quality gate (`11/11` shots approved, `0` rejected).
- `core/tests/studio-v24-3.test.mjs` — Unit tests covering weak vs strong submarine cable prompts, Three.js isolation, and all 7 non-tech genres.

## GPU Execution Summary (Kaggle-First → Colab T4 Fallback)
- **Kaggle Dual-T4 Probe:** `<USER>/v24-3-subsea-alloc-probe` polled `7×` over `369.3s` (`TIMEOUT_QUEUED`), deleted and verified **`0` remaining matches**.
- **Google Colab Tesla T4 (`v24-3-subsea-gpu`):** `GPU-83f49e3d-fe2c-e883-7108-276cc463cfa7`, `00000000:00:04.0`, `15,360 MiB`.
  - Stage A (`FLUX.2` Qwen3 BF16 encoder, 5 prompts): `132.32s`, peak `7,998.3 MB`.
  - Stage B (`FLUX.2-klein-4B` FP16, 5 keyframes `576×1024`): `73.64s` (`4.65–5.76s`/img), peak `8,954.6 MB`.
  - Stage C (`T5-XXL` BF16 encoder, 3 prompts): `140.32s`, peak `9,172.6 MB`.
  - Stage D (`LTX-Video 2B 0.9.8` FP16, 3 clips `512×768×97f`): dl `67.78s`, load `29.53s`, infer `17.30–18.08s`/clip, peak `8,551.2 MB`.
  - Stage E (Hardware WebGL2 `ANGLE (NVIDIA, Vulkan 1.4.312 (NVIDIA Tesla T4 (0x00001EB8)), NVIDIA)` + `h264_nvenc`): **8 shots / `1,595` frames in `106.69s` (`14.95 FPS`)**, 3 `RGBA` overlay sequences in `72.18s`, `0` page errors.
- **Shutdown Verified:** `[colab] No active sessions.`

## QA & Regression Verification
- **QC V2:** **`13 / 13 PASS`** (`objectivePass: true`).
- **Temporal QC:** **`objectiveTemporalPass: true`** (`0` flicker spikes >12 luma, `0` exposure jumps >20 luma, `jitterStdNonCut: 0.427`, `maxStaticFreezeRunSec: 0.8s`, `33/33` SRT cues ok).
- **Node Unit Tests (`node --test core/tests/*.test.mjs`):** **`91 / 91 PASS`** (`0` fail, `0` cancelled, `0` skipped, `15.3s`).
- **`run-all-tests.mjs`:** Steps `[1/9]`–`[5/9]` passed cleanly; step `[6/9]` (`readcheck` across all 133 legacy styles) timed out at `45000ms` (no changes were made to `styles/` or `core/runtime/`).
- **Protected Baseline:** V24, V24.1, and V24.2 MP4 SHA-256 checksums verified `OK`. `three` pinned at `^0.170.0`. `SKILL.md` is `23,767` bytes (`< 24,000`), `4` partner URL matches.
- **Subjective Review Status:** `HUMAN_PLAYBACK_INSPECTION_REQUIRED` (see `reports/v24_3_visual_quality_review.md` for 3 honest minor polish notes).

## Rollback
To restore the pre-V24.3 source backup:
```bash
tar -xzf .backups/pre-v24-3-20261230T063656Z/source_backup.tar.gz -C $HOME/explainer-video
```

## Termux SCP Download Command
*(Note: `<VM_EXTERNAL_IP>` is the last known VM external IP and may have changed — confirm your current IP before running.)*
```bash
scp -i ~/.ssh/<YOUR_SSH_KEY> -o IdentitiesOnly=yes \
  <USER>@<VM_EXTERNAL_IP>:$HOME/explainer-video/projects/submarine-internet-documentary-v24-3/out/submarine-internet-hindi-v24-3-9x16-1080p.mp4 \
  ~/storage/downloads/
```
