/**
 * explainer-video · core/runtime/skeletal-ik-v12.js
 * V12 Natural Body Animation, Clavicle Follow, Finger Curl, Wrist Grip & Foot Grounding.
 * Extends V11's live world-space skeletal IK (backward-compatible!).
 */
import * as THREE from "three";
import { discoverArmBones, solveLiveArmIK, getHandWorldPosition, attachPropToHand, aimBoneTowardWorldDir } from "./skeletal-ik-v11.js";

export { discoverArmBones, solveLiveArmIK, getHandWorldPosition, attachPropToHand };

export const FINGER_PRESETS = Object.freeze({
  open:       { thumb: 0.04, index: 0.05, middle: 0.05, ring: 0.06, pinky: 0.08 },
  relaxed:    { thumb: 0.14, index: 0.22, middle: 0.28, ring: 0.34, pinky: 0.38 },
  pinch_hold: { thumb: 0.42, index: 0.56, middle: 0.48, ring: 0.42, pinky: 0.38 },
  grip:       { thumb: 0.48, index: 0.85, middle: 0.88, ring: 0.90, pinky: 0.92 },
  point:      { thumb: 0.45, index: 0.04, middle: 0.95, ring: 0.98, pinky: 1.00 },
  fist:       { thumb: 0.62, index: 1.15, middle: 1.18, ring: 1.20, pinky: 1.22 },
});

function findBoneRx(root, rx) {
  let found = null;
  root.traverse((o) => { if (!found && o.isBone && rx.test(o.name)) found = o; });
  return found;
}

/**
 * Apply natural finger curl poses onto Mixamo/RPM finger bone chains (1..3).
 */
export function applyFingerPose(root, side = "Right", preset = "relaxed", weight = 1.0) {
  const s = side === "Left" ? "Left" : "Right";
  const sign = s === "Right" ? 1 : -1;
  const p = typeof preset === "string" ? (FINGER_PRESETS[preset] || FINGER_PRESETS.relaxed) : preset;
  let posed = 0;

  for (const [finger, curl] of Object.entries(p)) {
    const cap = finger[0].toUpperCase() + finger.slice(1);
    for (let seg = 1; seg <= 3; seg++) {
      const b = findBoneRx(root, new RegExp(`(^|[:_.]|mixamorig)${s}Hand${cap}${seg}$`, "i"));
      if (!b) continue;
      const amt = curl * weight * (seg === 1 ? 0.85 : seg === 2 ? 1.0 : 0.72);
      // Mixamo fingers curl cleanly about local Z (thumb slightly angled)
      b.rotation.z += (finger === "thumb" ? -amt * 0.6 : amt * 0.9) * sign;
      b.rotation.x += (finger === "thumb" ? amt * 0.5 : amt * 0.15);
      posed++;
    }
  }
  return { posedBones: posed, side: s, preset: typeof preset === "string" ? preset : "custom" };
}

/**
 * Enhanced V12 Arm IK: adds gentle clavicle follow before arm solve + wrist roll + finger curl!
 */
export function solveNaturalArmIK(root, opts = {}) {
  const {
    side = "Right",
    targetWorld = [0, 1.2, 0.3],
    poleWorld = [0, -0.35, -1.0],
    weight = 1.0,
    fingerPose = "relaxed",
    wristPitch = 0.0,
    wristRoll = 0.0,
    clavicleFollow = 0.28,
  } = opts;

  const bones = discoverArmBones(root, side);
  if (bones.shoulder && bones.upperArm && clavicleFollow > 0) {
    root.updateMatrixWorld(true);
    const ps = new THREE.Vector3();
    bones.shoulder.getWorldPosition(ps);
    const dy = Math.max(-0.25, Math.min(0.35, targetWorld[1] - ps.y));
    const sign = side === "Right" ? 1 : -1;
    bones.shoulder.rotation.z += dy * clavicleFollow * sign * 0.45 * weight;
    bones.shoulder.updateMatrixWorld(true);
  }

  const res = solveLiveArmIK(root, { side, targetWorld, poleWorld, weight });
  if (res.ok && bones.hand) {
    bones.hand.rotation.x += wristPitch * weight;
    bones.hand.rotation.y += wristRoll * weight;
    bones.hand.updateMatrixWorld(true);
  }
  const fRes = applyFingerPose(root, side, fingerPose, weight);
  return { ...res, fingers: fRes };
}

/**
 * Ground-snap character feet cleanly to `floorY` (prevents floating or floor sinking on walk/sit!).
 */
export function groundSnapActor(actorRoot, floorY = 0) {
  actorRoot.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(actorRoot);
  if (!Number.isFinite(b.min.y)) return 0;
  const delta = floorY - b.min.y;
  actorRoot.position.y += delta;
  actorRoot.updateMatrixWorld(true);
  return Number(delta.toFixed(4));
}

/**
 * Natural axis-independent world-space seated pose!
 * Aims thighs forward along the actor's facing direction (+Z local) and shins straight downward (-Y).
 * Eliminates Mixamo/RPM signed-Euler leg flips permanently!
 */
export function applySeatedPose(root, blend = 1.0) {
  const k = Math.max(0, Math.min(1, blend));
  if (k <= 0.001) return;
  root.updateMatrixWorld(true);
  const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(root.getWorldQuaternion(new THREE.Quaternion())).normalize();
  const thighDir = [fwd.x, -0.06, fwd.z];
  const shinDir = [0, -1, 0];
  for (const s of ["Left", "Right"]) {
    const up   = findBoneRx(root, new RegExp(`(^|[:_.]|mixamorig)${s}UpLeg$`, "i"));
    const low  = findBoneRx(root, new RegExp(`(^|[:_.]|mixamorig)${s}Leg$`, "i"));
    const foot = findBoneRx(root, new RegExp(`(^|[:_.]|mixamorig)${s}Foot$`, "i"));
    if (up && low)   aimBoneTowardWorldDir(up, low, thighDir, k);
    if (low && foot) aimBoneTowardWorldDir(low, foot, shinDir, k);
  }
  root.updateMatrixWorld(true);
}
