import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { getPaths, resolveFirstExisting } from "../config/paths.mjs";
import { resolveCharacterPackageV23 } from "../production/character-dna-v23.mjs";
import { validateShotControlInputsV23, INTERACTION_OBJECTS_V23 } from "../production/scene-director-v23.mjs";
import { evaluateIndependentQaV23 } from "../qc/independent-visual-qa-v23.mjs";

test("V23 Character DNA separates CHARACTER_ID from WARDROBE_ID and blocks master overwrite", () => {
  const p = resolveCharacterPackageV23("raghav_dna");
  assert.equal(p.mutableMasterOverwriteAllowed, false);
  assert.equal(p.wardrobe.wardrobeId, "rural_kurta_dhoti_v1");
  const changed = resolveCharacterPackageV23("meera_dna", "modern_studio_casual_v1");
  assert.equal(changed.dna.character_id, "meera_dna");
  assert.equal(changed.wardrobe.wardrobeId, "modern_studio_casual_v1");
});

test("V23 Scene Director validates control inputs & supports generic objects beyond charpai", () => {
  assert.ok(INTERACTION_OBJECTS_V23.chair && INTERACTION_OBJECTS_V23.cup && INTERACTION_OBJECTS_V23.door);
  assert.equal(validateShotControlInputsV23({ shotSpec: { shotType: "OTS" }, width: 1216, height: 832 }).ok, false);
  assert.equal(validateShotControlInputsV23({ shotSpec: { shotType: "OTS", hasForegroundActor: true }, width: 1216, height: 832 }).ok, true);
  assert.equal(validateShotControlInputsV23({ shotSpec: { shotType: "FS" }, width: 832, height: 1216, masks: [{ id: "empty", coveragePct: 0 }] }).ok, false);
});

test("V23 Independent QA never auto-passes missing metrics and routes diagnosis-driven repairs", () => {
  const missing = evaluateIndependentQaV23({ shotId: "s1", metrics: { id: { status: "METRIC_UNAVAILABLE" } }, humanApproved: true });
  assert.equal(missing.status, "QA_UNAVAILABLE");
  assert.equal(missing.passDownstream, false);
  const swap = evaluateIndependentQaV23({ shotId: "s7", failureCodes: ["IDENTITY_SWAP"], attemptNumber: 3, maxRepairs: 2 });
  assert.equal(swap.status, "FAILED");
  assert.equal(swap.allowBackendFallback, true);
  assert.match(swap.repairPlan[0].action, /full_character_regions/);
  const paths = getPaths();
  const canonPath = resolveFirstExisting([
    path.join(paths.projectsDir, "studio-v23-benchmark/canonical_12_shots.json"),
    path.join(paths.fixturesDir, "canonical_12_shots.json"),
  ]);
  const canon = JSON.parse(fs.readFileSync(canonPath, "utf8"));
  assert.equal(canon.canonicalShots.length, 12);
});
