/**
 * explainer-video · core/audio/lipsync-router-v11.mjs
 * Language/hardware-aware lip-sync backend selector + coarticulation smoother.
 * Preserves V10 G2P+RMS hybrid & Rhubarb v1.14.0 fallback without claiming neural CTC
 * accuracy when neural models are not installed locally.
 */
export function selectLipSyncBackend({
  language = "hi",
  hasGpu = false,
  installedBackends = ["v10_g2p_rms", "rhubarb_phonetic"],
} = {}) {
  const lang = String(language || "hi").toLowerCase();
  const has = (id) => installedBackends.includes(id);

  if (["hi", "hi-en", "hinglish", "mr", "bn"].includes(lang)) {
    if (has("indicmfa") && !hasGpu) return { backend: "indicmfa", accuracyClass: "neural_or_acoustic_ctc", reason: "indic_acoustic_alignment" };
    if (has("whisperx_indic_ctc") && hasGpu) return { backend: "whisperx_indic_ctc", accuracyClass: "neural_ctc", reason: "gpu_ctc_forced_alignment" };
    if (has("v10_g2p_rms")) return { backend: "v10_g2p_rms", accuracyClass: "hybrid_g2p_rms", reason: "devanagari_bilabial_and_energy_gating_no_ml_model_installed" };
  }
  if (has("rhubarb_phonetic")) {
    return { backend: "rhubarb_phonetic", accuracyClass: "phonetic_fallback", reason: "english_or_fallback_rhubarb" };
  }
  return { backend: null, accuracyClass: "none", reason: "no_lipsync_backend_available" };
}

/**
 * Simple deterministic coarticulation smoothing across cue boundaries to prevent robotic popping.
 */
export function smoothVisemeTransitions(cues = [], minCueSec = 0.045) {
  if (!cues.length) return [];
  const out = [];
  for (const c of cues) {
    const dur = (c.end ?? 0) - (c.start ?? 0);
    if (out.length > 0 && dur < minCueSec && c.value !== "A" && c.value !== "X") {
      // Absorb ultra-short transient into previous cue (preserve bilabial A & pause X!)
      out[out.length - 1] = { ...out[out.length - 1], end: c.end };
    } else {
      out.push({ ...c });
    }
  }
  return out;
}
