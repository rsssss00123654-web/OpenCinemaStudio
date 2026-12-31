import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { getPaths, resolveFirstExisting } from "../config/paths.mjs";
import { buildPose3D, projectPoseToOpenPose, validateOpenPoseSkeleton } from "../production/human-pose-engine-v18.mjs";
import { buildCharacterIdentityPlanV18, EXPERIMENTAL_IP_STRENGTHS_V18 } from "../production/character-identity-v18.mjs";
import { compileSdxlPromptV18, EXPRESSION_PRESETS_V18, CINEMATOGRAPHY_PRESETS_V18 } from "../production/prompt-compiler-v18.mjs";
import { buildTwoCharacterPlanV18 } from "../production/multi-character-composer-v18.mjs";
import { evaluateVisualAcceptanceV18, V18_GATES } from "../qc/visual-acceptance-gate-v16.mjs";

test("V18 pose engine produces anatomically valid COCO-18 full-body walking & 90° profile", () => {
  const walk3d = buildPose3D("walking", { sex: "male", yawDeg: 18 });
  const walk2d = projectPoseToOpenPose(walk3d, { width: 832, height: 1216, camPos: [0, 0.96, 3.6], lookAt: [0, 0.92, 0], fovDeg: 35 });
  assert.equal(walk2d.keypoints.length, 18);
  assert.equal(validateOpenPoseSkeleton(walk2d, { requireFullBody: true }).ok, true);

  const prof3d = buildPose3D("standing", { sex: "male", yawDeg: 90 });
  const prof2d = projectPoseToOpenPose(prof3d, { width: 832, height: 1216, camPos: [0, 1.56, 1.15], lookAt: [0, 1.52, 0], fovDeg: 35, hideOccludedSideProfile: true, yawDeg: 90 });
  assert.equal(prof2d.keypoints[15], null); // occluded far left eye hidden on true right profile!
  assert.equal(prof2d.keypoints[17], null); // occluded far left ear hidden
  assert.equal(validateOpenPoseSkeleton(prof2d).ok, true);
});

test("V18 identity engine keeps NO InsightFace and flags overly strong frontal lock", () => {
  const paths = getPaths();
  const cbPath = resolveFirstExisting([
    path.join(paths.assetsDir, "character-bibles/v18/character_bible.json"),
    path.join(paths.fixturesDir, "bibles/v18/character_bible.json"),
  ]);
  const cb = JSON.parse(fs.readFileSync(cbPath, "utf8"));
  assert.deepEqual([...EXPERIMENTAL_IP_STRENGTHS_V18], [0.25, 0.40, 0.55]);
  assert.match(cb.commercialSafeConditioning, /NO InsightFace/);
  const okPlan = buildCharacterIdentityPlanV18({ character: cb.characters[0], shotType: "side_profile", overrideIpScale: 0.40 });
  assert.equal(okPlan.warnings.length, 0);
  const warnPlan = buildCharacterIdentityPlanV18({ character: cb.characters[0], shotType: "side_profile", overrideIpScale: 0.68 });
  assert.equal(warnPlan.warnings.length, 1);
});

test("V18 prompt compiler has 10 expressions, 7 lenses, and zero CLIP truncation", () => {
  assert.equal(Object.keys(EXPRESSION_PRESETS_V18).length, 10);
  assert.equal(Object.keys(CINEMATOGRAPHY_PRESETS_V18).length, 7);
  const p = compileSdxlPromptV18({
    identity: "65-year-old North Indian farmer man, grey moustache",
    pose: "walking mid-stride, full body visible",
    expression: "serious_conversation",
    wardrobe: "white handloom cotton kurta, cream dhoti, leather chappals",
    environment: "sunlit weathered brick Indian village lane",
    cameraPreset: "full_body_walking",
  });
  assert.equal(p.ok, true);
});

test("V18 two-character composer prevents overlapping regional masks", () => {
  const paths = getPaths();
  const cbPath = resolveFirstExisting([
    path.join(paths.assetsDir, "character-bibles/v18/character_bible.json"),
    path.join(paths.fixturesDir, "bibles/v18/character_bible.json"),
  ]);
  const cb = JSON.parse(fs.readFileSync(cbPath, "utf8"));
  const good = buildTwoCharacterPlanV18({ leftCharacter: cb.characters[0], rightCharacter: cb.characters[1] });
  assert.equal(good.ok, true);
  assert.ok(good.relativeHeightRatio > 1.0);
  const bad = buildTwoCharacterPlanV18({ leftCharacter: cb.characters[0], rightCharacter: cb.characters[1], leftBox: [0.2, 0.1, 0.6, 0.5], rightBox: [0.4, 0.1, 0.8, 0.5] });
  assert.equal(bad.ok, false);
});

test("V18 visual acceptance gate enforces 10 independent gates and blocks unapproved video", () => {
  assert.equal(V18_GATES.length, 10);
  const rej = evaluateVisualAcceptanceV18({ assetId: "v17_03", detectedDefects: ["wooden_or_plastic_body"], videoRequested: true });
  assert.equal(rej.status, "QUALITY_REJECTED");
  assert.equal(rej.videoGenerationPermitted, false);
  const pend = evaluateVisualAcceptanceV18({ assetId: "v18_01", gateStatuses: { identity_continuity: "VERIFIED", photographic_quality: "VERIFIED" }, humanApproved: false, videoRequested: true });
  assert.equal(pend.status, "HUMAN_APPROVAL_PENDING");
  assert.equal(pend.videoGenerationPermitted, false);
});
