# V24.4 Final Engineering Report — Inside a Volcano (`ज्वालामुखी के अंदर आखिर क्या होता है?`)

## Deliverables
- **Final MP4:** `projects/volcano-documentary-v24-4/out/volcano-hindi-v24-4-9x16-1080p.mp4`
  - **Size:** `61,173,425` bytes (`58.34 MB`)
  - **SHA-256:** `63d12e79640129debcc90a237a1521c14edd988bf4cf99ebf324b4cc6f7a9653`
  - **Format:** `1080×1920`, `30 FPS`, **`2,052` exact frames** (`68.400s` video / `68.400s` audio, **`0.000s` A/V delta**), H.264 High `yuv420p`, explicit `BT.709`, AAC `48kHz` stereo, **`-14.0 LUFS`**, **`-1.9 dBFS` peak**, `+faststart`.
- **Subtitles:** `projects/volcano-documentary-v24-4/out/subtitles.srt` (`36` cues, `0` overruns, `0` overlaps).
- **Storyboard:** `projects/volcano-documentary-v24-4/out/storyboard_contact_sheet.jpg` (`12` shots).
- **Thumbnail:** `projects/volcano-documentary-v24-4/out/thumbnail.jpg`.
- **Before/After Repair Sheet:** `projects/volcano-documentary-v24-4/sheets/v24_4_repair_before_after.jpg`.
- **Per-shot Previews:** `projects/volcano-documentary-v24-4/out/previews/*_preview.mp4` (`12/12` shots).
- **Reports:**
  - `reports/v24_4_preflight_audit.md`
  - `reports/v24_4_gpu_validation.json`
  - `reports/v24_4_performance_benchmark.json`
  - `reports/v24_4_scientific_accuracy.json`
  - `reports/v24_4_visual_quality_review.md`
  - `reports/v24_4_qc_v2.json`
  - `reports/v24_4_temporal_qc.json`
  - `reports/v24_4_critic_s09_check.json`
  - `reports/v24_4_legacy_readcheck_report.json`

## Key V24.4 Upgrades & Verification
- **Material System V3 (`core/runtime/materials-pbr.js`):** 11 geological/volcanic PBR presets + deterministic multi-octave fBM maps + live `applyLavaCoolingProgress()` albedo darkening.
- **Lighting Rigs (`core/runtime/lighting-rigs.js`):** `volcanicDusk`, `subsurfaceMagma`, `geologicalDaylight`.
- **Quality-Aware Asset Library (`core/assets/asset-registry.mjs`):** 13 categories + full metadata & SHA-256 fingerprint validation.
- **Prompt Intelligence V2 + Gate V2:** `12/12` volcano shots approved (`0` rejected); overloaded short-clip blocker & `promptVersion` tracking verified.
- **Self-Correcting Visual Critic (`core/qc/visual-critic-v24-4.py`):** Caught real V24.3 `s08` `1.43:1` low contrast defect; verified V24.4 `s09` fixed at **`10.14:1`**. Also drove real `s04`/`s06`/`s10` geometry & shader repairs before GPU rendering.
- **GPU Execution:** Kaggle Dual-T4 probe (`<USER>/v24-4-volcano-alloc-probe`) timed out after 6 queued polls (`308.7s`), deleted (`0` matches). Colab Tesla T4 fallback (`v24-4-volcano-gpu`, `GPU-fa446da8-02e6-c125-963d-11f56fe167eb`) rendered `6` FLUX.2 keyframes, `3` LTX-Video clips, `9` Three.js/2.5D shots (`1,659f` @ `12.03 FPS`), and `3` `RGBA` overlays (`0` errors), then terminated (`[colab] No active sessions.`).
- **Tests & Safety:** **`95/95` Node tests PASS** (`0` fail, `17.0s`). All 4 previous MP4 checksums (`V24–V24.3`) verified `OK`. `three` pinned at `^0.170.0`. `SKILL.md` is `23,767` bytes with `4` partner URL matches.
- **Voiceover:** Single-pass `eleven_v4` George (`834` chars, `67.60s`, zero `atempo`).
- **Legacy Readcheck Batch Diagnosis:** `15` styles checkpointed (`7 PASS`, `0 FAIL`, `8 TIMED_OUT` >15–30s CPU SwiftShader, `118 UNTESTED`).

## Rollback
```bash
tar -xzf .backups/pre-v24-4-20261230T102451Z/source_backup.tar.gz -C $HOME/explainer-video
```

## Termux SCP Download Command
*(Note: `<VM_EXTERNAL_IP>` is the last known VM external IP and may have changed — confirm your current IP before running.)*
```bash
scp -i ~/.ssh/<YOUR_SSH_KEY> -o IdentitiesOnly=yes \
  <USER>@<VM_EXTERNAL_IP>:$HOME/explainer-video/projects/volcano-documentary-v24-4/out/volcano-hindi-v24-4-9x16-1080p.mp4 \
  ~/storage/downloads/
```
