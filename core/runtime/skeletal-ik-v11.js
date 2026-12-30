/**
 * explainer-video · core/runtime/skeletal-ik-v11.js
 * V11 REAL Three.js World-Space Skeletal Two-Bone IK Bone Solver.
 *
 * Fixes V10's critical issue where IK only computed marker positions:
 *  - Auto-discovers Arm / ForeArm / Hand bones (Mixamo / RPM / XBot / custom prefixes)
 *  - Measures live world-space segment lengths from actual bone positions
 *  - Updates real `upperBone.quaternion` and `lowerBone.quaternion` via exact world-space
 *    rotation deltas converted into each bone's parent local frame!
 *  - Supports IK/FK blending (`weight` 0..1), pole vectors, and live prop hand attachment!
 */
import * as THREE from "three";
import { solveTwoBoneIK } from "./ik-system.js";

function findBone(root, suffix) {
  let found = null;
  const rx = new RegExp(`(^|[:_.]|mixamorig)${suffix}$`, "i");
  root.traverse((o) => {
    if (!found && o.isBone && rx.test(o.name)) found = o;
  });
  return found;
}

export function discoverArmBones(root, side = "Right") {
  const s = side === "Left" ? "Left" : "Right";
  return {
    shoulder: findBone(root, `${s}Shoulder`),
    upperArm: findBone(root, `${s}Arm`),
    foreArm:  findBone(root, `${s}ForeArm`),
    hand:     findBone(root, `${s}Hand`),
  };
}

/**
 * Rotate a single Three.js bone so its child segment (bone -> childBone) aligns with `desiredWorldDir`.
 */
export function aimBoneTowardWorldDir(bone, childBone, desiredWorldDir, weight = 1.0) {
  if (!bone || !childBone || weight <= 0.001) return;
  bone.updateWorldMatrix(true, false);
  childBone.updateWorldMatrix(true, false);

  const pBone = new THREE.Vector3();
  const pChild = new THREE.Vector3();
  bone.getWorldPosition(pBone);
  childBone.getWorldPosition(pChild);

  const curDir = pChild.sub(pBone);
  if (curDir.lengthSq() < 1e-8) return;
  curDir.normalize();

  const tgtDir = new THREE.Vector3(desiredWorldDir[0], desiredWorldDir[1], desiredWorldDir[2]).normalize();
  const deltaWorldQ = new THREE.Quaternion().setFromUnitVectors(curDir, tgtDir);

  // Convert world rotation delta into parent local quaternion update
  const boneWorldQ = new THREE.Quaternion();
  bone.getWorldQuaternion(boneWorldQ);
  const targetWorldQ = deltaWorldQ.multiply(boneWorldQ);

  const parentWorldQ = new THREE.Quaternion();
  if (bone.parent) bone.parent.getWorldQuaternion(parentWorldQ);
  const targetLocalQ = parentWorldQ.invert().multiply(targetWorldQ);

  if (weight >= 0.999) bone.quaternion.copy(targetLocalQ);
  else bone.quaternion.slerp(targetLocalQ, weight);
  bone.updateMatrixWorld(true);
}

/**
 * Drive a live rigged Three.js character's arm bones toward a world-space target [x, y, z]!
 * Returns actual achieved world-space hand position & contact error in meters.
 */
export function solveLiveArmIK(root, {
  side = "Right",
  targetWorld = [0, 1.2, 0.3],
  poleWorld = [0, -0.35, -1.0],
  weight = 1.0,
} = {}) {
  const bones = discoverArmBones(root, side);
  if (!bones.upperArm || !bones.foreArm || !bones.hand) {
    return { ok: false, reason: `missing_${side}_arm_bones` };
  }
  root.updateMatrixWorld(true);

  const pUp = new THREE.Vector3();
  const pFore = new THREE.Vector3();
  const pHand = new THREE.Vector3();
  bones.upperArm.getWorldPosition(pUp);
  bones.foreArm.getWorldPosition(pFore);
  bones.hand.getWorldPosition(pHand);

  const lenA = Math.max(0.05, pFore.distanceTo(pUp));
  const lenB = Math.max(0.05, pHand.distanceTo(pFore));

  const sol = solveTwoBoneIK({
    root: [pUp.x, pUp.y, pUp.z],
    target: targetWorld,
    pole: poleWorld,
    lenA,
    lenB,
    minBendRad: 0.08,
  });

  // Drive actual live quaternions for upper arm -> mid (elbow) and forearm -> end (wrist)!
  const dirUpper = [sol.mid[0] - pUp.x, sol.mid[1] - pUp.y, sol.mid[2] - pUp.z];
  aimBoneTowardWorldDir(bones.upperArm, bones.foreArm, dirUpper, weight);

  bones.foreArm.getWorldPosition(pFore);
  const dirFore = [sol.end[0] - pFore.x, sol.end[1] - pFore.y, sol.end[2] - pFore.z];
  aimBoneTowardWorldDir(bones.foreArm, bones.hand, dirFore, weight);

  // Measure REAL achieved hand world position after quaternion solve!
  bones.hand.getWorldPosition(pHand);
  const targetVec = new THREE.Vector3(targetWorld[0], targetWorld[1], targetWorld[2]);
  const errorMeters = pHand.distanceTo(targetVec);

  return {
    ok: true,
    side,
    bones: { upper: bones.upperArm.name, fore: bones.foreArm.name, hand: bones.hand.name },
    lenA: Number(lenA.toFixed(4)),
    lenB: Number(lenB.toFixed(4)),
    reached: sol.reached,
    handWorldPos: [Number(pHand.x.toFixed(4)), Number(pHand.y.toFixed(4)), Number(pHand.z.toFixed(4))],
    errorMeters: Number(errorMeters.toFixed(4)),
  };
}

/**
 * Compute world position of a character's hand bone (for zero-gap prop attachment!).
 */
export function getHandWorldPosition(root, side = "Right") {
  const { hand } = discoverArmBones(root, side);
  if (!hand) return null;
  root.updateMatrixWorld(true);
  const p = new THREE.Vector3();
  hand.getWorldPosition(p);
  return [p.x, p.y, p.z];
}

/**
 * Snap a Three.js prop mesh cleanly between/onto live hand world positions with optional palm offset.
 */
export function attachPropToHand(prop, handWorldPos, offset = [0, 0.04, 0.03]) {
  if (!prop || !handWorldPos) return;
  prop.position.set(handWorldPos[0] + offset[0], handWorldPos[1] + offset[1], handWorldPos[2] + offset[2]);
}
