#!/usr/bin/env node
/**
 * Universal Hybrid AI Studio V24.4 — Bounded Resumable Legacy Readcheck Runner
 * Isolates slow/failing styles instead of aborting all 133 checks on the first timeout.
 * Reports passed, failed, timed_out, and untested styles separately with per-style timings.
 */
import fs from "node:fs";
import path from "node:path";
import { launchHeadlessBrowser } from "./browser.mjs";
import { runReadcheck } from "./readcheck.mjs";
import { REPO_ROOT } from "./server.mjs";

const args = process.argv.slice(2);
const outIdx = args.indexOf("--out");
const OUT = outIdx >= 0 ? args[outIdx + 1] : path.join(REPO_ROOT, "reports/v24_4_legacy_readcheck_report.json");
const limIdx = args.indexOf("--limit");
const LIMIT = limIdx >= 0 ? Number(args[limIdx + 1]) : 999;
const tIdx = args.indexOf("--timeout-ms");
const TIMEOUT_MS = tIdx >= 0 ? Number(args[tIdx + 1]) : 22000;
const RESUME = args.includes("--resume");
const SAMPLES = 4; // Lightweight regression smoke check (fast, representative!)

process.env.EXPLAINER_READY_TIMEOUT_MS = String(TIMEOUT_MS);

const stylesDir = path.join(REPO_ROOT, "styles");
const allStyles = fs.readdirSync(stylesDir)
  .filter((d) => fs.statSync(path.join(stylesDir, d)).isDirectory() && fs.existsSync(path.join(stylesDir, d, "demo/index.html")))
  .sort();

let report = {
  schemaVersion: "24.4.0",
  startedAt: new Date().toISOString(),
  timeoutMs: TIMEOUT_MS,
  samplesPerAspect: SAMPLES,
  totalStyles: allStyles.length,
  results: {},
};
if (RESUME && fs.existsSync(OUT)) {
  report = JSON.parse(fs.readFileSync(OUT, "utf-8"));
}

const pending = allStyles.filter((s) => !(s in report.results)).slice(0, LIMIT);
console.log(`[READCHECK-BATCH] total=${allStyles.length} alreadyDone=${Object.keys(report.results).length} running=${pending.length} timeoutMs=${TIMEOUT_MS}`);

const browser = await launchHeadlessBrowser();
try {
  for (const style of pending) {
    const t0 = Date.now();
    try {
      const rep = await Promise.race([
        runReadcheck({ target: style, aspects: ["16:9", "9:16"], samples: SAMPLES, browserInstance: browser }),
        new Promise((_, rej) => setTimeout(() => rej(new Error(`BATCH_TIMEOUT_${TIMEOUT_MS * 2}ms`)), TIMEOUT_MS * 2 + 5000)),
      ]);
      const dt = Date.now() - t0;
      const issues = Object.entries(rep.aspects).flatMap(([a, v]) => v.issues.map((m) => `${a}: ${m}`));
      report.results[style] = { status: rep.passed ? "passed" : "failed", durationMs: dt, issues: issues.slice(0, 6) };
      console.log(`[${rep.passed ? "PASS" : "FAIL"}] ${style} (${dt}ms)${issues.length ? " — " + issues[0] : ""}`);
    } catch (err) {
      const dt = Date.now() - t0;
      const isTimeout = /timeout|BATCH_TIMEOUT/i.test(err.message);
      report.results[style] = { status: isTimeout ? "timed_out" : "failed", durationMs: dt, error: err.message.slice(0, 180) };
      console.log(`[${isTimeout ? "TIME" : "ERR "}] ${style} (${dt}ms) — ${err.message.slice(0, 90)}`);
    }
    // Persist checkpoint after EVERY style so interrupted runs resume cleanly!
    const vals = Object.values(report.results);
    report.summary = {
      passed: vals.filter((v) => v.status === "passed").length,
      failed: vals.filter((v) => v.status === "failed").length,
      timedOut: vals.filter((v) => v.status === "timed_out").length,
      untested: allStyles.length - vals.length,
    };
    report.updatedAt = new Date().toISOString();
    fs.mkdirSync(path.dirname(path.resolve(OUT)), { recursive: true });
    fs.writeFileSync(OUT, JSON.stringify(report, null, 2));
  }
} finally {
  await browser.close();
}
console.log("[SUMMARY]", JSON.stringify(report.summary));
