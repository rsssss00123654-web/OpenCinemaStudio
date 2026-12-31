import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { probeBlenderCapabilities } from "../render/blender/blender-client.mjs";
import { listCharacterRegistry, checkAnimationLicenseCompatibility } from "../assets/character-registry.mjs";
import { validateCharacterAsset, validateCastConsistency } from "../assets/character-validator.mjs";
import { listEnvironmentTemplates } from "../assets/environment-templates.mjs";
import { composeFacialTargets, computeBlinkWeight } from "../runtime/facial-animation-v10.js";
import { evaluateEmotionAt } from "../runtime/emotion-director.js";
import { evaluateGaze } from "../runtime/gaze-controller.js";
import { solveTwoBoneIK } from "../runtime/ik-system.js";
import { smoothLandmarkTrack, clampJointEuler, convertMediaPipePoint } from "../runtime/mocap-retarget.js";
import { evaluatePassPaper, INTERACTION_TEMPLATES } from "../runtime/prop-interaction.js";
import { evaluateIdleMotion, evaluateWalkCycle, evaluateConversationalGesture } from "../runtime/motion-director-v10.js";
import { buildDialogueShotPreset, analyzePortraitFraming } from "../runtime/camera-director.js";
import { validateLipSyncCues } from "../audio/lipsync-validator.mjs";
import { checkGenerativeFeasibility } from "../render/generative/model-registry.mjs";
import { validateGenerativeShot } from "../render/generative/workflow-validator.mjs";
import { planGenerativeShot } from "../render/generative/generative-shot-runner.mjs";
import { routeShotList } from "../production/shot-router.mjs";
import { buildHybridProductionPlan } from "../render/hybrid-renderer.mjs";
import { validateSemanticCoverage } from "../qc/semantic-coverage.mjs";
import { scoreV10Rubric } from "../qc/character-quality-gate.mjs";
import { validatePropInteraction } from "../qc/interaction-validator.mjs";
import { resolveGpuProfile } from "../render/gpu-profiles.mjs";

test("Blender 4.5 LTS isolated runtime probe detects Python/NumPy/glTF/Rigify/MPFB2", () => {
  const caps = probeBlenderCapabilities();
  assert.equal(caps.ok, true);
  assert.match(caps.blender, /4\.5/);
  assert.ok(caps.numpy);
  assert.equal(caps.gltf[1], true);
  assert.equal(caps.rigify[1], true);
  assert.equal(caps.mpfb[1], true);
});

test("Character registry & validator enforce RPM non-redistribution & animation compatibility", () => {
  const realReg = listCharacterRegistry();
  assert.equal(realReg.presets.length, 6);
  // Test presence detection cleanly against isolated synthetic glTF stubs (no private rigs needed)
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ocs-char-reg-"));
  try {
    const charDir = path.join(tmp, "assets/cache/characters");
    fs.mkdirSync(charDir, { recursive: true });
    const stubGlb = Buffer.alloc(1280, 0);
    Buffer.from("glTF\x02\x00\x00\x00").copy(stubGlb, 0);
    stubGlb.writeUInt32LE(1280, 8);
    fs.writeFileSync(path.join(charDir, "rpm_male.glb"), stubGlb);
    fs.writeFileSync(path.join(charDir, "michelle.glb"), stubGlb);
    const reg = listCharacterRegistry(tmp);
    assert.ok(reg.rigs.some((r) => r.id === "rpm_male" && r.present && r.sizeBytes >= 1024));
    assert.ok(reg.rigs.some((r) => r.id === "michelle" && r.present && r.sizeBytes >= 1024));
    assert.equal(reg.rigs.find((r) => r.id === "xbot").present, false);

    assert.equal(checkAnimationLicenseCompatibility("rpm_male", "rpm_male_mocap").ok, true);
    assert.equal(checkAnimationLicenseCompatibility("michelle", "rpm_male_mocap").ok, false);

    const pubFail = validateCharacterAsset({ id: "hus", rigId: "rpm_male", publicExport: true }, tmp);
    assert.equal(pubFail.ok, false);
    assert.ok(pubFail.issues.some((x) => x.includes("redistribution_forbidden")));

    const castWarn = validateCastConsistency([
      { id: "h", rigId: "rpm_male", animPackId: "rpm_male_mocap" },
      { id: "f", rigId: "rpm_male", animPackId: "rpm_male_mocap" },
    ], tmp);
    assert.equal(castWarn.ok, true);
    assert.ok(castWarn.warnings.some((w) => w.includes("duplicate_base_mesh")));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("Environment templates cover all 10 required environments", () => {
  const envs = listEnvironmentTemplates();
  assert.equal(envs.length, 10);
  const ids = envs.map((e) => e.id);
  for (const req of ["indian_living_room", "indian_kitchen", "bedroom", "office", "indian_street", "vegetable_market", "restaurant", "cinematic_studio", "scientific_laboratory", "industrial_environment"]) {
    assert.ok(ids.includes(req));
  }
});

test("Facial animation, emotion blending & gaze are deterministic and bounded", () => {
  const emo = evaluateEmotionAt([{ t: 0, emotion: "neutral" }, { t: 1, emotion: "surprise", blendSec: 0.4 }], 1.2);
  assert.equal(emo.primary, "surprise");
  assert.ok(emo.weights.browInnerUp > 0.3);

  const g1 = evaluateGaze({ headPos: [0, 1.5, 0], targetPos: [0.4, 1.5, 2], t: 1.5, seed: 9 });
  const g2 = evaluateGaze({ headPos: [0, 1.5, 0], targetPos: [0.4, 1.5, 2], t: 1.5, seed: 9 });
  assert.deepEqual(g1, g2);

  const blink = computeBlinkWeight(0.08, 0);
  assert.ok(blink >= 0 && blink <= 1);
  const targets = composeFacialTargets(1.2, { viseme: "D", emotionWeights: emo.weights, eyeX: g1.eyeX, eyeY: g1.eyeY });
  assert.ok(targets.mouthOpen > 0.5 && targets.mouthOpen <= 1);
  assert.ok(targets.jawOpen <= 1);
});

test("IK, motion director, mocap retargeting & pass_paper prop handoff", () => {
  const ik = solveTwoBoneIK({ root: [0, 1.4, 0], target: [0.22, 1.2, 0.30] });
  assert.ok(ik.reached);
  assert.ok(ik.clampedDist > 0);

  const sm = smoothLandmarkTrack([{ t: 0, v: [0, 0, 0] }, { t: 0.033, v: [0.1, 0, 0] }, { t: 0.066, v: [0.02, 0, 0] }]);
  assert.equal(sm.length, 3);
  assert.deepEqual(clampJointEuler([9, -9, 0]), [1.4, -1.5, 0]);
  assert.deepEqual(convertMediaPipePoint({ x: 0.5, y: 1.0, z: 0 }), [0, 0, 0]);

  assert.equal(INTERACTION_TEMPLATES.length, 9);
  const frames = [];
  for (let i = 0; i <= 20; i++) {
    const t = i * 0.3;
    const p = evaluatePassPaper(t, { start: 0, end: 6 });
    frames.push({ t, owner: p.owner, contactGapMeters: p.contactGapMeters, footY: 0 });
  }
  const iv = validatePropInteraction(frames);
  assert.equal(iv.ok, true, JSON.stringify(iv));
  assert.equal(iv.sawBothContact, true);

  assert.equal(evaluateIdleMotion(1.0).footLocked, true);
  assert.ok(evaluateWalkCycle(0.5).hipsBob >= 0);
  assert.ok(evaluateConversationalGesture(1.0, { speaking: true }).rightHandLift >= 0);
});

test("Camera director V10 shot grammar & 9:16 warnings", () => {
  const shot = buildDialogueShotPreset("two_shot", { isPortrait: true });
  assert.equal(shot.axisSide, 1);
  const warn = analyzePortraitFraming({
    faceBoxes: [{ id: "h", x0: 4, y0: 950, x1: 300, y1: 1600 }],
    shotSequence: [{ id: "a", shotType: "medium", axisSide: 1 }, { id: "b", shotType: "medium", axisSide: -1 }],
  });
  assert.equal(warn.ok, false);
  const codes = warn.warnings.map((w) => w.code);
  assert.ok(codes.includes("face_clipping"));
  assert.ok(codes.includes("caption_overlap"));
  assert.ok(codes.includes("excessive_headroom"));
  assert.ok(codes.includes("repetitive_angle"));
  assert.ok(codes.includes("line_180_crossed"));
});

test("Lip-sync validator, generative guardrails, hybrid router & semantic QC", async () => {
  const lv = validateLipSyncCues({ duration: 1.0, mouthCues: [{ start: 0, end: 0.2, value: "X" }, { start: 0.2, end: 0.5, value: "A" }, { start: 0.5, end: 1.0, value: "D" }] });
  assert.equal(lv.ok, true);
  assert.equal(lv.bilabialCount, 1);

  assert.equal(checkGenerativeFeasibility("wan2.1-t2v-1.3b", { vramGb: 15, ramGb: 16 }).ok, true);
  assert.equal(checkGenerativeFeasibility("hunyuan-video-13b", { vramGb: 15, ramGb: 16 }).ok, false);
  assert.equal(validateGenerativeShot({ id: "s1", durationSec: 8, prompt: "cinematic street" }).ok, false);
  const plan = await planGenerativeShot({ id: "s1", durationSec: 4, prompt: "cinematic rainy street" });
  assert.equal(plan.mode, "dry_run_blocked");

  const routed = routeShotList([{ id: "d1", type: "diagram" }, { id: "h1", type: "cinematic_hero_character" }], { blender: { ok: true, hasCuda: false }, generative: { installed: false } });
  assert.equal(routed.decisions[0].renderer, "threejs");
  assert.equal(routed.decisions[1].renderer, "threejs");

  const hyb = buildHybridProductionPlan([{ id: "s1", type: "diagram", start: 0, end: 4 }], { includeBlenderProbe: false });
  assert.equal(hyb.ok, true);

  const sem = validateSemanticCoverage({
    clauses: [{ id: "c1", start: 0, end: 2, requiredConcepts: ["shopping_list"] }],
    visualEvents: [{ start: 0.2, end: 2.0, concepts: ["shopping_list"] }],
  });
  assert.equal(sem.ok, true);

  const rub = scoreV10Rubric({ characterAppearance: 11, facialExpression: 6 });
  assert.equal(rub.maxTotal, 100);
  assert.equal(rub.isSubjective, true);

  for (const p of ["cpu-safe", "gpu-fast", "gpu-cinematic", "character-cinematic", "blender-eevee", "blender-cycles", "hybrid-cinematic"]) {
    assert.ok(resolveGpuProfile(p), `Missing profile ${p}`);
  }
});
