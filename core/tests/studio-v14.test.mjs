import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { resolveApprovedVoiceRegistryPath } from "../audio/hindi-dialogue-director-v21.mjs";
import { countBillableChars, checkElevenLabsBudget } from "../audio/credit-guard-v14.mjs";
import { ANIMATION_CLIP_REGISTRY_V14, FREEMOCAP_EVALUATION, evaluateClipState } from "../production/animation-registry-v14.mjs";
import { evaluateFacialFrameV14 } from "../runtime/facial-acting-v14.js";
import { listEnvironmentsV14 } from "../assets/environment-library-v14.mjs";
import { buildEditorialCutPlan } from "../production/postprod-engine-v14.mjs";
import { routeProductionV14 } from "../production/universal-router-v14.mjs";
import { evaluateProductionReadinessV14 } from "../qc/production-gates-v14.mjs";
import { HYPERFRAMES_TEMPLATES_V14, renderHyperFramesTemplateHtml } from "../render/adapters/hyperframes-templates/index.mjs";
import { probeInstalledBackends } from "../render/adapters/multi-genre-adapters.mjs";

test("V14 credit guard counts spoken text AND inline [audio tags] & blocks silent edge fallback", () => {
  const c = countBillableChars("[warm] मीरा बेटा");
  assert.equal(c.spokenChars, 9);
  assert.equal(c.inlineTagChars, 7);
  assert.equal(c.rawBillableChars, 16);

  const denied = checkElevenLabsBudget({ requests: [{ text: "[warm] मीरा बेटा" }], approved: true, maxBillableChars: 12 });
  assert.equal(denied.ok, false);
  assert.ok(denied.blockers.some((b) => b.startsWith("budget_exceeded")));

  const noEdge = checkElevenLabsBudget({ requests: [{ text: "hello" }], approved: true, maxBillableChars: 20, fallbackEngine: "edge_tts" });
  assert.equal(noEdge.ok, false);
  assert.ok(noEdge.blockers.includes("silent_edge_tts_substitution_forbidden"));

  const regPath = resolveApprovedVoiceRegistryPath();
  assert.ok(regPath, "Voice registry or standalone fixture must exist");
  const reg = JSON.parse(fs.readFileSync(regPath, "utf8"));
  assert.equal(reg.approvalStatus, "HUMAN_LISTENING_APPROVED");
  assert.equal(reg.approvedProfiles.length, 4);
  assert.equal(reg.creditGuardPolicy.lastAuditionReportedCost, 316);
});

test("V14 body acting registry, FreeMoCap AGPL boundary, and stateless seeking", () => {
  assert.equal(FREEMOCAP_EVALUATION.license, "AGPL-3.0");
  assert.equal(FREEMOCAP_EVALUATION.integratedDirectly, false);
  assert.ok(Object.keys(ANIMATION_CLIP_REGISTRY_V14).length >= 12);

  const s1 = evaluateClipState({ clipId: "object_handoff", t: 0.5, handoffTime: 1.2, fromOwner: "father", toOwner: "daughter" });
  const s2 = evaluateClipState({ clipId: "object_handoff", t: 1.8, handoffTime: 1.2, fromOwner: "father", toOwner: "daughter" });
  const s1Again = evaluateClipState({ clipId: "object_handoff", t: 0.5, handoffTime: 1.2, fromOwner: "father", toOwner: "daughter" });
  assert.equal(s1.propOwner, "father");
  assert.equal(s2.propOwner, "daughter");
  assert.deepEqual(s1, s1Again);
});

test("V14 facial acting separates emotion from speech visemes deterministically", () => {
  const speaking = evaluateFacialFrameV14({ t: 0.8, fromEmotion: "neutral", toEmotion: "surprise", isSpeaking: true, visemeJawOpen: 0.65, visemeLipClosure: 1.0 });
  assert.equal(speaking.controls["mouth-open"], 0); // bilabial प/फ/ब/भ/म closes mouth even on surprise!
  assert.equal(speaking.controls["mouth-compression"], 1);
  assert.ok(speaking.controls["eyebrows-left-up"] > 0.5);
});

test("V14 18 environments, 13 HyperFrames templates, J/L cuts, router & honest readiness gates", () => {
  assert.equal(listEnvironmentsV14().length, 18);
  assert.equal(Object.keys(HYPERFRAMES_TEMPLATES_V14).length, 13);
  const html = renderHyperFramesTemplateHtml({ templateId: "festival_greeting_card" });
  assert.match(html, /Noto Sans Devanagari/);

  const cut = buildEditorialCutPlan({ shots: [{ id: "s1", durationSec: 4, renderer: "blender" }, { id: "s2", durationSec: 5, renderer: "threejs", cutType: "j_cut", jCutSec: 0.3 }], fps: 30 });
  assert.equal(cut.videoClips.length, 2);
  assert.equal(cut.audioClips[1].startSec, 3.7);

  const mathRoute = routeProductionV14({ genre: "mathematics", availableBackends: ["threejs", "hyperframes"] });
  assert.equal(mathRoute.ok, false);
  assert.deepEqual(mathRoute.missingRequired, ["manim"]);
  assert.equal(mathRoute.silentFallback, false);

  const qc = evaluateProductionReadinessV14({ verificationScope: "static_only" });
  assert.equal(qc.motionVerified, false);
  assert.equal(qc.subjectiveCertificationAllowed, false);
  assert.equal(qc.requiresHumanVisualReview, true);

  const whisperx = probeInstalledBackends().find((b) => b.id === "whisperx");
  assert.ok(whisperx, "whisperx backend entry must be registered");
  assert.equal(whisperx.status, "INSTALLED_NOT_MODEL_TESTED");
  assert.equal(typeof whisperx.presentOnDisk, "boolean");
});
