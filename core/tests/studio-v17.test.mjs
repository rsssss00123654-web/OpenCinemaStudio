import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { buildSdxlPromptV17 } from "../production/prompt-manager-v17.mjs";

test("V17 dual-tokenizer prompt manager splits CLIP-L & OpenCLIP-G with zero truncation", () => {
  const p = buildSdxlPromptV17({
    identity: "65-year-old North Indian farmer man, grey moustache",
    pose: "seated calmly on woven jute charpai cot",
    wardrobe: "white handloom cotton kurta and cream dhoti",
    objects: "terracotta clay matka pots",
    environment: "weathered brick North Indian village courtyard",
    camera: "35mm documentary photograph",
    lighting: "warm golden morning sunlight",
  });
  assert.equal(p.ok, true);
  assert.equal(p.warnings.length, 0);
  assert.match(p.prompt, /charpai/);
  assert.match(p.prompt_2, /golden morning/);
});

test("V17 character & scene bibles reference verified V16 PNGs without InsightFace", () => {
  const cb = JSON.parse(fs.readFileSync("assets/character-bibles/v17/character_bible.json", "utf8"));
  assert.equal(cb.characters.length, 2);
  assert.match(cb.commercialSafeConditioning, /NO InsightFace/);
  assert.ok(cb.characters.every((c) => c.referenceSha256.length === 64 && fs.existsSync(c.referenceImage)));
  const sb = JSON.parse(fs.readFileSync("reports/v17_scene_bible.json", "utf8"));
  assert.ok(sb.anchors.props.some((x) => x.includes("charpai")));
  assert.equal(sb.referenceSha256.length, 64);
});
