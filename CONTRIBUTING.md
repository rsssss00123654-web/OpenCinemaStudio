# Contributing to OpenCinemaStudio

Thank you for contributing!

1. **Branching:** Base new work on feature branches off `main` (do not commit directly to `main` or overwrite release tags like `v24.5`).
2. **Determinism Rule:** All `Three.js` / `Canvas` scene animations must be pure functions of time `t` (never `Math.random()` or `Date.now()`).
3. **Dual-Aspect Support:** Scenes should adapt to `16:9` and `9:16` cleanly using safe-zone helpers.
4. **Testing & Security Gate:**
   - Run `node --test core/tests/*.test.mjs`.
   - Run `gitleaks detect --source . --no-git` (never commit keys, `.env`, caches, or rendered media).
   - Pin dependencies carefully (`three` stays `^0.170.0` unless compatibility is proven across tests).
5. **Scientific Integrity:** Cite authoritative sources for educational/documentary scripts and clearly label illustrative visualizations.
