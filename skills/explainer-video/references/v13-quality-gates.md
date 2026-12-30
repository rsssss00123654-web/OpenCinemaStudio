# Studio V13 — Six Independent Creative Quality Gates

Technical QC (`core/qc/quality-gate.mjs`) checks codec, resolution, CFR, LUFS, sync, and black frames — **it cannot detect bad acting, wrong wardrobe, or frame-0 state leaks** (demonstrated by V12 passing 14/14 technical checks). V13 adds six independent creative gates:

1. **`core/qc/voice-performance-gate.mjs`**: Wraps `evaluateDialogueManifest()`, flags `edge_tts` on cinematic drama genres, and sets `requiresHumanListening: true` (never fabricates emotional scores).
2. **`core/qc/character-appearance-gate.mjs`**: Checks single-pipeline art-style consistency across cast, flags `<10` facial morphs on emotion-critical characters, blocks `obscuresEyes` accessories (sunglasses/helmets) on emotion shots, and blocks `clothingPenetrationDetected: true`. Sets `requiresVisualInspection: true`.
3. **`core/qc/cultural-consistency-gate.mjs`**: Rejects mismatched items (`tuxedo`, `bow_tie`, `top_hat`, `futuristic_sunglasses`, `headphones`, `sci_fi_suit`) in `rural_india`, `historical`, and `mythology` settings.
4. **`core/qc/scene-continuity-gate.mjs`**: Calls `timeline.verifyDeterminism()` (frame-0, midpoint, end, backward/random seek repeatability) and `checkShotContinuity()`.
5. **`core/qc/visual-storytelling-gate.mjs`**: Warns on subtitle lines `>52` chars and missing listener reaction shots in sequences of `>=4` shots. Sets `requiresHumanReview: true`.
6. **`core/qc/asset-license-gate.mjs`**: Flags missing licenses and blocks `redistributionAllowed: false` assets from `publicExport: true` bundles.
