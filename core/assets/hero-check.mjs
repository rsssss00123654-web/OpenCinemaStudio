#!/usr/bin/env node
/**
 * explainer-video · core/assets/hero-check.mjs
 * Gate A/B validator for hero GLB assets, visual coverage manifests,
 * and audience-facing HTML (rejects leaked developer labels like SCULTA/CSG/PBR/UPGRADED).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const FORBIDDEN_AUDIENCE_TERMS = [
  /\bSCULTA\b/i,
  /\bCSG CUTAWAY\b/i,
  /\bPOLY HAVEN\b/i,
  /\bPBR\b/i,
  /\bUPGRADED\b/i,
  /\bMESHOPT\b/i,
  /\bTHEATRE\.JS\b/i,
  /\bDEBUG\b/i,
];

export function checkAudienceLabels(htmlPath) {
  const src = fs.readFileSync(htmlPath, "utf-8");
  // Inspect only string literals passed into drawing/caption/badge calls (ignore comments & imports)
  const drawCalls = src.match(/(?:drawText|drawCaveatBadge|drawLeaderCallout|drawBadge|fillText)\s*\(([^;]{0,320})\)/g) || [];
  const findings = [];
  for (const call of drawCalls) {
    for (const pat of FORBIDDEN_AUDIENCE_TERMS) {
      if (pat.test(call)) {
        findings.push({ pattern: String(pat), snippet: call.slice(0, 120) });
      }
    }
  }
  return { ok: findings.length === 0, checkedCalls: drawCalls.length, findings };
}

export function checkVisualCoverageManifest(manifestPath) {
  const data = JSON.parse(fs.readFileSync(manifestPath, "utf-8"));
  const entries = data.clauses || data.entries || [];
  const required = ["text", "start", "end", "subject", "object", "event", "cameraShot"];
  const missing = [];
  for (let i = 0; i < entries.length; i++) {
    for (const k of required) {
      if (entries[i][k] === undefined || entries[i][k] === null || entries[i][k] === "") {
        missing.push({ index: i, field: k });
      }
    }
  }
  return { ok: entries.length > 0 && missing.length === 0, clauseCount: entries.length, missing };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const htmlIdx = args.indexOf("--html");
  const covIdx = args.indexOf("--coverage");
  const result = { ok: true };
  if (htmlIdx >= 0 && args[htmlIdx + 1]) {
    result.labels = checkAudienceLabels(path.resolve(args[htmlIdx + 1]));
    if (!result.labels.ok) result.ok = false;
  }
  if (covIdx >= 0 && args[covIdx + 1]) {
    result.coverage = checkVisualCoverageManifest(path.resolve(args[covIdx + 1]));
    if (!result.coverage.ok) result.ok = false;
  }
  console.log(JSON.stringify(result, null, 2));
  process.exit(result.ok ? 0 : 1);
}
