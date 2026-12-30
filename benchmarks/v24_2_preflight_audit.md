# Universal Hybrid AI Studio V24.2 — Preflight Audit

- **Root:** `$HOME/explainer-video`
- **Backup:** `.backups/pre-v24-2-20261230T054352Z/source_backup.tar.gz` (`63 MiB`)
- **Protected baseline:** `192 / 192 OK`, V24 & V24.1 MP4 checksums recorded & preserved
- **Blender 5.0.1:** Ubuntu apt package exposes `['BLENDER_EEVEE']` only (`CYCLES` not compiled in — documented honestly)
- **Root-cause fix (`ancient-athens-3d`):** Confirmed **not** a rendering bug — `readcheck.mjs`'s hardcoded `12000ms` wait was too tight for CPU SwiftShader shader compile. Fixed default to `45000ms` (`EXPLAINER_READY_TIMEOUT_MS`), and `ancient-athens-3d` passed `readcheck` (`minPixelStd: 36.72`, `maxMotionDiff: 52.26`, `issues: []`).
- **Scheduler fix:** `core/render/gpu-profiles.mjs` `cpu-safe` changed from `workers: 4` → `workers: 1` (`autoSelectWorkers: true`) based on measured 4-vCPU SwiftShader saturation (`1w: 0.81fps` vs `2w: 0.41fps`).
