#!/usr/bin/env node
/**
 * explainer-video · core/assets/theatre-bake.mjs
 * Real @theatre/core@0.7.2 deterministic keyframe evaluator & track baker.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const theatre = require("@theatre/core");

function easeHandles(kind = "easeInOut") {
  if (kind === "linear") return [0.0, 0.0, 1.0, 1.0];
  if (kind === "easeIn") return [0.42, 0.0, 1.0, 1.0];
  if (kind === "easeOut") return [0.0, 0.0, 0.58, 1.0];
  if (kind === "cinematic") return [0.22, 1.0, 0.36, 1.0];
  return [0.42, 0.0, 0.58, 1.0];
}

export function buildTheatreState(spec) {
  const { sheetId = "Main", duration = 15, fps = 30, objects = {} } = spec;
  const tracksByObject = {};
  let tidSeq = 0;

  for (const [objName, props] of Object.entries(objects)) {
    const trackIdByPropPath = {};
    const trackData = {};
    for (const [propName, kfs] of Object.entries(props)) {
      const tid = `tr_${tidSeq++}`;
      trackIdByPropPath[JSON.stringify([propName])] = tid;
      const sorted = [...kfs].sort((a, b) => a.t - b.t);
      trackData[tid] = {
        type: "BasicKeyframedTrack",
        __debugName: `${objName}:${propName}`,
        keyframes: sorted.map((kf, ki) => ({
          id: `kf_${tid}_${ki}`,
          position: Number(kf.t),
          connectedRight: ki < sorted.length - 1,
          handles: Array.isArray(kf.handles) && kf.handles.length === 4 ? kf.handles : easeHandles(kf.ease),
          type: "bezier",
          value: Number(kf.v),
        })),
      };
    }
    tracksByObject[objName] = { trackIdByPropPath, trackData };
  }

  return {
    sheetsById: {
      [sheetId]: {
        staticOverrides: { byObject: {} },
        sequence: {
          subUnitsPerUnit: Number(fps),
          length: Number(duration),
          type: "PositionalSequence",
          tracksByObject,
        },
      },
    },
    definitionVersion: "0.4.0",
    revisionHistory: ["explainer-video-bake"],
  };
}

export async function bakeTheatreTrack(spec) {
  const { projectId = "explainer-theatre", sheetId = "Main", duration = 15, fps = 30, objects = {} } = spec;
  const uniqueProjectId = `ev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const state = buildTheatreState({ sheetId, duration, fps, objects });
  const project = theatre.getProject(uniqueProjectId, { state });
  await project.ready;
  const sheet = project.sheet(sheetId);

  const sheetObjs = {};
  for (const [objName, props] of Object.entries(objects)) {
    const schema = {};
    for (const [propName, kfs] of Object.entries(props)) {
      schema[propName] = Number(kfs[0]?.v ?? 0);
    }
    sheetObjs[objName] = sheet.object(objName, schema);
  }

  const frameCount = Math.max(1, Math.round(duration * fps) + 1);
  const samples = {};
  for (const [objName, props] of Object.entries(objects)) {
    samples[objName] = {};
    for (const propName of Object.keys(props)) {
      samples[objName][propName] = [];
    }
  }

  for (let i = 0; i < frameCount; i++) {
    const t = Math.min(duration, i / fps);
    sheet.sequence.position = t;
    for (const [objName, props] of Object.entries(objects)) {
      const vals = sheetObjs[objName].value;
      for (const propName of Object.keys(props)) {
        samples[objName][propName].push(Number(Number(vals[propName]).toFixed(5)));
      }
    }
  }

  return {
    engine: "@theatre/core",
    version: "0.7.2",
    projectId,
    sheetId,
    duration: Number(duration),
    fps: Number(fps),
    frameCount,
    samples,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (!args.length || args.includes("--help")) {
    console.log("Usage: node core/assets/theatre-bake.mjs <spec.json> --out <baked.json>");
    process.exit(0);
  }
  const specPath = path.resolve(args[0]);
  const outIdx = args.indexOf("--out");
  const outPath = path.resolve(outIdx >= 0 && args[outIdx + 1] ? args[outIdx + 1] : specPath.replace(/\.json$/i, ".baked.json"));
  const spec = JSON.parse(fs.readFileSync(specPath, "utf-8"));
  bakeTheatreTrack(spec)
    .then((baked) => {
      fs.mkdirSync(path.dirname(outPath), { recursive: true });
      fs.writeFileSync(outPath, JSON.stringify(baked, null, 2));
      console.log(JSON.stringify({ ok: true, out: outPath, frames: baked.frameCount, fps: baked.fps, duration: baked.duration, objects: Object.keys(baked.samples) }));
      process.exit(0);
    })
    .catch((err) => {
      console.error("[theatre-bake]", err.message);
      process.exit(1);
    });
}
