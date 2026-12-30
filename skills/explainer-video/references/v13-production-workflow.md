# Studio V13 — End-to-End Production Workflow (Offline-First)

V13 enforces **voice-first, gate-checked, stateless, zero-surprise** production:

1. **Plan & Cast**: Pick one of 24 genres (`core/production/genre-registry.mjs`), assign voices (`core/audio/voice-casting.mjs`), verify wardrobe availability honestly (`core/assets/indian-wardrobe-v13.mjs`).
2. **Dry-Run Voice Manifest**: Author dialogue with `display_text` / `spoken_text` (`core/audio/dialogue-writer.mjs`), build offline ElevenLabs `eleven_v4` payload via `core/audio/voice-acting-director.mjs`, estimate credits, and run `core/qc/voice-performance-gate.mjs` **before spending any TTS credits**.
3. **Stateless Timeline**: Build an 18-track timeline (`core/production/editorial-timeline-v13.mjs`). Always call `verifyDeterminism()` to prevent V12 frame-zero / backward-seek leakage. Export `exportOpenTimelineIO()` JSON when exchanging cuts with NLE tools (interchange only).
4. **Creative & License Gates**: Run all 6 gates (`voice-performance`, `character-appearance`, `cultural-consistency`, `scene-continuity`, `visual-storytelling`, `asset-license`) **plus** human review of static stills and voice auditions.
5. **Hybrid Routing**: Route each shot via `core/render/hybrid-router-v13.mjs` (explicit non-silent fallback reporting).
6. **Render (Only After Explicit User Approval)**: Reuse existing verified V4–V12 backends (`local-cpu`, `colab`, `kaggle`), keeping `three@0.170.0` and CPU-safe defaults unchanged.
7. **Post-Render Audit**: Run `core/qc/quality-gate.mjs`, visually inspect frames directly from the encoded MP4, and listen to the final `-14 LUFS` mix.

## V13 Reference Index
- [Voice Acting](v13-voice-acting.md) · [Hindi Dialogue](v13-hindi-dialogue.md) · [Characters & Wardrobe](v13-character-pipeline.md)
- [Hybrid Rendering](v13-hybrid-rendering.md) · [24 Genres](v13-genre-guide.md) · [Quality Gates](v13-quality-gates.md)
