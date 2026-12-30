import test from "node:test";
import assert from "node:assert/strict";
import {
  GENRE_TEMPLATES,
  compileShotPromptsV243,
  buildDocumentaryBlueprintV243,
} from "../production/prompt-intelligence-v24-3.mjs";
import { evaluatePromptQualityV243, validatePromptPlanV243 } from "../qc/prompt-quality-gate-v24-3.mjs";

test("V24.3 PromptQualityGate rejects weak/vague prompt and approves precise submarine cable shot", () => {
  const weak = compileShotPromptsV243({
    id: "bad_cable",
    start: 0,
    end: 4,
    engine: "flux2+ltx",
    subject: "cable",
    environment: "sea",
    cameraAngle: "cam",
    lighting: "good",
    motionInstruction: "move",
  });
  const weakRes = evaluatePromptQualityV243(weak);
  assert.equal(weakRes.approved, false);
  assert.ok(weakRes.blockers.length >= 2);

  const strong = compileShotPromptsV243({
    id: "good_cable",
    start: 14,
    end: 19,
    engine: "flux2+ltx",
    narrativeIntent: "Reveal real submarine cable resting on seabed",
    subject: "thick submarine fiber-optic telecommunications cable with black polyethylene jacket",
    environment: "uneven dark deep-ocean sandy seabed with fine sediment and marine snow particles",
    visualAction: "resting naturally across gentle seabed contours",
    cameraAngle: "low wide-angle underwater ROV documentary framing",
    cameraMovement: "slow stabilized forward tracking parallel to the cable",
    lens: "24mm underwater cinema housing lens",
    composition: "leading line diagonal into deep blue darkness",
    lighting: "directional cool ROV LED floodlight illuminating foreground sediment with rapid water attenuation",
    materials: ["matte black polyethylene cable jacket", "wet volcanic sand", "suspended silt"],
    atmosphere: "blue-green underwater turbidity fading naturally into abyssal darkness",
    motionInstruction: "Slow stabilized forward camera movement parallel to the cable, subtle suspended-particle drift, stable cable geometry, consistent seabed, no sudden camera rotation or object deformation",
  });
  const strongRes = evaluatePromptQualityV243(strong);
  assert.equal(strongRes.approved, true, JSON.stringify(strongRes));
  assert.equal(strong.enginePayloads.flux2.usesSeparateNegativePrompt, false);
  assert.equal(strong.enginePayloads.ltx.usesSeparateNegativePrompt, true);
});

test("V24.3 enforces strict engine separation for Three.js shots", () => {
  const s3d = compileShotPromptsV243({
    id: "cable_cutaway",
    start: 19,
    end: 25,
    engine: "threejs",
    subject: "concentric submarine fiber-optic cable cutaway assembly",
    environment: "dark photographic studio cyclorama",
    cameraAngle: "tight 3/4 macro cutaway angle",
    cameraMovement: "slow_orbit_reveal",
    lighting: "dark_tech_docu",
    cameraFrom: [0, 2.2, 7.5],
    cameraTo: [1.8, 1.5, 6.2],
  });
  assert.equal(s3d.enginePayloads.flux2, undefined);
  assert.equal(s3d.enginePayloads.ltx, undefined);
  assert.ok(s3d.enginePayloads.threejs.cameraTrack);
  assert.equal(evaluatePromptQualityV243(s3d).approved, true);
});

test("V24.3 Universal Prompt Compiler supports all 7 required non-tech genres", () => {
  const requiredGenres = [
    "historical_documentary",
    "science_explainer",
    "product_advertisement",
    "educational_video",
    "emotional_short_film",
    "village_story",
    "travel_documentary",
  ];
  for (const g of requiredGenres) {
    assert.ok(GENRE_TEMPLATES[g], `Missing genre template: ${g}`);
    const bp = buildDocumentaryBlueprintV243({
      topic: `Sample ${g}`,
      genre: g,
      shots: [{
        id: `${g}_s1`,
        start: 0,
        end: 5,
        engine: "threejs",
        subject: `Primary subject for ${g}`,
        environment: `Authentic grounded environment for ${g}`,
        cameraAngle: "medium eye-level documentary framing",
        cameraMovement: "slow_dolly",
        lighting: GENRE_TEMPLATES[g].lighting,
      }],
    });
    const val = validatePromptPlanV243(bp.shotBreakdown);
    assert.equal(val.ok, true, `Genre failed validation: ${g} -> ${JSON.stringify(val)}`);
  }
});
