/**
 * explainer-video · core/qc/production-gates-v14.mjs
 * Comprehensive V14 production quality gate aggregator ensuring technical QC
 * can NEVER automatically certify subjective visual or audio quality.
 */
import { checkElevenLabsBudget } from "../audio/credit-guard-v14.mjs";
import { checkCharacterAppearance } from "./character-appearance-gate.mjs";
import { checkCulturalConsistency } from "./cultural-consistency-gate.mjs";
import { checkAssetLicenses } from "./asset-license-gate.mjs";
import { checkSceneContinuityGate } from "./scene-continuity-gate.mjs";
import { checkVisualStorytelling } from "./visual-storytelling-gate.mjs";

export function evaluateProductionReadinessV14({
  voiceRequests = null,
  voiceApproved = false,
  maxBillableChars = null,
  cast = [],
  setting = "rural_india",
  assets = [],
  publicExport = false,
  timeline = null,
  shots = [],
  captions = [],
  footGrounded = true,
  handPropContactVerified = false,
  verificationScope = "static_only",
} = {}) {
  const gates = [];
  if (voiceRequests) {
    gates.push({ gate: "elevenlabs_credit_guard", ...checkElevenLabsBudget({ requests: voiceRequests, approved: voiceApproved, maxBillableChars }) });
  }
  gates.push(checkCharacterAppearance(cast));
  gates.push(checkCulturalConsistency({ setting, cast }));
  gates.push(checkAssetLicenses({ assets, publicExport }));
  gates.push(checkSceneContinuityGate({ timeline, shots }));
  gates.push(checkVisualStorytelling({ shots, captions }));

  const warnings = [];
  if (!footGrounded) warnings.push("foot_grounding_not_verified");
  if (!handPropContactVerified) warnings.push("hand_prop_contact_static_or_unverified");

  const allOk = gates.every((g) => g.ok);
  return {
    schemaVersion: "14.0.0",
    ok: allOk,
    verificationScope,
    motionVerified: verificationScope === "motion_verified",
    subjectiveCertificationAllowed: false,
    requiresHumanVisualReview: true,
    requiresHumanAudioReview: true,
    warnings,
    gates,
  };
}
