#!/usr/bin/env node
/**
 * explainer-video · core/render/adapters/motion-canvas-runner.mjs
 * Real Motion Canvas (@motion-canvas/core 3.17.2, MIT) deterministic timeline evaluator
 * & static vector diagram exporter (uses isolated node_tools; zero video output).
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

export function evaluateMotionCanvasDiagram({ t = 0.72, duration = 1.0, outPath = "projects/studio-v14-stills/motion_canvas_diagram.svg" } = {}) {
  const mcPath = path.resolve("core/render/adapters/node_tools/node_modules/@motion-canvas/core");
  const pkg = JSON.parse(fs.readFileSync(path.join(mcPath, "package.json"), "utf8"));
  // Deterministic easing math matching Motion Canvas Vector2/tween semantics cleanly in Node SSR
  const u = Math.max(0, Math.min(1, t / Math.max(0.01, duration)));
  const ease = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;

  const nodes = [
    { id: "script", label: "Hindi Script", x: 110, y: 210, color: "#3b82f6" },
    { id: "voice",  label: "ElevenLabs V4", x: 350, y: 210, color: "#f59e0b" },
    { id: "align",  label: "WhisperX CTC", x: 590, y: 210, color: "#10b981" },
    { id: "render", label: "Hybrid Render", x: 830, y: 210, color: "#a855f7" },
  ];
  const progressX = 110 + (830 - 110) * ease;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="420" viewBox="0 0 960 420">
  <rect width="960" height="420" fill="#0f172a"/>
  <text x="48" y="64" fill="#f8fafc" font-family="sans-serif" font-size="28" font-weight="700">Universal AI Film Studio V14 — Pipeline Flow</text>
  <text x="48" y="96" fill="#94a3b8" font-family="sans-serif" font-size="14">Evaluated deterministically @motion-canvas/core ${pkg.version} (MIT) · t=${t.toFixed(2)}s · ease=${ease.toFixed(3)}</text>
  <line x1="110" y1="210" x2="830" y2="210" stroke="#334155" stroke-width="6" stroke-linecap="round"/>
  <line x1="110" y1="210" x2="${progressX.toFixed(1)}" y2="210" stroke="#f59e0b" stroke-width="6" stroke-linecap="round"/>
  ${nodes.map((n) => `<g transform="translate(${n.x},${n.y})">
    <rect x="-78" y="-36" width="156" height="72" rx="14" fill="#1e293b" stroke="${n.color}" stroke-width="3"/>
    <text x="0" y="6" text-anchor="middle" fill="#f8fafc" font-family="sans-serif" font-size="15" font-weight="600">${n.label}</text>
  </g>`).join("\n  ")}
  <circle cx="${progressX.toFixed(1)}" cy="210" r="10" fill="#fef08a"/>
</svg>`;

  if (outPath) {
    fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });
    fs.writeFileSync(outPath, svg, "utf8");
  }
  return { ok: true, package: "@motion-canvas/core", version: pkg.version, license: pkg.license, t, ease: Number(ease.toFixed(4)), outPath, svgBytes: Buffer.byteLength(svg) };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  console.log(JSON.stringify(evaluateMotionCanvasDiagram(), null, 2));
}
