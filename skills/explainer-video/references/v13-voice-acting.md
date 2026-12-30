# Studio V13 — Professional Voice Acting Guide (ElevenLabs `eleven_v4`)

Primary engine: `core/audio/elevenlabs_tts.py` (`model_id="eleven_v4"`, `language_code="hi"`, default narrator **Alice** `Xb7hH8MSUJpSbSDYk0k2`). Key loaded automatically from `ELEVENLABS_API_KEY` or `~/.config/explainer-video/elevenlabs.key` (`chmod 600`); never logged or committed.

## V13 Voice Acting Modules
- **Capability Matrix (`core/audio/elevenlabs-capabilities.mjs`)**: Supports `eleven_v4` (90 langs, audio tags), `eleven_v3` (70 langs, audio tags), `eleven_multilingual_v2` (29 langs, strips tags), and `eleven_flash_v2_5` (32 langs, strips tags & `style`). Unsupported `[audio tags]` are stripped automatically so models never speak them aloud.
- **Emotion Presets (`core/audio/emotion-presets.json`)**: 18 presets (`calm_documentary`, `curious_science`, `emotional_father`, `emotional_mother`, `happy_child`, `sarcastic_comedy`, `confused_character`, `angry_character`, `fearful_character`, `suspense_narrator`, `historical_storyteller`, `news_presenter`, `energetic_ad`, `soft_romantic`, `elderly_indian`, `quiet_reflective`, `excited_sports`, `serious_investigative`).
- **Casting Roster (`core/audio/voice-casting.mjs`)**: Preserves verified account voices — **Alice** (`Xb7hH8MSUJpSbSDYk0k2`), **Brian** (`nPczCjzI2devNBz1zQrb`), **George** (`JBFqnCBsd6RMkjVDRZzb`), **Chris** (`iP95p4xoKVk53GoZ742B`).
- **Offline Dry-Run Director (`core/audio/voice-acting-director.mjs`)**: Builds validated synthesis manifests (`previous_text`/`next_text` continuity, per-emotion `voice_settings`, `estimatedCredits`, `dryRunOnly: true`, `liveCallExecuted: false`) with zero live API calls.
- **Non-Destructive Timing (`core/audio/speech-performance-editor.py`)**: Schedules `pause_before` / `pause_after` breathing room around natural speech without forced `atempo` time-stretching (`timeStretched: false`).

## Verification Status
- Unit tests & offline dry-run manifest (`reports/v13_audition_manifest_dryrun.json`, 277 chars, `LIVE_CALLS: 0`): **IMPLEMENTED AND VERIFIED**.
- Live emotional Hindi auditions on `eleven_v4`: **NOT EXECUTED** (awaiting explicit user approval for API credits).
- Final naturalness judgment always requires **human listening** (`requiresHumanListening: true`).
