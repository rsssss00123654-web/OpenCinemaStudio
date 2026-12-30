#!/usr/bin/env node
/**
 * Universal Hybrid AI Studio V24.1 — Incremental Shot-Level Production CLI
 * Usage:
 *   node core/production/v24-1-cli.mjs qc --file <mp4>
 *   node core/production/v24-1-cli.mjs validate-claims --file <claims.json>
 *   node core/production/v24-1-cli.mjs plan --prev <prev.json> --next <next.json> [--mode overlays_only|vo_only]
 *   node core/production/v24-1-cli.mjs cache-stats --cache-dir <dir>
 */
import fs from "node:fs";
import path from "node:path";
import { runQcV2 } from "../qc/qc-v2-v24-1.mjs";
import { validateScientificClaims } from "../qc/scientific-validator-v24-1.mjs";
import { planIncrementalBuild } from "./visual-director-v24-1.mjs";
import { ContentCacheV241 } from "../cache/content-cache-v24-1.mjs";

const [, , cmd, ...rest] = process.argv;
const getOpt = (flag, fallback = null) => {
  const i = rest.indexOf(flag);
  return i >= 0 && rest[i + 1] ? rest[i + 1] : fallback;
};

if (cmd === "qc") {
  const file = getOpt("--file");
  const res = runQcV2(file, {
    expectedWidth: Number(getOpt("--width", "1080")),
    expectedHeight: Number(getOpt("--height", "1920")),
    expectedFps: Number(getOpt("--fps", "30")),
    expectedDuration: getOpt("--duration") ? Number(getOpt("--duration")) : null,
  });
  console.log(JSON.stringify(res, null, 2));
  process.exit(res.objectivePass ? 0 : 1);
} else if (cmd === "validate-claims") {
  const file = getOpt("--file");
  const claims = JSON.parse(fs.readFileSync(path.resolve(file), "utf8"));
  const res = validateScientificClaims(Array.isArray(claims) ? claims : claims.claims || []);
  console.log(JSON.stringify(res, null, 2));
  process.exit(res.ok ? 0 : 1);
} else if (cmd === "plan") {
  const prev = JSON.parse(fs.readFileSync(path.resolve(getOpt("--prev")), "utf8"));
  const next = JSON.parse(fs.readFileSync(path.resolve(getOpt("--next")), "utf8"));
  const files = new Map();
  for (const s of next.shots || next) {
    if (s.outputPath) files.set(s.id, s.outputPath);
  }
  const plan = planIncrementalBuild(prev.shots || prev, next.shots || next, {
    existingFiles: files,
    forceMode: getOpt("--mode"),
  });
  console.log(JSON.stringify(plan, null, 2));
} else if (cmd === "cache-stats") {
  const cache = new ContentCacheV241(getOpt("--cache-dir", "."));
  console.log(JSON.stringify(cache.stats(), null, 2));
} else {
  console.log("V24.1 CLI commands: qc | validate-claims | plan | cache-stats");
  process.exit(cmd ? 1 : 0);
}
