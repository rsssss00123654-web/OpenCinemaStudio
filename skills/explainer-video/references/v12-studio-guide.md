# Studio V12 — Cinematic Production Upgrade Guide

- **CC0 Dressed MPFB2 Characters:** `makehuman_system_assets_cc0.zip` (`287 MB` extracted, official CC0-1.0) installed under `~/.config/blender/4.5/extensions/.user/user_default/mpfb/data/` (`eyes`, `eyebrows`, `eyelashes`, `hair`, `teeth`, `tongue`, `clothes`, `proxymeshes`). Real male/female proportions enabled via `HumanObjectProperties.set_value(...) + TargetService.reapply_macro_details(...)`.
- **Natural Skeletal IK V12 (`core/runtime/skeletal-ik-v12.js`):** Adds clavicle follow, wrist pitch/roll, 5-finger curl presets (`open`, `relaxed`, `pinch_hold`, `grip`, `point`, `fist`), ground snapping, and **axis-independent world-space `applySeatedPose()`** (works cleanly across Mixamo/RPM rigs).
- **Environment Library (`core/assets/environment-library-v12.mjs`):** 8 Hindi storytelling environments (`indian_village`, `modern_city`, `home_office`, `forest_mountains`, `ancient_palace`, `mythic_battlefield`, `school`, `courtroom`) + 6 lighting moods.
- **Script-to-Timeline Director (`core/production/cinematic-director-v12.mjs`):** Turns script lines directly into shots, camera grammar, animations, transitions, and Foley cues.
- **Automatic Voice-First Audio Mixer (`core/audio/auto-mixer-v12.py`):** Sidechain-ducks music/ambience/Foley beneath Hindi dialogue and masters to `-14 LUFS`, `≤ -1.5 dBTP`, `48 kHz` stereo.
- **Roll back:** `tar -xzf .backups/pre-studio-v12-20261229T000707Z/source_backup.tar.gz -C ~/explainer-video`.
