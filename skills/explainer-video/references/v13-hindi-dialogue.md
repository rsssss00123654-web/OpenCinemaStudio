# Studio V13 — Spoken Hindi Dialogue & Subtitle Chunking

## Modules
- **`core/audio/dialogue-writer.mjs`**: Separates:
  - `display_text` — clean Devanagari audience-facing text, split via `chunkSubtitleText(text, 42)` so mobile and widescreen subtitles never dump full 8–10s paragraphs on screen (fixing V12 issue #9).
  - `spoken_text` — normalized spoken delivery via `normalizeSpokenHindi()` using `core/audio/pronunciation_hi.json` when present, preserving natural Hindi–English code-switching and dramatic punctuation pauses.
- **`core/audio/dialogue-quality-gate.mjs`**: Validates manifests for leaked tags on unsupported models, missing speakers, empty lines, and overly long subtitle chunks.

## Hindi Lip-Sync Fallback Hierarchy (Honest 4-Tier)
1. **GPU forced phoneme alignment** (`WhisperX` — `OPTIONAL`, requires GPU + checkpoint download).
2. **Provider character/word timestamps + Hindi G2P** (ElevenLabs `with-timestamps` when enabled).
3. **Rule-based Hindi G2P + RMS energy envelope** (`core/audio/hindi-lipsync.py` — existing local baseline).
4. **Rhubarb Lip Sync v1.14.0** (offline phonetic fallback via `core/audio/lipsync-router-v11.mjs`).

## Verification Note
- Subtitle chunking, normalization hook, and manifest validation are **IMPLEMENTED AND VERIFIED** offline.
- Neural Hindi forced alignment (`IndicMFA`/`WhisperX`) is **NOT installed** on the CPU-only VM (`OPTIONAL`).
