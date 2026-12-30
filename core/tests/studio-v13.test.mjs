import test from "node:test";
import assert from "node:assert/strict";
import { getModelCapabilities, filterSupportedPayload } from "../audio/elevenlabs-capabilities.mjs";
import { castSpeaker } from "../audio/voice-casting.mjs";
import { chunkSubtitleText, structureDialogueLine } from "../audio/dialogue-writer.mjs";
import { buildActingManifest, loadEmotionPresets } from "../audio/voice-acting-director.mjs";
import { checkWardrobeSuitability } from "../assets/indian-wardrobe-v13.mjs";
import { evaluateListenerReaction } from "../production/acting-director.mjs";
import { mixSixFacialLayers } from "../runtime/facial-layers-v13.js";
import { listGenresV13 } from "../production/genre-registry.mjs";
import { createFilmPlanV13 } from "../production/film-director-v13.mjs";
import { createStatelessTimeline } from "../production/editorial-timeline-v13.mjs";
import { listOptionalBackends } from "../render/adapters/multi-genre-adapters.mjs";
import { selectBackendV13 } from "../render/hybrid-router-v13.mjs";
import { checkVoicePerformance } from "../qc/voice-performance-gate.mjs";
import { checkCharacterAppearance } from "../qc/character-appearance-gate.mjs";
import { checkCulturalConsistency } from "../qc/cultural-consistency-gate.mjs";
import { checkSceneContinuityGate } from "../qc/scene-continuity-gate.mjs";
import { checkVisualStorytelling } from "../qc/visual-storytelling-gate.mjs";
import { checkAssetLicenses } from "../qc/asset-license-gate.mjs";

test("ElevenLabs V13 capability matrix, 18 presets & zero-tag-leak payload validation", () => {
  assert.equal(Object.keys(loadEmotionPresets()).length, 18);
  assert.equal(getModelCapabilities("eleven_v4").supportsAudioTags, true);
  assert.equal(getModelCapabilities("eleven_multilingual_v2").supportsAudioTags, false);

  // Unsupported model strips audio tags automatically so they are NEVER spoken aloud!
  const p = filterSupportedPayload({ modelId: "eleven_multilingual_v2", text: "[whispering] सुनो भाई", voiceSettings: { stability: 0.4, style: 0.2 } });
  assert.equal(p.text, "सुनो भाई");
  assert.equal(p.language_code, undefined);

  const p4 = filterSupportedPayload({ modelId: "eleven_v4", text: "[warm] मीरा बेटा", previousText: "[calm] नमस्ते", nextText: "आओ", voiceSettings: { stability: 0.34, style: 0.38, speed: 0.9 } });
  assert.match(p4.text, /^\[warm\]/);
  assert.equal(p4.previous_text, "नमस्ते");
  assert.equal(p4.language_code, "hi");

  const castF = castSpeaker({ role: "father" });
  assert.equal(castF.voiceId, "nPczCjzI2devNBz1zQrb"); // Brian preserved!
});

test("Spoken Hindi writer chunks long subtitles & builds dry-run acting manifest", () => {
  const chunks = chunkSubtitleText("मीरा बेटा... ये सिर्फ जमीन नहीं है। इसमें तेरी मां की यादें हैं। मैं इसे कैसे बेच देता?", 36);
  assert.ok(chunks.length >= 2 && chunks.every((c) => c.length <= 36));
  const ln = structureDialogueLine({ id: "l1", text: "बापू ये क्या है?", emotion: "confused_character" });
  assert.equal(ln.speaker_id, "alice");
  const m = buildActingManifest({
    lines: [
      { id: "l1", speaker_id: "brian", emotion: "emotional_father", text: "मीरा बेटा... ये सिर्फ जमीन नहीं है।", pause_after: 0.65 },
      { id: "l2", speaker_id: "alice", emotion: "confused_character", text: "लेकिन बापू आपने इसे बेचा क्यों नहीं?", pause_after: 0.45 },
    ],
  });
  assert.equal(m.dryRunOnly, true);
  assert.ok(m.requests.every((r) => r.liveCallExecuted === false));
  assert.equal(checkVoicePerformance(m).ok, true);
});

test("Stateless Editorial Timeline fixes V12 frame-zero leakage & exports OTIO JSON", () => {
  const tl = createStatelessTimeline({
    durationSec: 20, fps: 30,
    scenes: [
      { id: "opening_village", start: 0, end: 8, initialState: { pose: "standing" } },
      { id: "closing_charpai", start: 8, end: 20, initialState: { pose: "seated" } },
    ],
  });
  const det = tl.verifyDeterminism([0, 15, 19.8, 0, 4, 15, 0]);
  assert.equal(det.ok, true);
  assert.equal(det.frameZeroScene, "opening_village");
  assert.equal(tl.evaluateAt(0).state.pose, "standing");
  const otio = tl.exportOpenTimelineIO("V13Test");
  assert.equal(otio.OTIO_SCHEMA, "Timeline.1");
  assert.equal(otio.tracks.children[0].children.length, 2);
});

test("24 genres, listener reactions, 6-layer face mixer & multi-genre router", () => {
  assert.equal(listGenresV13().length, 24);
  const plan = createFilmPlanV13({ title: "Test", genre: "mythological", aspect: "16:9", cast: { arjun: { wardrobe: "dhoti_kurta" } } });
  assert.equal(plan.dryRunOnly, true);
  assert.equal(plan.continuity.ok, true);
  assert.ok(evaluateListenerReaction("surprise", 0.5).browDelta > 0.5);
  const face = mixSixFacialLayers({ emotion: { jawOpen: 0.6, eyeBlinkLeft: 0.1 }, viseme: { jawOpen: 0.8 }, eyelid: { eyeBlinkLeft: 0.9 } });
  assert.equal(face.eyeBlinkLeft, 0.9);
  assert.ok(face.jawOpen <= 1.0 && face.jawOpen > 0.8);
  assert.ok(listOptionalBackends().length >= 10);
  const r = selectBackendV13({ genre: "mathematics", available: ["threejs", "ffmpeg"] });
  assert.equal(r.backend, "threejs");
  assert.equal(r.silentFallback, false);
});

test("Six independent creative quality gates catch V12 failure modes explicitly", () => {
  const cult = checkCulturalConsistency({
    setting: "rural_india",
    cast: [
      { id: "father", wardrobeTags: ["tuxedo", "bow_tie"] },
      { id: "daughter", accessories: ["futuristic_sunglasses", "headphones"] },
    ],
  });
  assert.equal(cult.ok, false);
  assert.equal(cult.issues.length, 4);

  assert.equal(checkWardrobeSuitability({ wardrobeId: "dhoti_kurta", setting: "rural_india" }).ok, true);
  assert.equal(checkWardrobeSuitability({ wardrobeId: "saree", setting: "rural_india" }).ok, true);
  assert.equal(checkWardrobeSuitability({ wardrobeId: "mythic_armour", setting: "mythology" }).ok, false);
  assert.equal(checkCharacterAppearance([{ id: "a", artStyle: "realistic" }, { id: "b", artStyle: "cartoon" }]).ok, false);
  assert.equal(checkCharacterAppearance([{ id: "m", obscuresEyes: true, emotionCritical: true }]).ok, false);
  assert.equal(checkSceneContinuityGate({ shots: [{ id: "1", axisSide: 1 }, { id: "2", axisSide: -1 }] }).ok, false);
  assert.equal(checkVisualStorytelling({ shots: [{}, {}, {}, {}], captions: [{ id: "c1", text: "a".repeat(80) }] }).warnings.length, 2);
  assert.equal(checkAssetLicenses({ assets: [{ name: "rpm", license: "RPM", redistributionAllowed: false }], publicExport: true }).ok, false);
});
