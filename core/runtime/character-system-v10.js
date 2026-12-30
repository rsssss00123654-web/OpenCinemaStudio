/**
 * explainer-video · core/runtime/character-system-v10.js
 * V10 Unified Character System — backward-compatible wrapper over V9's v9-human-rig.js
 * adding preset-driven actor specs, facial/gaze/emotion hooks, and style consistency metadata.
 */
import { createHumanActor, loadAnimationPack, sampleVisemeAt, retargetClipToTarget, BLENDSHAPE_VISEMES } from "./v9-human-rig.js";
import { createFacialController } from "./facial-animation-v10.js";
import { evaluateEmotionAt } from "./emotion-director.js";
import { evaluateGaze } from "./gaze-controller.js";

export { loadAnimationPack, sampleVisemeAt, retargetClipToTarget, BLENDSHAPE_VISEMES };

export const V10_ACTOR_PRESETS = Object.freeze({
  young_indian_male:   { targetHeight: 1.76, skinTint: "#B98362", outfitTopTint: "#1E3A8A", outfitBottomTint: "#1E293B", shoeTint: "#1F1715", hideHeadwear: true },
  mid_indian_male:     { targetHeight: 1.74, skinTint: "#A87454", outfitTopTint: "#7C1D3A", outfitBottomTint: "#18181B", shoeTint: "#231917", hideHeadwear: true },
  elder_indian_male:   { targetHeight: 1.69, skinTint: "#A37253", outfitTopTint: "#D6D3D1", outfitBottomTint: "#57534E", shoeTint: "#3F2E21", hideHeadwear: false },
  young_indian_female: { targetHeight: 1.63, skinTint: "#C28C6B" },
  mid_indian_female:   { targetHeight: 1.60, skinTint: "#B07C5C" },
  elder_indian_female: { targetHeight: 1.56, skinTint: "#AA7859" },
});

export function createCharacterV10(baseGltf, opts = {}) {
  const preset = V10_ACTOR_PRESETS[opts.preset] || {};
  const actor = createHumanActor(baseGltf, { ...preset, ...opts });
  const facial = createFacialController(actor.morphMeshes || []);
  const seed = Number.isFinite(opts.seed) ? opts.seed : 42;

  function updateV10(t, state = {}) {
    if (state.clip) {
      actor.applyPoseClip(state.clip, t, {
        speed: state.speed ?? 1.0,
        headYaw: state.headYaw ?? 0,
        headPitch: state.headPitch ?? 0,
      });
    }
    const emo = state.emotionTimeline
      ? evaluateEmotionAt(state.emotionTimeline, t)
      : { weights: state.emotionWeights || { neutral: 1 } };
    const viseme = state.viseme || (state.visemeCues ? sampleVisemeAt(state.visemeCues, t) : "X");
    const visemeWeight = state.visemeWeight ?? 1.0;

    // Combine deterministic gaze + subtle micro-saccades
    const gaze = state.lookAt && state.headPos
      ? evaluateGaze({ headPos: state.headPos, targetPos: state.lookAt, t, seed })
      : { yaw: state.headYaw ?? 0, pitch: state.headPitch ?? 0, eyeX: 0, eyeY: 0 };

    const faceState = facial.apply(t, {
      viseme,
      visemeWeight,
      emotionWeights: emo.weights,
      eyeX: gaze.eyeX,
      eyeY: gaze.eyeY,
      seed,
    });

    if (actor.headBone && state.applyGazeToHead !== false) {
      actor.headBone.rotation.y += Math.max(-0.55, Math.min(0.55, gaze.yaw * 0.65));
      actor.headBone.rotation.x += Math.max(-0.32, Math.min(0.32, gaze.pitch * 0.55));
    }
    return { viseme, emotion: emo, gaze, faceState };
  }

  return {
    ...actor,
    preset: opts.preset || null,
    facial,
    updateV10,
  };
}
