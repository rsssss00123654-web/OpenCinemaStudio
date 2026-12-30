/**
 * explainer-video · core/runtime/motion-director-v10.js
 * Deterministic full-body motion layering (weight shift, breathing, conversational gestures,
 * foot grounding/locking, anti-robotic shoulder sway) driven strictly by `t`.
 */

export function evaluateIdleMotion(t = 0, { seed = 3, breathAmp = 0.012, swayAmp = 0.018 } = {}) {
  const b = Math.sin(t * 1.45 + seed) * breathAmp;
  const sway = Math.sin(t * 0.62 + seed * 1.7) * swayAmp;
  const headDrift = Math.sin(t * 0.48 + seed * 0.9) * 0.045;
  return {
    hipsOffset: [sway, Math.abs(b) * 0.25, 0],
    spinePitch: b * 1.6,
    shoulderRoll: sway * 1.2,
    headYaw: headDrift,
    footLocked: true,
    groundY: 0,
  };
}

export function evaluateWalkCycle(t = 0, { speedHz = 1.65, strideLen = 0.62, liftH = 0.08 } = {}) {
  const ph = t * speedHz * Math.PI * 2;
  const lSwing = Math.sin(ph);
  const rSwing = -lSwing;
  return {
    phase: Number(((ph / (Math.PI * 2)) % 1).toFixed(4)),
    leftFoot:  { z: Number((lSwing * strideLen * 0.5).toFixed(4)), y: Number((Math.max(0, Math.cos(ph)) * liftH).toFixed(4)), locked: Math.cos(ph) <= 0 },
    rightFoot: { z: Number((rSwing * strideLen * 0.5).toFixed(4)), y: Number((Math.max(0, -Math.cos(ph)) * liftH).toFixed(4)), locked: -Math.cos(ph) <= 0 },
    hipsBob: Number((Math.abs(Math.sin(ph)) * 0.032).toFixed(4)),
    torsoTwist: Number((lSwing * 0.09).toFixed(4)),
    leftArmSwing: Number((rSwing * 0.32).toFixed(4)),
    rightArmSwing: Number((lSwing * 0.32).toFixed(4)),
  };
}

export function evaluateConversationalGesture(t = 0, { speaking = false, energy = 0.65, seed = 7 } = {}) {
  const amp = speaking ? energy : energy * 0.15;
  return {
    rightHandLift: Number(((Math.sin(t * 3.1 + seed) * 0.5 + 0.5) * 0.18 * amp).toFixed(4)),
    leftHandLift: Number(((Math.cos(t * 2.4 + seed * 1.3) * 0.5 + 0.5) * 0.12 * amp).toFixed(4)),
    headNod: Number((Math.sin(t * 2.6 + seed * 0.5) * 0.08 * amp).toFixed(4)),
  };
}
