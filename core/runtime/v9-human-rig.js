/**
 * explainer-video · core/runtime/v9-human-rig.js
 * V9 Reusable Real-GLB Skeletal Character, Motion-Capture Retargeting & Lip-Sync Engine.
 *
 * Key upgrades over V8's procedural capsules:
 *  - Loads real sculpted 65-67 joint Mixamo/RPM human GLBs via SkeletonUtils.clone()
 *  - Retargets real motion-captured AnimationClips (Idle, Walk, Talk, Dance, Expression)
 *    using exact absolute-time AnimationMixer scrubbing (100% deterministic for parallel GPU render!)
 *  - Maps Rhubarb Preston Blair visemes (A, B, C, D, E, F, G, H, X) to real facial morph targets
 *    (mouthOpen, mouthSmile) on Wolf3D_Head / Wolf3D_Teeth / EyeLeft / EyeRight
 *  - Supports per-character Indian skin tone, tailored PBR outfit re-tinting, hat/beard toggle,
 *    and procedural head-turn / breathing / gaze / comedic reaction overlays
 */
import * as THREE from "/node_modules/three/build/three.module.js";
import { GLTFLoader } from "/node_modules/three/examples/jsm/loaders/GLTFLoader.js";
import * as SkeletonUtils from "/node_modules/three/examples/jsm/utils/SkeletonUtils.js";

// Preston Blair visemes -> morph-target mouthOpen & mouthSmile weights
export const BLENDSHAPE_VISEMES = Object.freeze({
  X: { open: 0.00, smile: 0.08 },
  A: { open: 0.04, smile: 0.00 }, // M, B, P pressed
  B: { open: 0.28, smile: 0.14 }, // K, S, T
  C: { open: 0.56, smile: 0.22 }, // EH, AE
  D: { open: 0.92, smile: 0.10 }, // AA wide
  E: { open: 0.64, smile: 0.00 }, // AO, ER
  F: { open: 0.42, smile: 0.00 }, // UW, OW
  G: { open: 0.26, smile: 0.18 }, // F, V
  H: { open: 0.72, smile: 0.16 }, // L
});

export function sampleVisemeAt(cues, t) {
  if (!cues || !cues.length) return "X";
  for (let i = 0; i < cues.length; i++) {
    if (t >= cues[i].start && t < cues[i].end) return cues[i].value || "X";
  }
  return "X";
}

/**
 * Strip `mixamorig:` or `mixamorig` prefixes so RPM / Mixamo AnimationClips bind cleanly.
 * Also drops root Hips XZ translation drift if `lockRootXZ` is requested so characters stay on mark!
 */
export function retargetClipToTarget(clip, targetRoot, { lockRootXZ = true, renameMap = {} } = {}) {
  const validNames = new Set();
  targetRoot.traverse((o) => { if (o.name) validNames.add(o.name); });

  const tracks = [];
  for (const tr of clip.tracks) {
    const dot = tr.name.indexOf(".");
    if (dot < 0) continue;
    let nodeName = tr.name.slice(0, dot);
    const prop = tr.name.slice(dot + 1);
    if (renameMap[nodeName]) nodeName = renameMap[nodeName];
    if (!validNames.has(nodeName)) {
      const stripped = nodeName.replace(/^mixamorig:?/, "");
      if (validNames.has(stripped)) nodeName = stripped;
      else if (validNames.has("mixamorig" + stripped)) nodeName = "mixamorig" + stripped;
      else continue;
    }
    // Keep character anchored horizontally when placing characters directly on scene marks
    if (lockRootXZ && prop === "position" && /Hips$/i.test(nodeName)) {
      const vals = tr.values.slice();
      const baseX = vals[0], baseZ = vals[2];
      for (let i = 0; i < vals.length; i += 3) {
        vals[i] = baseX;
        vals[i + 2] = baseZ;
      }
      tracks.push(new THREE.VectorKeyframeTrack(`${nodeName}.${prop}`, tr.times.slice(), vals));
      continue;
    }
    const cloned = tr.clone();
    cloned.name = `${nodeName}.${prop}`;
    tracks.push(cloned);
  }
  return new THREE.AnimationClip(clip.name, clip.duration, tracks);
}

/**
 * Load a library of motion-capture GLB clips once at startup.
 */
export async function loadAnimationPack(urlsByName = {}) {
  const loader = new GLTFLoader();
  const pack = {};
  await Promise.all(Object.entries(urlsByName).map(async ([key, url]) => {
    const g = await loader.loadAsync(url);
    if (g.animations && g.animations.length) {
      pack[key] = g.animations[0];
    }
  }));
  return pack;
}

/**
 * Spawn an independent rigged human actor cloned from a base GLB.
 * Clones materials per instance so every character gets distinct skin/outfit PBR colors!
 */
export function createHumanActor(baseGltf, opts = {}) {
  const {
    name = "actor",
    targetHeight = 1.78,
    skinTint = null,
    outfitTopTint = null,
    outfitBottomTint = null,
    shoeTint = null,
    hideHeadwear = false,
    hideBeard = false,
    clips = {},
    lockRootXZ = true,
  } = opts;

  const model = SkeletonUtils.clone(baseGltf.scene);
  model.name = name;

  // Normalize height & ground feet cleanly at y = 0 (zero floating!)
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const size = new THREE.Vector3(); box.getSize(size);
  const scale = targetHeight / Math.max(0.01, size.y);
  model.scale.setScalar(scale);
  model.updateMatrixWorld(true);
  const box2 = new THREE.Box3().setFromObject(model);
  model.position.y -= box2.min.y;

  const root = new THREE.Group();
  root.name = name + "_root";
  root.add(model);

  // Collect morph-target meshes & apply per-character material customization
  const morphMeshes = [];
  let headBone = null;
  let rightHandBone = null;
  let leftHandBone = null;

  model.traverse((o) => {
    if (o.isBone) {
      const bn = o.name.replace(/^mixamorig:?/, "");
      if (bn === "Head") headBone = o;
      if (bn === "RightHand") rightHandBone = o;
      if (bn === "LeftHand") leftHandBone = o;
    }
    if (!o.isMesh) return;
    o.castShadow = true;
    o.receiveShadow = true;
    if (hideHeadwear && /headwear|hat/i.test(o.name || o.material?.name || "")) o.visible = false;
    if (hideBeard && /beard|mustache/i.test(o.name || o.material?.name || "")) o.visible = false;

    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const clonedMats = mats.map((m) => {
      if (!m) return m;
      const cm = m.clone();
      const mn = cm.name || "";
      if (skinTint && /Skin/i.test(mn)) cm.color.set(skinTint);
      if (outfitTopTint && /Outfit_Top/i.test(mn)) cm.color.set(outfitTopTint);
      if (outfitBottomTint && /Outfit_Bottom/i.test(mn)) cm.color.set(outfitBottomTint);
      if (shoeTint && /Footwear/i.test(mn)) cm.color.set(shoeTint);
      if (cm.isMeshStandardMaterial) {
        cm.envMapIntensity = 0.85;
        if (/Skin/i.test(mn)) cm.roughness = Math.max(cm.roughness, 0.56);
        if (/Outfit/i.test(mn)) cm.roughness = Math.max(cm.roughness, 0.72);
      }
      return cm;
    });
    o.material = Array.isArray(o.material) ? clonedMats : clonedMats[0];

    if (o.morphTargetDictionary && o.morphTargetInfluences) {
      morphMeshes.push(o);
    }
  });

  // Build deterministic AnimationMixer + retargeted clip actions
  const mixer = new THREE.AnimationMixer(model);
  const actions = {};
  for (const [key, clip] of Object.entries(clips)) {
    const ret = retargetClipToTarget(clip, model, { lockRootXZ });
    if (ret.tracks.length > 0) {
      const act = mixer.clipAction(ret);
      act.enabled = true;
      actions[key] = act;
    }
  }

  function applyPoseClip(clipKey, localTime, { speed = 1.0, headYaw = 0, headPitch = 0, headRoll = 0 } = {}) {
    for (const [k, act] of Object.entries(actions)) {
      if (k === clipKey) {
        if (!act.isRunning()) act.play();
        act.setEffectiveWeight(1.0);
        const dur = Math.max(0.01, act.getClip().duration);
        act.time = ((localTime * speed) % dur + dur) % dur;
      } else {
        act.setEffectiveWeight(0.0);
        act.stop();
      }
    }
    mixer.update(0);
    if (headBone) {
      headBone.rotation.y += headYaw;
      headBone.rotation.x += headPitch;
      headBone.rotation.z += headRoll;
    }
  }

  function setFace({ viseme = "X", smileBoost = 0.0, jawBoost = 0.0 } = {}) {
    const v = BLENDSHAPE_VISEMES[viseme] || BLENDSHAPE_VISEMES.X;
    const openVal = Math.max(0, Math.min(1, v.open + jawBoost));
    const smileVal = Math.max(0, Math.min(1, v.smile + smileBoost));
    for (const m of morphMeshes) {
      const dict = m.morphTargetDictionary;
      if (dict.mouthOpen !== undefined) m.morphTargetInfluences[dict.mouthOpen] = openVal;
      if (dict.mouthSmile !== undefined) m.morphTargetInfluences[dict.mouthSmile] = smileVal;
    }
  }

  return { root, model, headBone, rightHandBone, leftHandBone, actions, applyPoseClip, setFace, morphMeshes };
}
