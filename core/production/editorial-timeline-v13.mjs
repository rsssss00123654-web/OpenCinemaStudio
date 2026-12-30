/**
 * explainer-video · core/production/editorial-timeline-v13.mjs
 * Unified stateless deterministic timeline (fixes V12 frame-zero state leakage!)
 * plus OpenTimelineIO-compatible JSON interchange export (interchange only, NOT a renderer!).
 */
export const TIMELINE_TRACKS = Object.freeze([
  "dialogue", "narration", "characters", "camera", "facial_expressions",
  "body_animations", "props", "threejs_shots", "blender_shots",
  "hyperframes_compositions", "generative_footage", "imported_footage",
  "captions", "soundtrack", "ambience", "foley", "transitions", "color_grading",
]);

export function createStatelessTimeline({ durationSec = 30, fps = 30, scenes = [] } = {}) {
  const tracks = Object.fromEntries(TIMELINE_TRACKS.map((k) => [k, []]));
  const totalFrames = Math.max(1, Math.round(durationSec * fps));

  function evaluateAt(t) {
    const tc = Math.max(0, Math.min(durationSec, Number(t) || 0));
    // Pure lookup from scratch — ZERO mutable cache carried across seeks!
    const scene = scenes.find((s) => tc >= s.start && tc < s.end) || scenes[scenes.length - 1] || null;
    return {
      time: Number(tc.toFixed(4)),
      frame: Math.min(totalFrames - 1, Math.floor(tc * fps)),
      sceneId: scene ? scene.id : null,
      state: scene ? { ...(scene.initialState || {}) } : {},
      stateless: true,
    };
  }

  function verifyDeterminism(sampleTimes = [0, durationSec * 0.5, durationSec * 0.99, 0, durationSec * 0.25, durationSec * 0.99]) {
    const seen = new Map();
    for (const t of sampleTimes) {
      const s = evaluateAt(t);
      const key = s.time.toFixed(4);
      const ser = JSON.stringify(s);
      if (seen.has(key) && seen.get(key) !== ser) {
        return { ok: false, leakedAt: t, first: seen.get(key), second: ser };
      }
      seen.set(key, ser);
    }
    const f0 = evaluateAt(0);
    if (scenes.length > 1 && f0.sceneId !== scenes[0].id) {
      return { ok: false, reason: `frame_zero_wrong_scene:${f0.sceneId}!=${scenes[0].id}` };
    }
    return { ok: true, testedSeeks: sampleTimes.length, frameZeroScene: f0.sceneId };
  }

  function exportOpenTimelineIO(name = "StudioV13Timeline") {
    return {
      OTIO_SCHEMA: "Timeline.1",
      name,
      global_start_time: { OTIO_SCHEMA: "RationalTime.1", value: 0, rate: fps },
      tracks: {
        OTIO_SCHEMA: "Stack.1",
        children: [{
          OTIO_SCHEMA: "Track.1",
          name: "Video",
          kind: "Video",
          children: scenes.map((s) => ({
            OTIO_SCHEMA: "Clip.2",
            name: s.id,
            source_range: {
              OTIO_SCHEMA: "TimeRange.1",
              start_time: { OTIO_SCHEMA: "RationalTime.1", value: Math.round(s.start * fps), rate: fps },
              duration: { OTIO_SCHEMA: "RationalTime.1", value: Math.round((s.end - s.start) * fps), rate: fps },
            },
          })),
        }],
      },
    };
  }

  return { durationSec, fps, totalFrames, tracks, scenes, evaluateAt, verifyDeterminism, exportOpenTimelineIO };
}
