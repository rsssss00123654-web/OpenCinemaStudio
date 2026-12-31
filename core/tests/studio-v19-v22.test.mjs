import test from "node:test";
import assert from "node:assert/strict";
import { getPropV19 } from "../production/prop-registry-v19.mjs";
import { buildCourtyardSceneBibleV19, validateDialogueAxis } from "../production/scene-continuity-v19.mjs";
import { routeMotionShotV20, createMotionJobRequestV20, MOTION_PROFILES_V20 } from "../render/generative/motion-adapter-v20.mjs";
import { normalizeHindiNumeralsForSpeech, buildAudioPerformanceTimelineV21, loadApprovedVoiceRegistryV21 } from "../audio/hindi-dialogue-director-v21.mjs";
import { planLipsyncShotV21 } from "../render/generative/lipsync-adapter-v21.mjs";
import { runStudioV22, EXTENDED_GENRES_V22, UNIFIED_COMMANDS_V22 } from "../studio-v22.mjs";
import fs from "node:fs";
import path from "node:path";
import { getPaths, resolveFirstExisting } from "../config/paths.mjs";

test("V19 prop registry & 180-degree dialogue axis validator work cleanly", () => {
  const c = getPropV19("charpai");
  assert.equal(c.photogrammetricReconstruction, false);
  const sb = buildCourtyardSceneBibleV19();
  assert.equal(validateDialogueAxis(sb, sb.shotReverseShotPlan[2]).ok, true);
  assert.equal(validateDialogueAxis(sb, { shotId: "bad", cameraSide: "north_behind_axis" }).ok, false);
});

test("V20 motion adapter blocks live I2V, rejects unsupported end-frame, and routes deterministically", () => {
  assert.deepEqual(Object.keys(MOTION_PROFILES_V20), ["FAST", "BALANCED", "CINEMATIC"]);
  assert.equal(routeMotionShotV20({ shotType: "diagram" }).engine, "threejs_or_motion_canvas");
  assert.equal(routeMotionShotV20({ shotType: "human_walking" }).engine, "ltx_video_2b_distilled");
  const blocked = createMotionJobRequestV20({ backendId: "ltx_video_2b_distilled", startImagePath: "a.png", explicitHumanApproval: false });
  assert.equal(blocked.ok, false);
  const unsupported = createMotionJobRequestV20({ backendId: "wan_2_2_ti2v_5b", startImagePath: "a.png", endImagePath: "b.png" });
  assert.equal(unsupported.ok, false);
  assert.match(unsupported.error, /end_frame_conditioning_unsupported/);
});

test("V21 Hindi voice director preserves 4 approved voices and flags CTC alignment honestly", () => {
  const reg = loadApprovedVoiceRegistryV21();
  assert.equal(reg.approvedProfiles.length, 4);
  assert.match(normalizeHindiNumeralsForSpeech("मेरे पास 2 गाय और 5 खेत हैं"), /दो.*पांच/);
  const paths = getPaths();
  const alignPath = resolveFirstExisting([
    path.join(paths.projectsDir, "studio-v13-audition/out/a01_father_alignment.json"),
    path.join(paths.fixturesDir, "a01_alignment_sample.json"),
  ]);
  const align = JSON.parse(fs.readFileSync(alignPath, "utf8"));
  const tl = buildAudioPerformanceTimelineV21({ alignment: align, speakerId: "raghav", emotion: "emotional_restraint" });
  assert.equal(tl.phonemeVerified, false);
  assert.equal(tl.audioTimingSourceOfTruth, true);
  assert.ok(tl.cueCount > 0);
});

test("V21 lip-sync adapter blocks video synthesis and warns on steep profile angle", () => {
  const res = planLipsyncShotV21({ backendId: "musetalk_1_5", headYawDeg: 85, listenerBox: [0.1, 0.1, 0.3, 0.4] });
  assert.equal(res.ok, false);
  assert.equal(res.preserveListenerMouth, true);
  assert.ok(res.warnings.includes("profile_angle_exceeds_optimal_range"));
});

test("V22 unified studio CLI exposes all 11 commands and blocks unapproved render/export", () => {
  assert.equal(UNIFIED_COMMANDS_V22.length, 11);
  assert.ok(Object.keys(EXTENDED_GENRES_V22).length >= 30);
  assert.equal(runStudioV22(["storyboard"]).ok, true);
  assert.equal(runStudioV22(["render"]).ok, false);
  assert.equal(runStudioV22(["export"]).ok, false);
  assert.equal(runStudioV22(["approve"]).status, "HUMAN_APPROVAL_PENDING");
  assert.equal(runStudioV22(["qc"]).status, "STATIC_ONLY_VERIFIED");
});
