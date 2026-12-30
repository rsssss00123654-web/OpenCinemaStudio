# V24.5 Final Engineering Report — Rocket Thrust in Vacuum (`अंतरिक्ष में बिना हवा के रॉकेट कैसे चलता है?`)

## Final Deliverables
- **Final MP4:** `projects/rocket-vacuum-documentary-v24-5/out/rocket-vacuum-hindi-v24-5-9x16-1080p.mp4`
  - **Size:** `25,994,450` bytes (`24.79 MB`)
  - **SHA-256:** `09c536fa673ac27ac7bc15b8b837fb6c02c7a9fffbd2c98238e3660ddaf078c1`
  - **Specs:** `1080×1920`, `30 FPS`, **`2,274` exact frames** (`75.800s` video / `75.800s` audio, **`0.000s` A/V delta**), H.264 High `yuv420p`, explicit `BT.709`, AAC `48kHz` stereo, **`-13.9 LUFS`**, **`-1.5 dBFS` peak**, `+faststart`.
- **Subtitles:** `projects/rocket-vacuum-documentary-v24-5/out/subtitles.srt` (`23` cues, `0` overruns, `0` overlaps).
- **Storyboard & Thumbnail:** `out/storyboard_contact_sheet.jpg` (`11` shots), `out/thumbnail.jpg`.
- **Controlled Benchmark Evidence:** `benchmark/out/compare_subject1_geo.jpg`, `benchmark/out/compare_subject2_nozzle.jpg`, `benchmark/out/compare_nozzle_repaired.jpg`, `assets/rocket_nozzle_hero.glb` (`367 KB`).
- **Per-shot Previews:** `11/11` clips in `projects/rocket-vacuum-documentary-v24-5/out/previews/`.
- **Reports:** `reports/v24_5_benchmark_report.md`, `reports/v24_5_blender_gpu_report.json`, `reports/v24_5_scientific_accuracy.json`, `reports/v24_5_qc_v2.json`, `reports/v24_5_temporal_qc.json`.

## Key Highlights & Honest Disclosures
- **New All-Time Studio Throughput Record:** **`15.52 FPS`** (`2,136` frames across 10 Route-D Blender Hero GLB / 2.5D shots in `137.65s` on Tesla T4 Vulkan WebGL2 + `h264_nvenc`, `0` page errors).
- **Voiceover Fallback Disclosure:** ElevenLabs V4 returned `quota_exceeded` (`370` credits remaining vs `782` needed); Gemini TTS returned no cached audio after 180s. Generated cleanly via studio fallback **`edge-tts` (`hi-IN-MadhurNeural`, `$0`, `75.84s`, `23` cues, zero `atempo`)**.
- **QC V2 (`12/13 PASS`) & Temporal QC Disclosure:** All container, BT.709, loudness, A/V sync (`0.000s`), black-frame (`0`), flicker (`0`), exposure-jump (`0`), and SRT checks passed. `noLongFreezes` flagged `3` calm holds: `s03_ball_example` (`13.5–15.1s` pre-throw & `19.67–21.5s` post-recoil) and `s07_onboard_oxidizer` (`42.6–50.6s`, slow `±0.22 rad` rotation of symmetrical transparent cylindrical tanks against clean dark space; max static run `2.533s`).
- **Minor Visual Notes (`HUMAN_PLAYBACK_INSPECTION_REQUIRED`):** (1) On `s05`/`s08`, small top white micro-pills lightly overlap the bright top cryo-stage collar; (2) `s10` uses a clean conceptual blue Earth sphere; (3) `s03` uses crisp minimalist dark pills over bright studio gray.
- **Asset & Safety Verification:** All 5 prior MP4 checksums (`V24–V24.4`) verified **`OK`**. `three` remains `^0.170.0`. `SKILL.md` is `23,767` bytes. `dark_rock` (`CC0-1.0`, Amal Kumar, `8.2 MB`) added via existing `polyhaven-adapter.mjs`. **`[colab] No active sessions.`** Kaggle probe deleted (`0` matches).

## Rollback
```bash
tar -xzf .backups/pre-v24-5-20261230T142150Z/source_backup.tar.gz -C $HOME/explainer-video
```

## Termux SCP Download Command
*(Note: `<VM_EXTERNAL_IP>` is the last known VM external IP and may have changed — confirm your current IP before running.)*
```bash
scp -i ~/.ssh/<YOUR_SSH_KEY> -o IdentitiesOnly=yes \
  <USER>@<VM_EXTERNAL_IP>:$HOME/explainer-video/projects/rocket-vacuum-documentary-v24-5/out/rocket-vacuum-hindi-v24-5-9x16-1080p.mp4 \
  ~/storage/downloads/
```
