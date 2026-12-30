/**
 * explainer-video · core/production/cinematic-director-v12.mjs
 * Script -> complete deterministic multi-scene production timeline (casting, dialogue,
 * emotion, camera grammar, animations, transitions, audio cues, continuity).
 * Extends V11's 19-genre universal-director-v11.mjs without breaking existing APIs.
 */
import { GENRE_BLUEPRINTS_V11, SUPPORTED_ASPECTS } from "./universal-director-v11.mjs";
import { ENVIRONMENT_LIBRARY_V12 } from "../assets/environment-library-v12.mjs";

const SHOT_CYCLE = ["establishing", "wide_tracking", "two_shot", "ots_left", "closeup_emotion", "insert_prop", "ots_right", "reaction_wide"];

export function buildProductionTimelineFromScript({
  title = "Untitled V12 Film",
  genre = "cinematic_short",
  environmentId = "indian_village",
  aspect = "16:9",
  cast = [],
  lines = [], // [{ id, speaker, text, emotion, durationSec, action, prop }]
  fps = 30,
  gapSec = 0.55,
  leadSec = 1.6,
  tailSec = 2.2,
} = {}) {
  const bp = GENRE_BLUEPRINTS_V11[genre] || GENRE_BLUEPRINTS_V11.cinematic_short;
  const env = ENVIRONMENT_LIBRARY_V12[environmentId] || ENVIRONMENT_LIBRARY_V12.indian_village;
  const dims = SUPPORTED_ASPECTS[aspect] || SUPPORTED_ASPECTS["16:9"];

  let cursor = leadSec;
  const shots = [];
  const audioCues = [{ t: 0.0, type: "ambience", id: env.audioAmbience, gain: 0.28 }];

  // Opening establishing shot
  shots.push({
    id: "shot_00_establishing",
    start: 0.0,
    end: leadSec,
    shotType: "establishing",
    cameraMove: "slow_dolly_in",
    transitionOut: "cut",
    speaker: null,
    emotion: "neutral",
    action: "walk_enter",
    renderer: "threejs",
  });

  lines.forEach((ln, i) => {
    const dur = Math.max(1.2, Number(ln.durationSec || 3.4));
    const start = Number(cursor.toFixed(3));
    const end = Number((start + dur).toFixed(3));
    const st = ln.shotType || SHOT_CYCLE[(i + 1) % SHOT_CYCLE.length];
    shots.push({
      id: `shot_${String(i + 1).padStart(2, "0")}_${ln.id || "line"}`,
      start,
      end,
      lineId: ln.id || `line_${i + 1}`,
      speaker: ln.speaker,
      text: ln.text,
      emotion: ln.emotion || "neutral",
      action: ln.action || (ln.prop ? "handover_prop" : "talk"),
      prop: ln.prop || null,
      shotType: st,
      cameraMove: st.includes("closeup") ? "subtle_push" : st.includes("track") ? "lateral_track" : "breathing_hold",
      transitionOut: i === lines.length - 1 ? "slow_fade" : "cut",
      renderer: "threejs",
    });
    if (ln.action === "walk_enter" || ln.action === "walk") {
      audioCues.push({ t: start, type: "foley", id: "footsteps_dirt", gain: 0.22 });
    }
    if (ln.prop) {
      audioCues.push({ t: Number((start + dur * 0.45).toFixed(2)), type: "foley", id: "paper_rustle", gain: 0.35 });
    }
    cursor = end + gapSec;
  });

  const totalDur = Number((cursor + tailSec).toFixed(3));
  shots.push({
    id: `shot_${String(shots.length).padStart(2, "0")}_resolution`,
    start: Number((cursor - gapSec).toFixed(3)),
    end: totalDur,
    shotType: "reaction_wide",
    cameraMove: "slow_pull_back",
    transitionOut: "fade_black",
    speaker: null,
    emotion: lines[lines.length - 1]?.emotion || "emotional",
    action: "hold_together",
    renderer: "threejs",
  });

  return {
    schemaVersion: "12.0.0",
    title,
    genre,
    environment: env.id,
    mood: env.defaultMood,
    aspect,
    dimensions: dims,
    fps,
    totalDurationSec: totalDur,
    totalFrames: Math.round(totalDur * fps),
    audioProfile: bp.audio,
    cast,
    shots,
    audioCues,
  };
}
