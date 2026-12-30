# Universal Hybrid AI Studio V24.2 — Final Engineering Report

**Status:** **`TECHNICAL_QC_13_13_PASS` | `TEMPORAL_QC_PASS` | `REAL_GPU_VERIFIED` — `HUMAN_PLAYBACK_INSPECTION_REQUIRED`**

## 1. Final Deliverables
- **Final MP4:** `projects/ai-chip-tech-explainer-v24-2/out/ai-chip-hindi-v24-2-9x16-1080p.mp4`
  - `1080×1920` | `30 FPS` | `963` exact frames | `32.100 s` | `16,778,056 bytes` (`4.18 Mbps`)
  - `H.264 High yuv420p` | explicit **`BT.709`** (`primaries/transfer/space`) | `+faststart`
  - `AAC LC 48 kHz stereo 192 kbps` | **`-14.0 LUFS`** | **`-1.1 dBFS`** | **`0.000 s` A/V mismatch**
  - SHA-256: `a517e7b96b16d18c361ec20366e9841e79c86fe634e186eaff307a719b228699`
- **3-Way Comparison (`V24 | V24.1 | V24.2`):** `projects/ai-chip-tech-explainer-v24-2/out/v24_vs_v24_1_vs_v24_2_comparison.jpg`
- **9-Shot Storyboard (`3×3`):** `projects/ai-chip-tech-explainer-v24-2/out/storyboard_contact_sheet.jpg`
- **Thumbnail:** `projects/ai-chip-tech-explainer-v24-2/out/thumbnail.jpg`
- **Subtitles:** `projects/ai-chip-tech-explainer-v24-2/out/subtitles.srt` (`17` cues, `0` overruns, `0` overlaps)
- **9 Per-Shot Playback Previews:** `projects/ai-chip-tech-explainer-v24-2/out/previews/s01..s09_preview.mp4`
- **QC V2 Report:** `projects/ai-chip-tech-explainer-v24-2/out/qc_v2_report.json` (`13/13 PASS`)
- **Temporal QC V3 Report:** `projects/ai-chip-tech-explainer-v24-2/out/temporal_qc_report.json` (`flicker=0`, `exposureJumps=0`, `exactDuplicates=0`, `maxFreeze=0.833s`)
- **Incremental Proof:** `projects/ai-chip-tech-explainer-v24-2/cache/incremental_proof.json` (`changed=["s02_broll_wafer_insert.mp4"]`, `unchanged=8/9`, **`9.09s`**, `proofOk=true`)

## 2. Headline Breakthroughs Verified
- **Real NVIDIA Tesla T4 Hardware WebGL2 + NVENC:** `ANGLE (NVIDIA, Vulkan 1.4.312 (NVIDIA Tesla T4 (0x00001EB8)), NVIDIA)` (`GPU-b436b270-408a-71b0-efd4-0f58a037106a`), **`21.79×` faster** on controlled `s08` 30-frame benchmark (`14.15 FPS` GPU 1w vs `0.65 FPS` CPU 1w) and **`6.97×` faster** full deterministic production render (`59.2s` for `768f` vs `412.7s` V24.1 CPU `724f`).
- **9-Shot Cinematic Direction:** Replaced 6 slide-like segments with 9 motivated shots (`s02` 2.5D macro silicon insert, `s03` tight low-angle reveal, `s05`/`s06` hardware-backed frosted-glass overlays, `s07` low-angle HBM conduit macro, `s08` wide carrier orbit).
- **Root-Cause Fixes:** Resolved `ancient-athens-3d` `readcheck` timeout (`12s → 45s` configurable), fixed `gpu-profiles.mjs` `cpu-safe` default (`workers: 4 → 1`), and added `core/qc/temporal-qc-v24-2.py` + `computeAdaptiveWorkers()`.
- **Zero Waste:** `$0.00` paid GPU, `0` new ElevenLabs credits, `0` new large model downloads (`1.6 MB` bundle!), **`5m 13s` Colab session cleanly terminated**.

## 3. Rollback Command
```bash
tar -xzf $HOME/explainer-video/.backups/pre-v24-2-20261230T054352Z/source_backup.tar.gz -C $HOME/explainer-video
```

## 4. Termux Download Command
*(Note: `<VM_EXTERNAL_IP>` is the last known external IP — verify it has not changed on GCP Console if SSH times out.)*
```bash
mkdir -p ~/storage/downloads/ai-chip-v24-2 && \
scp -i ~/.ssh/<YOUR_SSH_KEY> -o IdentitiesOnly=yes \
    <USER>@<VM_EXTERNAL_IP>:~/explainer-video/projects/ai-chip-tech-explainer-v24-2/out/ai-chip-hindi-v24-2-9x16-1080p.mp4 \
    <USER>@<VM_EXTERNAL_IP>:~/explainer-video/projects/ai-chip-tech-explainer-v24-2/out/v24_vs_v24_1_vs_v24_2_comparison.jpg \
    <USER>@<VM_EXTERNAL_IP>:~/explainer-video/projects/ai-chip-tech-explainer-v24-2/out/storyboard_contact_sheet.jpg \
    <USER>@<VM_EXTERNAL_IP>:~/explainer-video/projects/ai-chip-tech-explainer-v24-2/out/thumbnail.jpg \
    <USER>@<VM_EXTERNAL_IP>:~/explainer-video/projects/ai-chip-tech-explainer-v24-2/out/subtitles.srt \
    ~/storage/downloads/ai-chip-v24-2/
```
