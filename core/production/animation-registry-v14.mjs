/**
 * explainer-video · core/production/animation-registry-v14.mjs
 * Reusable Mixamo/MPFB2 animation clip & mocap evaluation registry.
 * Honestly documents FreeMoCap (AGPL-3.0) licensing boundary:
 * process isolation alone does NOT automatically eliminate AGPL obligations
 * when distributed as part of a combined service/product.
 */
export const FREEMOCAP_EVALUATION = Object.freeze({
  repo: "https://github.com/freemocap/freemocap",
  addonRepo: "https://github.com/freemocap/freemocap_blender_addon",
  license: "AGPL-3.0",
  integratedDirectly: false,
  legalNote: "AGPL-3.0 triggers network/copyleft source-sharing review if bundled or exposed as a hosted service; keep strictly user-operated/external BVH/FBX import only.",
  supportedImportFormats: [".bvh", ".fbx", ".glb"],
});

export const ANIMATION_CLIP_REGISTRY_V14 = Object.freeze({
  idle_breathe:       { id: "idle_breathe",       category: "idle",        loop: true,  durationSec: 4.0, footLock: true,  bonesUsed: ["Hips", "Spine", "Spine1", "Head", "LeftShoulder", "RightShoulder"] },
  weight_shift:       { id: "weight_shift",       category: "idle",        loop: true,  durationSec: 5.0, footLock: true,  bonesUsed: ["Hips", "LeftUpLeg", "RightUpLeg", "Spine"] },
  walk_natural:       { id: "walk_natural",       category: "locomotion",  loop: true,  durationSec: 1.2, footLock: true,  bonesUsed: ["Hips", "LeftUpLeg", "LeftLeg", "LeftFoot", "RightUpLeg", "RightLeg", "RightFoot", "LeftArm", "RightArm"] },
  sit_charpai:        { id: "sit_charpai",        category: "posture",     loop: true,  durationSec: 2.0, footLock: true,  bonesUsed: ["Hips", "LeftUpLeg", "LeftLeg", "RightUpLeg", "RightLeg", "Spine"] },
  stand_rise:         { id: "stand_rise",         category: "transition",  loop: false, durationSec: 1.6, footLock: true,  bonesUsed: ["Hips", "Spine", "LeftUpLeg", "RightUpLeg"] },
  talk_open_hands:    { id: "talk_open_hands",    category: "gesture",     loop: true,  durationSec: 3.2, footLock: true,  bonesUsed: ["Spine1", "LeftShoulder", "LeftArm", "LeftForeArm", "LeftHand", "RightArm", "RightForeArm", "RightHand"] },
  point_explain:      { id: "point_explain",      category: "gesture",     loop: false, durationSec: 2.0, footLock: true,  bonesUsed: ["RightShoulder", "RightArm", "RightForeArm", "RightHand", "Head"] },
  head_nod_listen:    { id: "head_nod_listen",    category: "listener",    loop: true,  durationSec: 2.2, footLock: true,  bonesUsed: ["Neck", "Head"] },
  two_hand_hold_prop: { id: "two_hand_hold_prop", category: "interaction", loop: true,  durationSec: 2.5, footLock: true,  bonesUsed: ["LeftArm", "LeftForeArm", "LeftHand", "RightArm", "RightForeArm", "RightHand"] },
  object_handoff:     { id: "object_handoff",     category: "interaction", loop: false, durationSec: 2.4, footLock: true,  bonesUsed: ["RightArm", "RightForeArm", "RightHand", "Spine1"] },
  sarcastic_shrug:    { id: "sarcastic_shrug",    category: "comedy",      loop: false, durationSec: 1.8, footLock: true,  bonesUsed: ["LeftShoulder", "RightShoulder", "LeftArm", "RightArm", "Head"] },
  emotional_hesitate: { id: "emotional_hesitate", category: "drama",       loop: false, durationSec: 2.6, footLock: true,  bonesUsed: ["Spine", "Neck", "Head", "LeftShoulder", "RightShoulder"] },
});

/**
 * Deterministic stateless evaluator for seek-safe clip sampling & object ownership tracking.
 * Calling evaluateClipState() with random/backward timestamps always returns identical output!
 */
export function evaluateClipState({ clipId = "idle_breathe", t = 0, propOwner = null, handoffTime = null, fromOwner = null, toOwner = null } = {}) {
  const clip = ANIMATION_CLIP_REGISTRY_V14[clipId] || ANIMATION_CLIP_REGISTRY_V14.idle_breathe;
  const tc = Math.max(0, Number(t) || 0);
  const phase = clip.loop ? (tc % clip.durationSec) / clip.durationSec : Math.min(1, tc / clip.durationSec);
  const s = Math.sin(phase * Math.PI * 2);
  const owner = handoffTime !== null && fromOwner && toOwner ? (tc >= handoffTime ? toOwner : fromOwner) : propOwner;
  return {
    clipId: clip.id,
    t: Number(tc.toFixed(4)),
    phase: Number(phase.toFixed(4)),
    footLocked: clip.footLock,
    groundY: 0,
    spinePitchRad: Number((0.025 * s).toFixed(4)),
    headNodRad: clip.id === "head_nod_listen" ? Number((0.12 * s).toFixed(4)) : Number((0.015 * s).toFixed(4)),
    shoulderLiftRad: clip.id === "sarcastic_shrug" ? Number((0.22 * Math.sin(phase * Math.PI)).toFixed(4)) : 0,
    propOwner: owner,
    stateless: true,
  };
}
