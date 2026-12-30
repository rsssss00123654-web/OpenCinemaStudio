/**
 * explainer-video · core/runtime/facial-acting-v14.js
 * Deterministic emotion-aware facial acting controller extending facial-layers-v13.js.
 * Separates upper-face/emotion expressions from lower-face speech visemes so lip-sync
 * never fights jaw/smile controls, adds eye saccades, natural blinking & transitions.
 */
import { mixSixFacialLayers } from "./facial-layers-v13.js";

export const EMOTION_FACE_POSES = Object.freeze({
  neutral:   {},
  smile:     { "mouth-corner-puller": 0.72, "mouth-upward-retraction": 0.55, "eye-left-slit": 0.22, "eye-right-slit": 0.22 },
  sadness:   { "eyebrows-left-inner-up": 0.75, "eyebrows-right-inner-up": 0.75, "mouth-depression": 0.70, "mouth-depression-retraction": 0.45 },
  anger:     { "eyebrows-left-down": 0.85, "eyebrows-right-down": 0.85, "nose-left-elevation": 0.45, "nose-right-elevation": 0.45, "mouth-compression": 0.55 },
  fear:      { "eye-left-opened-up": 0.85, "eye-right-opened-up": 0.85, "eyebrows-left-inner-up": 0.80, "eyebrows-right-inner-up": 0.80, "mouth-retraction": 0.55 },
  surprise:  { "eye-left-opened-up": 0.90, "eye-right-opened-up": 0.90, "eyebrows-left-up": 0.85, "eyebrows-right-up": 0.85, "mouth-open": 0.50 },
  sarcasm:   { "eyebrows-left-up": 0.65, "eyebrows-right-down": 0.35, "mouth-corner-puller": 0.48, "eye-right-slit": 0.32 },
  confusion: { "eyebrows-left-inner-up": 0.65, "eyebrows-right-down": 0.45, "mouth-pursing": 0.35, "eye-left-slit": 0.20 },
  listening: { "eyebrows-left-inner-up": 0.20, "eyebrows-right-inner-up": 0.20, "mouth-corner-puller": 0.16 },
});

function smoothstep(x) {
  const c = Math.max(0, Math.min(1, x));
  return c * c * (3 - 2 * c);
}

/**
 * Pure deterministic facial frame evaluation at time `t` (seconds).
 * Zero Math.random() / Date.now() — safe across random/backward seeks!
 */
export function evaluateFacialFrameV14({
  t = 0,
  fromEmotion = "neutral",
  toEmotion = "smile",
  transitionSec = 0.6,
  emotionStartSec = 0,
  intensity = 1.0,
  visemeJawOpen = 0.0,
  visemeLipClosure = 0.0,
  visemePucker = 0.0,
  isSpeaking = false,
  blinkPeriodSec = 3.8,
  seed = 7,
} = {}) {
  const tc = Math.max(0, Number(t) || 0);
  const w = smoothstep((tc - emotionStartSec) / Math.max(0.05, transitionSec));
  const eA = EMOTION_FACE_POSES[fromEmotion] || {};
  const eB = EMOTION_FACE_POSES[toEmotion] || {};

  const emotionLayer = {};
  const allKeys = new Set([...Object.keys(eA), ...Object.keys(eB)]);
  for (const k of allKeys) {
    // Keep mouth-open driven by visemes while speaking so emotion doesn't fight speech!
    if (isSpeaking && k === "mouth-open") continue;
    const va = eA[k] || 0;
    const vb = eB[k] || 0;
    emotionLayer[k] = Number(((va * (1 - w) + vb * w) * Math.max(0, Math.min(1, intensity))).toFixed(4));
  }

  // Natural deterministic blink pulse (~160 ms)
  const bp = ((tc + seed * 0.73) % blinkPeriodSec) / blinkPeriodSec;
  const blinkVal = bp > 0.95 ? Math.sin(((bp - 0.95) / 0.05) * Math.PI) : 0;

  // Subtle deterministic eye saccades (micro-gaze shift)
  const gazeX = Number((0.06 * Math.sin(tc * 0.85 + seed) + 0.025 * Math.sin(tc * 3.1 + seed * 2)).toFixed(4));
  const gazeY = Number((0.03 * Math.cos(tc * 0.62 + seed)).toFixed(4));

  // Viseme layer overrides lower-face jaw/closure cleanly during speech
  const visemeLayer = isSpeaking
    ? {
        "mouth-open": Number(Math.max(0, visemeJawOpen * (1 - visemeLipClosure)).toFixed(4)),
        "mouth-compression": Number(Math.max(0, Math.min(1, visemeLipClosure)).toFixed(4)),
        "mouth-pursing": Number(Math.max(0, Math.min(1, visemePucker)).toFixed(4)),
      }
    : {};

  const mixed = mixSixFacialLayers({
    emotion: emotionLayer,
    viseme: visemeLayer,
    eyelid: { "eye-left-closure": Number(blinkVal.toFixed(4)), "eye-right-closure": Number(blinkVal.toFixed(4)) },
    gaze: { gazeX, gazeY },
    breath: { "mouth-elevation": Number((0.02 * Math.sin(tc * 1.4)).toFixed(4)) },
    micro: {},
  });

  return { t: Number(tc.toFixed(4)), transitionWeight: Number(w.toFixed(4)), fromEmotion, toEmotion, isSpeaking, gazeX, gazeY, blink: Number(blinkVal.toFixed(4)), controls: mixed };
}
