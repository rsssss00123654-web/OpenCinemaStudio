/**
 * explainer-video · core/render/generative/workflow-validator.mjs
 * Validates optional ComfyUI / generative shot specs (duration cap, license, identity ref).
 */
import { checkGenerativeFeasibility } from "./model-registry.mjs";

export function validateGenerativeShot(shot = {}, hardware = { vramGb: 0, ramGb: 15 }) {
  const issues = [];
  if (!shot.id) issues.push("missing_shot_id");
  if ((shot.durationSec || 0) > 5.0) issues.push(`exceeds_5s_safety_cap:${shot.durationSec}`);
  if (!shot.prompt || String(shot.prompt).trim().length < 8) issues.push("missing_or_short_prompt");
  if (shot.requireCharacterIdentity && !shot.referenceImagePath) issues.push("missing_reference_image_for_identity");
  const feas = checkGenerativeFeasibility(shot.modelId || "wan2.1-t2v-1.3b", hardware);
  if (!feas.ok) issues.push(feas.reason);
  return { ok: issues.length === 0, issues, feasibility: feas };
}
