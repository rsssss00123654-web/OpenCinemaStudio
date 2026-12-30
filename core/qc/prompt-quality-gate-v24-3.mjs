/**
 * Universal Hybrid AI Studio V24.3 — Professional Prompt Quality Gate
 * Rejects vague/generic prompts before GPU time is spent; enforces engine separation,
 * physical plausibility, camera clarity, lighting coherence, and separate motion instructions.
 */

const VAGUE_BUZZWORDS = /\b(beautiful|amazing|stunning|awesome|epic|cool|nice)\b/i;
const CONTRADICTIONS = [
  [/underwater/i, /dust cloud|campfire|dry desert/i, "Underwater scene contradicts dry-land element."],
  [/static locked-off camera/i, /fast orbit|aerial sweeping|dolly push-in/i, "Static camera contradicts active camera movement."],
  [/zero text|no text/i, /render legible text|headline written on/i, "Contradictory text instructions (add text deterministically in canvas instead)."],
];

export function evaluatePromptQualityV243(compiledShot) {
  const issues = [];
  const blockers = [];
  const engine = compiledShot.engine;
  const isGen = engine === "flux2" || engine === "flux2+ltx" || engine === "ltx" || engine === "parallax_25d";

  // 1. Check required structural fields
  for (const field of ["subject", "environment", "cameraAngle", "lighting"]) {
    const v = String(compiledShot[field] || "").trim();
    if (v.length < 6) {
      blockers.push(`Missing or overly vague required field: ${field}`);
    }
  }

  // 2. Check generative prompt specificity & buzzword trap
  if (isGen && compiledShot.enginePayloads?.flux2) {
    const p = compiledShot.enginePayloads.flux2.positivePrompt || "";
    const words = p.trim().split(/\s+/).length;
    if (words < 22) {
      blockers.push(`FLUX.2 prompt too short/generic (${words} words; min 22 words with subject, env, camera, lighting, materials).`);
    }
    if (VAGUE_BUZZWORDS.test(p) && words < 35) {
      issues.push("Contains subjective buzzwords without enough concrete photographic direction.");
    }
    // FLUX.2-klein-4B distilled check: must NOT silently assume cfg > 1 negative prompt support!
    if (compiledShot.enginePayloads.flux2.usesSeparateNegativePrompt) {
      blockers.push("FLUX.2-klein-4B distilled uses cfg=1.0 and does not support separate negative prompts.");
    }
  }

  // 3. Motion prompt MUST be separate from static keyframe prompt on LTX!
  if ((engine === "ltx" || engine === "flux2+ltx") && compiledShot.enginePayloads?.ltx) {
    const mp = String(compiledShot.enginePayloads.ltx.motionPrompt || "").trim();
    if (mp.length < 25) {
      blockers.push("LTX requires a concrete separate motionPrompt (>=25 chars) describing camera & subject stability.");
    }
    if (!/stable|consistent|steady|no sudden|zero warping|no deformation/i.test(mp)) {
      issues.push("LTX motionPrompt should explicitly constrain geometry/camera stability.");
    }
  }

  // 4. Deterministic engine isolation check (no T2I prose inside Three.js payload!)
  if (engine === "threejs" || engine === "threejs_cutaway") {
    if (compiledShot.enginePayloads?.flux2 || compiledShot.enginePayloads?.ltx) {
      blockers.push("Deterministic Three.js shot must NOT carry FLUX.2/LTX text-to-image prompts.");
    }
    if (!compiledShot.enginePayloads?.threejs?.cameraTrack) {
      blockers.push("Three.js shot requires structured cameraTrack parameters.");
    }
  }

  // 5. Contradiction scan across combined prompt text
  const combined = `${compiledShot.subject} ${compiledShot.environment} ${compiledShot.cameraMovement} ${compiledShot.enginePayloads?.flux2?.positivePrompt || ""} ${compiledShot.enginePayloads?.ltx?.motionPrompt || ""}`;
  for (const [reA, reB, msg] of CONTRADICTIONS) {
    if (reA.test(combined) && reB.test(combined)) {
      blockers.push(msg);
    }
  }

  // 6. V24.4 Overloaded short generative shot check (<=3.5s asking for too many actions!)
  if (isGen && Number(compiledShot.durationSec || 0) > 0 && Number(compiledShot.durationSec) <= 3.5) {
    const camVerbs = (String(compiledShot.cameraMovement || "").match(/\b(orbit|zoom|pan|tilt|dolly|crane|whip|spin|rack focus|cutaway)\b/gi) || []).length;
    if (camVerbs >= 3) {
      blockers.push(`Overloaded short generative shot (${compiledShot.durationSec}s requests ${camVerbs} simultaneous camera moves). Split into focused shots.`);
    }
  }

  // 7. V24.4 Prompt version traceability warning
  if (!compiledShot.promptVersion) {
    issues.push("Missing promptVersion tag for defect-repair traceability.");
  }

  return {
    shotId: compiledShot.shotId,
    promptVersion: compiledShot.promptVersion || "legacy",
    engine,
    approved: blockers.length === 0,
    blockers,
    warnings: issues,
  };
}

export function validatePromptPlanV243(compiledShots = []) {
  const results = compiledShots.map(evaluatePromptQualityV243);
  const rejected = results.filter((r) => !r.approved);
  return {
    schemaVersion: "24.3.0",
    ok: rejected.length === 0,
    totalShots: results.length,
    approvedCount: results.length - rejected.length,
    rejectedCount: rejected.length,
    results,
  };
}
