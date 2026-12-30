/**
 * explainer-video · core/qc/scene-continuity-gate.mjs
 * Enforces stateless seek determinism, frame-0 correctness, and shot continuity.
 */
import { checkShotContinuity } from "../production/continuity-manager.mjs";

export function checkSceneContinuityGate({ timeline = null, shots = [], castState = {} } = {}) {
  const det = timeline ? timeline.verifyDeterminism() : { ok: true, skipped: true };
  const cont = checkShotContinuity(shots, castState);
  return {
    gate: "scene_continuity",
    ok: det.ok && cont.ok,
    determinism: det,
    continuity: cont,
  };
}
