/**
 * explainer-video · core/production/postprod-engine-v14.mjs
 * Advanced editorial post-production planner supporting J-cuts, L-cuts,
 * audio crossfades, color-management profiles, CFR preservation, and canonical
 * JSON -> OpenTimelineIO interchange metadata (never alters existing MP4s).
 */
export const COLOR_MATCH_PROFILES = Object.freeze({
  threejs_aces:   { source: "threejs",     viewTransform: "ACESFilmicToneMapping", targetSpace: "bt709", range: "tv" },
  blender_agx:    { source: "blender",     viewTransform: "AgX",                   targetSpace: "bt709", range: "tv" },
  hyperframes_srgb:{ source: "hyperframes", viewTransform: "sRGB",                 targetSpace: "bt709", range: "tv" },
  maplibre_srgb:  { source: "maplibre",    viewTransform: "sRGB",                  targetSpace: "bt709", range: "tv" },
});

export function buildEditorialCutPlan({ shots = [], fps = 30, defaultCrossfadeSec = 0.2 } = {}) {
  const safeFps = Number(fps) || 30;
  let cursor = 0;
  const videoClips = [];
  const audioClips = [];

  for (let i = 0; i < shots.length; i++) {
    const s = shots[i];
    const dur = Math.max(0.5, Number(s.durationSec) || 4.0);
    const vStart = cursor;
    const vEnd = cursor + dur;
    // Controlled J-cut / L-cut offsets (bounded <= 0.6s, never excessive!)
    const jLead = s.cutType === "j_cut" ? Math.min(0.6, Math.max(0.1, Number(s.jCutSec) || 0.35)) : 0;
    const lTrail = s.cutType === "l_cut" ? Math.min(0.6, Math.max(0.1, Number(s.lCutSec) || 0.35)) : 0;
    const aStart = Math.max(0, vStart - jLead);
    const aEnd = vEnd + lTrail;

    const renderer = s.renderer || "threejs";
    videoClips.push({
      id: s.id || `shot_${i + 1}`,
      renderer,
      colorMatch: COLOR_MATCH_PROFILES[`${renderer}_agx`] || COLOR_MATCH_PROFILES[`${renderer}_aces`] || COLOR_MATCH_PROFILES[`${renderer}_srgb`] || COLOR_MATCH_PROFILES.threejs_aces,
      startSec: Number(vStart.toFixed(3)),
      endSec: Number(vEnd.toFixed(3)),
      startFrame: Math.round(vStart * safeFps),
      durationFrames: Math.round(dur * safeFps),
      cutType: s.cutType || "straight_cut",
    });
    audioClips.push({
      id: `aud_${s.id || i + 1}`,
      startSec: Number(aStart.toFixed(3)),
      endSec: Number(aEnd.toFixed(3)),
      crossfadeInSec: i === 0 ? 0.05 : defaultCrossfadeSec,
      crossfadeOutSec: defaultCrossfadeSec,
    });
    cursor = vEnd;
  }

  return {
    schemaVersion: "14.0.0",
    canonicalSource: "internal_timeline_json",
    interchangeFormat: "OpenTimelineIO",
    cfrFps: safeFps,
    totalDurationSec: Number(cursor.toFixed(3)),
    videoClips,
    audioClips,
  };
}
