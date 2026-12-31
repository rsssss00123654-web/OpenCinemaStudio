import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { getPaths, resolveFirstExisting } from "../config/paths.mjs";
import { evaluateVisualAcceptanceV16 } from "../qc/visual-acceptance-gate-v16.mjs";
import { createCharacterBibleEntry, createShotSpecV16 } from "../production/image-first-pipeline-v16.mjs";

test("V16 visual acceptance gate rejects procedural human defects and blocks video until human approval", () => {
  const v15Rej = evaluateVisualAcceptanceV16({
    assetId: "v15_mid_indian_male",
    generationSource: "mpfb2_procedural",
    detectedDefects: ["plastic_skin_realism_requested", "floating_footwear"],
    humanRejected: true,
    videoRequested: true,
  });
  assert.equal(v15Rej.status, "VISUAL QUALITY REJECTED");
  assert.equal(v15Rej.videoGenerationPermitted, false);

  const pending = evaluateVisualAcceptanceV16({ assetId: "sdxl_portrait_draft", videoRequested: true });
  assert.equal(pending.status, "HUMAN VISUAL APPROVAL REQUIRED");
  assert.equal(pending.videoGenerationPermitted, false);

  const ok = evaluateVisualAcceptanceV16({ assetId: "sdxl_portrait_approved", humanApproved: true });
  assert.equal(ok.status, "VERIFIED");
  assert.equal(ok.videoGenerationPermitted, true);
});

test("V16 character bible enforces non-commercial InsightFace warning and shot spec tracks I2V gate", () => {
  const ch = createCharacterBibleEntry({ id: "raju_v16", name: "Raju", age: 54, gender: "male", faceShape: "oval", skinTone: "warm_wheatish", hair: "salt_and_pepper_short", eyes: "dark_brown", build: "average", wardrobe: "cotton_ivory_kurta_dhoti", personality: "warm_emotional", approvedVoiceId: "nPczCjzI2devNBz1zQrb" });
  assert.equal(ch.insightFaceAllowedForCommercial, false);
  assert.equal(ch.humanVisualApproved, false);

  const shot = createShotSpecV16({ shotId: "s01", subject: "Raju", action: "looks out over courtyard", characterRefs: [ch.id], environmentRef: "indian_village_courtyard" });
  assert.equal(shot.approvedForI2V, false);
  assert.ok(shot.negativeConstraints.includes("floating shoes"));
  const paths = getPaths();
  const sampleImg = resolveFirstExisting([
    path.join(paths.projectsDir, "studio-v16-stills/v16_shoes02_walk_fixed.png"),
    path.join(paths.fixturesDir, "synthetic_title_1280x720.png"),
  ]);
  assert.ok(sampleImg && fs.existsSync(sampleImg), "V16 sample PNG or standalone fixture must exist");
});
