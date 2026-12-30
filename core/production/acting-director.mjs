/**
 * explainer-video · core/production/acting-director.mjs
 * Non-lifeless listener reaction presets & dialogue acting cues (purely deterministic).
 */
export const LISTENER_REACTIONS = Object.freeze({
  nodding:         { headPitchAmp: 0.08, headPitchHz: 1.6, gazeOffset: [0, 0],     browDelta: 0.12, smileDelta: 0.15 },
  looking_away:    { headPitchAmp: 0.02, headPitchHz: 0.4, gazeOffset: [0.35, -0.1], browDelta: 0.05, smileDelta: 0.0 },
  surprise:        { headPitchAmp: -0.05, headPitchHz: 0.8, gazeOffset: [0, 0.05], browDelta: 0.72, smileDelta: 0.0 },
  disappointment:  { headPitchAmp: 0.09, headPitchHz: 0.5, gazeOffset: [0, -0.18], browDelta: 0.35, smileDelta: -0.25 },
  subtle_smile:    { headPitchAmp: 0.03, headPitchHz: 0.9, gazeOffset: [0, 0],     browDelta: 0.10, smileDelta: 0.45 },
  confusion:       { headPitchAmp: 0.04, headPitchHz: 0.7, gazeOffset: [-0.15, 0.05], browDelta: 0.42, smileDelta: 0.0 },
  hesitation:      { headPitchAmp: 0.03, headPitchHz: 0.5, gazeOffset: [0.18, -0.08], browDelta: 0.25, smileDelta: 0.0 },
});

export function evaluateListenerReaction(reaction = "nodding", t = 0, intensity = 1.0) {
  const r = LISTENER_REACTIONS[reaction] || LISTENER_REACTIONS.nodding;
  const k = Math.max(0, Math.min(1.5, intensity));
  return {
    reaction,
    headPitch: Number((Math.sin(t * r.headPitchHz * Math.PI * 2) * r.headPitchAmp * k).toFixed(4)),
    gazeYaw: Number((r.gazeOffset[0] * k).toFixed(4)),
    gazePitch: Number((r.gazeOffset[1] * k).toFixed(4)),
    browDelta: Number((r.browDelta * k).toFixed(4)),
    smileDelta: Number((r.smileDelta * k).toFixed(4)),
  };
}
