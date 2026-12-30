/**
 * explainer-video · core/runtime/prop-interaction.js
 * Nine reusable deterministic character-to-object & character-to-character interaction templates,
 * including exact hand-contact targets, ownership transfer, and finger pose presets.
 */
import { solveTwoBoneIK } from "./ik-system.js";

export const INTERACTION_TEMPLATES = Object.freeze([
  "hold_smartphone",
  "hold_cup",
  "pass_paper",
  "pickup_bag",
  "sit_chair",
  "wash_dishes",
  "open_door",
  "point_object",
  "handshake",
]);

function lerp(a, b, u) { return a + (b - a) * u; }
function lerp3(a, b, u) { return [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)]; }
function smooth(u) { const c = Math.max(0, Math.min(1, u)); return c * c * (3 - 2 * c); }

/**
 * Deterministic `pass_paper` two-character handoff with zero floating prop gaps!
 * Returns giver IK, receiver IK, active prop owner, world prop position, and gaze targets.
 */
export function evaluatePassPaper(t, {
  start = 0,
  end = 6,
  giverRoot = [-0.55, 0, 0],
  receiverRoot = [0.55, 0, 0],
  handHeight = 1.18,
} = {}) {
  const dur = Math.max(0.1, end - start);
  const u = Math.max(0, Math.min(1, (t - start) / dur));
  const exchangeU = 0.52;

  const giverShoulder = [giverRoot[0] + 0.18, giverRoot[1] + 1.42, giverRoot[2] + 0.04];
  const recvShoulder = [receiverRoot[0] - 0.18, receiverRoot[1] + 1.42, receiverRoot[2] + 0.04];
  const meetPoint = [lerp(giverRoot[0], receiverRoot[0], 0.5), handHeight + 0.04, 0.24];

  const giverRest = [giverRoot[0] + 0.22, 1.06, giverRoot[2] + 0.18];
  const recvRest = [receiverRoot[0] - 0.22, 1.06, receiverRoot[2] + 0.18];

  let giverHand, recvHand, owner;
  if (u < 0.22) {
    giverHand = giverRest;
    recvHand = recvRest;
    owner = "giver";
  } else if (u < exchangeU) {
    const p = smooth((u - 0.22) / (exchangeU - 0.22));
    giverHand = lerp3(giverRest, [meetPoint[0] - 0.03, meetPoint[1], meetPoint[2]], p);
    recvHand = lerp3(recvRest, [meetPoint[0] + 0.03, meetPoint[1], meetPoint[2]], p);
    owner = "giver";
  } else if (u < 0.62) {
    // Contact hold window — zero gap transfer!
    giverHand = [meetPoint[0] - 0.025, meetPoint[1], meetPoint[2]];
    recvHand = [meetPoint[0] + 0.025, meetPoint[1], meetPoint[2]];
    owner = u < 0.57 ? "both_contact" : "receiver";
  } else {
    const p = smooth((u - 0.62) / 0.38);
    giverHand = lerp3([meetPoint[0] - 0.025, meetPoint[1], meetPoint[2]], giverRest, p);
    recvHand = lerp3([meetPoint[0] + 0.025, meetPoint[1], meetPoint[2]], [receiverRoot[0] - 0.16, 1.24, 0.24], p);
    owner = "receiver";
  }

  const giverIK = solveTwoBoneIK({ root: giverShoulder, target: giverHand, pole: [-0.2, -0.3, -1] });
  const recvIK = solveTwoBoneIK({ root: recvShoulder, target: recvHand, pole: [0.2, -0.3, -1] });
  const propPos = owner === "giver" ? giverIK.end : owner === "receiver" ? recvIK.end : lerp3(giverIK.end, recvIK.end, 0.5);
  const gapMeters = Math.hypot(giverIK.end[0] - recvIK.end[0], giverIK.end[1] - recvIK.end[1], giverIK.end[2] - recvIK.end[2]);

  return {
    template: "pass_paper",
    progress: Number(u.toFixed(4)),
    owner,
    propPos,
    contactGapMeters: Number(gapMeters.toFixed(4)),
    giverIK,
    recvIK,
    giverLookAt: u < 0.72 ? [receiverRoot[0], 1.54, receiverRoot[2]] : propPos,
    recvLookAt: u < 0.62 ? [giverRoot[0], 1.54, giverRoot[2]] : propPos,
    fingerPose: owner === "both_contact" ? "pinch_hold" : "relaxed_grip",
  };
}

export function evaluateInteractionTemplate(template, t, opts = {}) {
  if (template === "pass_paper") return evaluatePassPaper(t, opts);
  const root = opts.root || [0, 0, 0];
  const shoulder = [root[0] + 0.18, root[1] + 1.42, root[2] + 0.04];
  const presets = {
    hold_smartphone: [root[0] + 0.12, root[1] + 1.28, root[2] + 0.34],
    hold_cup:        [root[0] + 0.14, root[1] + 1.24, root[2] + 0.28],
    pickup_bag:      [root[0] + 0.24, root[1] + 0.88 + Math.sin(t * 2) * 0.03, root[2] + 0.10],
    sit_chair:       [root[0] + 0.20, root[1] + 0.96, root[2] + 0.22],
    wash_dishes:     [root[0] + Math.sin(t * 4.2) * 0.09, root[1] + 1.04 + Math.cos(t * 4.2) * 0.04, root[2] + 0.36],
    open_door:       [root[0] + 0.22, root[1] + 1.08, root[2] + 0.42],
    point_object:    opts.target || [root[0] + 0.38, root[1] + 1.48, root[2] + 0.42],
    handshake:       [root[0] + 0.28, root[1] + 1.15 + Math.sin(t * 8.0) * 0.035, root[2] + 0.38],
  };
  const tgt = presets[template] || presets.hold_cup;
  return {
    template: INTERACTION_TEMPLATES.includes(template) ? template : "hold_cup",
    owner: "actor",
    propPos: tgt,
    ik: solveTwoBoneIK({ root: shoulder, target: tgt, pole: [0.1, -0.4, -1] }),
  };
}
