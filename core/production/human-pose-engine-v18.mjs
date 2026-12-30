/**
 * explainer-video · core/production/human-pose-engine-v18.mjs
 * Real anatomical human COCO-18 OpenPose skeletal pose engine derived from
 * measured MPFB2 / Mixamo bone lengths (assets/characters/v15/elder_indian_male.glb).
 * ZERO primitive cylinder/cone/sphere depth mannequins.
 */
export const COCO18_JOINTS = Object.freeze([
  "nose", "neck", "r_shoulder", "r_elbow", "r_wrist",
  "l_shoulder", "l_elbow", "l_wrist", "r_hip", "r_knee",
  "r_ankle", "l_hip", "l_knee", "l_ankle", "r_eye",
  "l_eye", "r_ear", "l_ear",
]);

// Exact xinsir/controlnet-openpose-sdxl-1.0 README limb sequence (1-indexed -> 0-indexed)
export const OPENPOSE_LIMB_SEQ = Object.freeze([
  [2, 3], [2, 6], [3, 4], [4, 5],
  [6, 7], [7, 8], [2, 9], [9, 10],
  [10, 11], [2, 12], [12, 13], [13, 14],
  [2, 1], [1, 15], [15, 17], [1, 16],
  [16, 18],
]);

// Measured MPFB2 Mixamo bone lengths in meters (from elder_indian_male.glb)
export const MPFB2_ADULT_PROPORTIONS = Object.freeze({
  male: Object.freeze({
    heightM: 1.72,
    hipHeightM: 0.960,
    torsoHeightM: 0.520, // Hips -> Neck
    headRadiusM: 0.112,
    shoulderHalfM: 0.196,
    hipHalfM: 0.114,
    upperArmM: 0.240,
    foreArmM: 0.241,
    thighM: 0.389,
    calfM: 0.449,
    eyeForwardM: 0.090,
    noseForwardM: 0.115,
    earHalfM: 0.078,
  }),
  female: Object.freeze({
    heightM: 1.60,
    hipHeightM: 0.900,
    torsoHeightM: 0.470,
    headRadiusM: 0.104,
    shoulderHalfM: 0.172,
    hipHalfM: 0.118,
    upperArmM: 0.220,
    foreArmM: 0.220,
    thighM: 0.365,
    calfM: 0.415,
    eyeForwardM: 0.084,
    noseForwardM: 0.106,
    earHalfM: 0.072,
  }),
});

function rotY(p, yawRad) {
  const c = Math.cos(yawRad), s = Math.sin(yawRad);
  return [p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c];
}
function add3(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }

/**
 * Builds local-space 3D COCO-18 keypoints (+X right of viewer when facing +Z camera,
 * +Y up, +Z toward camera). yawDeg=0 faces camera; yawDeg=+90 is true right-facing profile.
 */
export function buildPose3D(preset = "standing", { sex = "male", yawDeg = 0, offset = [0, 0, 0], scale = 1.0 } = {}) {
  const B = MPFB2_ADULT_PROPORTIONS[sex] || MPFB2_ADULT_PROPORTIONS.male;
  const yaw = (yawDeg * Math.PI) / 180;
  // Base local anatomical points (character facing +Z)
  let pts = {
    neck: [0, B.hipHeightM + B.torsoHeightM, 0],
    r_shoulder: [-B.shoulderHalfM, B.hipHeightM + B.torsoHeightM - 0.03, 0],
    l_shoulder: [B.shoulderHalfM, B.hipHeightM + B.torsoHeightM - 0.03, 0],
    r_hip: [-B.hipHalfM, B.hipHeightM - 0.04, 0],
    l_hip: [B.hipHalfM, B.hipHeightM - 0.04, 0],
    nose: [0, B.hipHeightM + B.torsoHeightM + 0.155, B.noseForwardM],
    r_eye: [-0.034, B.hipHeightM + B.torsoHeightM + 0.180, B.eyeForwardM],
    l_eye: [0.034, B.hipHeightM + B.torsoHeightM + 0.180, B.eyeForwardM],
    r_ear: [-B.earHalfM, B.hipHeightM + B.torsoHeightM + 0.168, -0.015],
    l_ear: [B.earHalfM, B.hipHeightM + B.torsoHeightM + 0.168, -0.015],
    r_elbow: [-B.shoulderHalfM - 0.035, B.hipHeightM + B.torsoHeightM - 0.03 - B.upperArmM, 0.01],
    r_wrist: [-B.shoulderHalfM - 0.050, B.hipHeightM + B.torsoHeightM - 0.03 - B.upperArmM - B.foreArmM, 0.04],
    l_elbow: [B.shoulderHalfM + 0.035, B.hipHeightM + B.torsoHeightM - 0.03 - B.upperArmM, 0.01],
    l_wrist: [B.shoulderHalfM + 0.050, B.hipHeightM + B.torsoHeightM - 0.03 - B.upperArmM - B.foreArmM, 0.04],
    r_knee: [-B.hipHalfM - 0.005, B.hipHeightM - 0.04 - B.thighM, 0.01],
    r_ankle: [-B.hipHalfM - 0.008, 0.08, 0],
    l_knee: [B.hipHalfM + 0.005, B.hipHeightM - 0.04 - B.thighM, 0.01],
    l_ankle: [B.hipHalfM + 0.008, 0.08, 0],
  };

  if (preset === "walking") {
    // Natural contrapposto mid-stride walking forward (+Z): right leg forward, left leg back; opposite arm swing
    pts.r_knee = [-B.hipHalfM, 0.56, 0.16];
    pts.r_ankle = [-B.hipHalfM, 0.10, 0.30];
    pts.l_knee = [B.hipHalfM, 0.54, -0.10];
    pts.l_ankle = [B.hipHalfM, 0.11, -0.28];
    pts.r_elbow = [-B.shoulderHalfM - 0.03, B.hipHeightM + 0.27, -0.09];
    pts.r_wrist = [-B.shoulderHalfM - 0.04, B.hipHeightM + 0.06, -0.18];
    pts.l_elbow = [B.shoulderHalfM + 0.03, B.hipHeightM + 0.28, 0.10];
    pts.l_wrist = [B.shoulderHalfM + 0.02, B.hipHeightM + 0.09, 0.22];
    // Slight natural forward torso lean
    pts.neck[2] += 0.035;
    pts.nose[2] += 0.045;
    pts.r_eye[2] += 0.045;
    pts.l_eye[2] += 0.045;
  } else if (preset === "seated_charpai") {
    // Seated comfortably on ~0.46m high woven charpai cot: thighs forward horizontal, shins vertical down to ground!
    const seatY = 0.50;
    const drop = B.hipHeightM - 0.04 - seatY;
    for (const k of ["neck", "r_shoulder", "l_shoulder", "r_hip", "l_hip", "nose", "r_eye", "l_eye", "r_ear", "l_ear"]) {
      pts[k] = [pts[k][0], pts[k][1] - drop, pts[k][2]];
    }
    // Relaxed natural forward lean with forearms resting softly on thighs/knees
    pts.neck[2] += 0.03;
    pts.r_knee = [-B.hipHalfM - 0.02, seatY - 0.02, B.thighM - 0.02];
    pts.r_ankle = [-B.hipHalfM - 0.02, 0.08, B.thighM - 0.01];
    pts.l_knee = [B.hipHalfM + 0.02, seatY - 0.02, B.thighM - 0.02];
    pts.l_ankle = [B.hipHalfM + 0.02, 0.08, B.thighM - 0.01];
    pts.r_elbow = [-B.shoulderHalfM - 0.02, seatY + 0.24, 0.11];
    pts.r_wrist = [-B.hipHalfM - 0.03, seatY + 0.05, 0.30];
    pts.l_elbow = [B.shoulderHalfM + 0.02, seatY + 0.24, 0.11];
    pts.l_wrist = [B.hipHalfM + 0.03, seatY + 0.05, 0.30];
  } else if (preset === "conversation") {
    // Relaxed natural standing conversation with slight open hand gesture
    pts.r_elbow = [-B.shoulderHalfM - 0.05, B.hipHeightM + 0.24, 0.06];
    pts.r_wrist = [-B.shoulderHalfM + 0.02, B.hipHeightM + 0.14, 0.22];
    pts.l_elbow = [B.shoulderHalfM + 0.04, B.hipHeightM + 0.26, 0.03];
    pts.l_wrist = [B.shoulderHalfM + 0.05, B.hipHeightM + 0.06, 0.06];
  } else if (preset === "arm_gesture") {
    pts.r_elbow = [-B.shoulderHalfM - 0.08, B.hipHeightM + 0.28, 0.10];
    pts.r_wrist = [-B.shoulderHalfM + 0.05, B.hipHeightM + 0.36, 0.28];
  } else if (preset === "object_holding") {
    pts.r_elbow = [-B.shoulderHalfM - 0.02, B.hipHeightM + 0.24, 0.08];
    pts.r_wrist = [-0.08, B.hipHeightM + 0.18, 0.26];
    pts.l_elbow = [B.shoulderHalfM + 0.02, B.hipHeightM + 0.24, 0.08];
    pts.l_wrist = [0.08, B.hipHeightM + 0.18, 0.26];
  } else if (preset === "looking_at_other") {
    pts.nose[0] += 0.04; pts.r_eye[0] += 0.03; pts.l_eye[0] += 0.03;
  } else if (preset === "natural_hand_placement") {
    pts.r_wrist = [-B.hipHalfM - 0.08, B.hipHeightM + 0.03, 0.08];
    pts.l_wrist = [B.hipHalfM + 0.08, B.hipHeightM + 0.03, 0.08];
  }
  // Rotate around vertical Y axis & apply scale/world offset
  const out = {};
  for (const [k, v] of Object.entries(pts)) {
    const r = rotY([v[0] * scale, v[1] * scale, v[2] * scale], yaw);
    out[k] = add3(r, offset);
  }
  return out;
}

/**
 * Projects 3D world-space keypoints into normalized [0..1] image coordinates using
 * a pinhole perspective camera (camPos looking at lookAt, vertical fovDeg).
 * For true 90-degree side profiles, hides occluded far eye/ear as OpenPose detectors do!
 */
export function projectPoseToOpenPose(pose3d, {
  width = 832,
  height = 1216,
  camPos = [0, 1.45, 3.2],
  lookAt = [0, 1.38, 0],
  fovDeg = 35,
  hideOccludedSideProfile = false,
  yawDeg = 0,
} = {}) {
  const norm = (v) => { const m = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0]/m, v[1]/m, v[2]/m]; };
  const sub = (a, b) => [a[0]-b[0], a[1]-b[1], a[2]-b[2]];
  const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
  const dot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];

  const fwd = norm(sub(lookAt, camPos));
  const right = norm(cross(fwd, [0, 1, 0]));
  const up = cross(right, fwd);
  const f = 0.5 / Math.tan(((fovDeg * Math.PI) / 180) / 2);
  const aspect = width / height;

  const keypoints = COCO18_JOINTS.map((name) => {
    if (hideOccludedSideProfile && Math.abs(yawDeg) >= 70) {
      if (yawDeg > 0 && (name === "l_eye" || name === "l_ear")) return null;
      if (yawDeg < 0 && (name === "r_eye" || name === "r_ear")) return null;
    }
    const p = pose3d[name];
    if (!p) return null;
    const rel = sub(p, camPos);
    const z = dot(rel, fwd);
    if (z <= 0.1) return null;
    const x = dot(rel, right);
    const y = dot(rel, up);
    const nx = 0.5 + (x / (z * aspect)) * f;
    const ny = 0.5 - (y / z) * f;
    return [Number(nx.toFixed(4)), Number(ny.toFixed(4))];
  });
  return { keypoints, width, height, fovDeg };
}

export function validateOpenPoseSkeleton(person, { requireFullBody = false } = {}) {
  const kp = person.keypoints || [];
  const issues = [];
  if (kp.length !== 18) issues.push(`expected_18_keypoints_got_${kp.length}`);
  const nose = kp[0], neck = kp[1], rSh = kp[2], lSh = kp[5], rHip = kp[8], lHip = kp[11], rAnk = kp[10], lAnk = kp[13];
  if (!neck || !nose) issues.push("missing_head_neck_anchor");
  if (nose && neck && nose[1] >= neck[1]) issues.push("inverted_head_below_neck");
  if (rSh && rHip && rHip[1] <= rSh[1]) issues.push("inverted_torso_hip_above_shoulder");
  if (requireFullBody) {
    for (const [label, pt] of [["nose", nose], ["r_ankle", rAnk], ["l_ankle", lAnk]]) {
      if (!pt || pt[0] < 0.02 || pt[0] > 0.98 || pt[1] < 0.02 || pt[1] > 0.98) {
        issues.push(`full_body_joint_out_of_frame:${label}`);
      }
    }
    if (nose && rAnk && (rAnk[1] - nose[1]) < 0.45) issues.push("suspiciously_short_full_body_ratio");
  }
  return { ok: issues.length === 0, issues };
}

export const SUPPORTED_POSE_PRESETS_V18 = Object.freeze([
  "standing", "walking", "seated_charpai", "conversation",
  "arm_gesture", "object_holding", "side_profile",
  "looking_at_other", "natural_hand_placement",
]);
