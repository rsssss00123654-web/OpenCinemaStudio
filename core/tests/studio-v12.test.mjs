import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { getPaths, resolveFirstExisting } from "../config/paths.mjs";
import { listV12Environments, LIGHTING_MOODS_V12 } from "../assets/environment-library-v12.mjs";
import { buildProductionTimelineFromScript } from "../production/cinematic-director-v12.mjs";
import { FINGER_PRESETS } from "../runtime/skeletal-ik-v12.js";

test("V12 Environment library covers all 8 required Hindi storytelling environments + moods", () => {
  const envs = listV12Environments();
  assert.equal(envs.length, 8);
  const ids = envs.map((e) => e.id);
  for (const k of ["indian_village", "modern_city", "home_office", "forest_mountains", "ancient_palace", "mythic_battlefield", "school", "courtroom"]) {
    assert.ok(ids.includes(k), `Missing environment: ${k}`);
  }
  assert.ok(LIGHTING_MOODS_V12.golden_hour && LIGHTING_MOODS_V12.epic_battle && LIGHTING_MOODS_V12.courtroom_soft);
});

test("V12 Cinematic Director converts a script into a complete synced timeline", () => {
  const tl = buildProductionTimelineFromScript({
    title: "गाँव का कागज़",
    genre: "emotional_story",
    environmentId: "indian_village",
    aspect: "16:9",
    cast: [{ id: "raghu" }, { id: "meera" }],
    lines: [
      { id: "l1", speaker: "meera", text: "बापू!", emotion: "nostalgic", durationSec: 3.0, action: "walk_enter" },
      { id: "l2", speaker: "raghu", text: "बेटी, ये कागज़ ले।", emotion: "warm", durationSec: 3.5, prop: "document" },
    ],
  });
  assert.equal(tl.schemaVersion, "12.0.0");
  assert.ok(tl.shots.length >= 4);
  assert.ok(tl.totalDurationSec > 8);
  assert.ok(tl.audioCues.some((c) => c.id === "paper_rustle"));
  assert.ok(tl.audioCues.some((c) => c.id === "footsteps_dirt"));
});

test("V12 Finger presets expose all 5 fingers for natural object grip", () => {
  for (const p of ["open", "relaxed", "pinch_hold", "grip", "point", "fist"]) {
    assert.ok(FINGER_PRESETS[p]);
    for (const f of ["thumb", "index", "middle", "ring", "pinky"]) {
      assert.equal(typeof FINGER_PRESETS[p][f], "number");
    }
  }
});

test("V12 Village film assets and audio master mix exist cleanly", () => {
  const paths = getPaths();
  const base = resolveFirstExisting([
    path.join(paths.projectsDir, "indian-village-doc-v12"),
    path.join(paths.fixturesDir, "v12-village"),
  ]);
  assert.ok(base, "V12 project dir or standalone fixture must exist");
  assert.ok(fs.existsSync(path.join(base, "index.html")));
  assert.ok(fs.existsSync(path.join(base, "village_set.js")));
  assert.ok(fs.existsSync(path.join(base, "master_mix.wav")) || fs.existsSync(path.join(base, "audio/master_mix.wav")));
  assert.ok(fs.existsSync(path.join(base, "timeline.json")) || fs.existsSync(path.join(base, "audio/timeline.json")));
});
