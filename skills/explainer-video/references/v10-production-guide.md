# V10 Production & QA Guide

## Reusable V10 Modules
- **Characters:** `core/runtime/character-system-v10.js`, `core/assets/character-registry.mjs`, `core/assets/character-validator.mjs`
- **Face & Emotion:** `core/runtime/facial-animation-v10.js`, `core/runtime/emotion-director.js`, `core/runtime/gaze-controller.js`
- **Motion & Interaction:** `core/runtime/motion-director-v10.js`, `core/runtime/ik-system.js`, `core/runtime/prop-interaction.js` (9 templates incl. `pass_paper`), `core/runtime/mocap-retarget.js`
- **Environments:** `core/assets/environment-templates.mjs` (10 templates with honest `missingHeroAssets` lists)
- **Camera Director:** `buildDialogueShotPreset()` & `analyzePortraitFraming()` appended to `core/runtime/camera-director.js`
- **QC & Semantic Coverage:** `core/qc/semantic-coverage.mjs`, `core/qc/character-quality-gate.mjs` (100-pt rubric), `core/qc/interaction-validator.mjs`

## Mandatory Production Rules
1. Generate voiceover first (preserve ElevenLabs V4, Gemini Fola, Edge TTS caches; zero wasted credits).
2. Run `validateCastConsistency()` and `validateSemanticCoverage()` before rendering.
3. Run `analyzePortraitFraming()` on 9:16 shots to catch face clipping, caption overlap, excessive headroom, repetitive angles, and 180-degree line crosses.
4. Inspect actual rendered contact sheets and decoded MP4 frames — never substitute technical QC for subjective visual quality.
5. Roll back cleanly at any time by restoring `.backups/pre-studio-v10-20261228T165402Z/source_backup.tar.gz`.
