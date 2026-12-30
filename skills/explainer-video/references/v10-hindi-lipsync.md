# V10 Hindi Lip-Sync Guide

## Architecture (`core/audio/hindi-lipsync.py` + `phoneme-viseme-map.json`)
- **Primary built-in V10 mode:** Devanagari G2P + Hinglish Latin fallback + WAV RMS energy/silence gating (`hindi_g2p_energy_v10`).
  - Explicitly models vowels `अ–औ`, bilabial closures `प, फ, ब, भ, म` → `A`, labiodental `व / फ़` → `G`, dentals/retroflex/sibilants → `B`, velars → `C`, lateral `ल` → `H`, and punctuation/low-RMS pauses → `X`.
- **Fallback mode:** **Rhubarb Lip Sync `v1.14.0`** (`-r phonetic`).
- **Validation:** `core/audio/lipsync-validator.mjs` verifies monotonic timing, valid Preston Blair visemes, zero overlaps, and realistic silence ratio.

## Honesty Note & Future Upgrade
`hindi_g2p_energy_v10` is a **lightweight deterministic hybrid** (zero heavy ML downloads), **not** an acoustic neural CTC forced aligner. For phoneme-locked studio alignment in future projects, install **AI4Bharat IndicMFA** or a **Wav2Vec2-XLSR Hindi CTC model** (~800 MB–1.2 GB).

## CLI Example
```bash
python3 core/audio/hindi-lipsync.py \
  --text "दूध, प्याज़, टमाटर, आलू और धनिया" \
  --wav path/to/line.wav \
  --out out/lipsync.json \
  --compare-rhubarb
```
