/**
 * explainer-video · core/runtime/camera-director.js
 * Reusable deterministic cinematic camera shot presets & word-aligned shot sequencer.
 * Every pose depends strictly on explicit frame timestamp `t` (zero Math.random / Date.now).
 */

export function easeOutCubic(x) {
  const c = Math.max(0, Math.min(1, x));
  return 1 - Math.pow(1 - c, 3);
}

export function easeInOutCubic(x) {
  const c = Math.max(0, Math.min(1, x));
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

export function easeInOutSine(x) {
  const c = Math.max(0, Math.min(1, x));
  return -(Math.cos(Math.PI * c) - 1) / 2;
}

const EASE_MAP = {
  linear: (x) => Math.max(0, Math.min(1, x)),
  easeOut: easeOutCubic,
  easeInOut: easeInOutCubic,
  sine: easeInOutSine,
};

function lerpVal(a, b, u) {
  return a + (b - a) * u;
}

function lerpVec(a, b, u) {
  return [lerpVal(a[0], b[0], u), lerpVal(a[1], b[1], u), lerpVal(a[2], b[2], u)];
}

/**
 * Deterministic subtle handheld/cinema breathing (strictly periodic in t).
 */
export function cameraBreath(t, amp = 0.03) {
  return [
    Math.sin(t * 0.71) * amp,
    Math.cos(t * 0.53) * amp * 0.7,
    Math.sin(t * 0.37) * amp * 0.4,
  ];
}

/**
 * Shot preset evaluator returning { pos, target, fov }.
 * Each shot spec: { id, start, end, from, to, targetFrom, targetTo, fovFrom, fovTo, ease, breathe }
 */
export function evaluateShotList(shots, t, defaultFov = 40) {
  let active = shots[shots.length - 1];
  for (const s of shots) {
    if (t >= s.start && t < s.end) {
      active = s;
      break;
    }
  }
  const dur = Math.max(1e-4, active.end - active.start);
  const rawU = Math.max(0, Math.min(1, (t - active.start) / dur));
  const easeFn = EASE_MAP[active.ease || "easeInOut"] || easeInOutCubic;
  const u = easeFn(rawU);

  const pos = lerpVec(active.from, active.to || active.from, u);
  const target = lerpVec(active.targetFrom, active.targetTo || active.targetFrom, u);
  const fov = lerpVal(active.fovFrom ?? defaultFov, active.fovTo ?? active.fovFrom ?? defaultFov, u);

  if (active.breathe) {
    const b = cameraBreath(t, active.breathe);
    pos[0] += b[0];
    pos[1] += b[1];
    pos[2] += b[2];
  }

  return {
    shot: active,
    shotId: active.id,
    localT: t - active.start,
    progress: rawU,
    pos,
    target,
    fov,
  };
}

/**
 * Word-level timestamp lookup inside caption cues array.
 */
export function findWordTimestamp(cues, substring, fallback) {
  for (const cue of cues || []) {
    for (const w of cue.words || []) {
      if ((w.text || "").includes(substring)) return Number(w.start);
    }
  }
  return fallback;
}

/**
 * Draws a crisp architectural leader-line annotation anchored to a projected 3D point.
 * Keeps labels clean, mobile-readable, and free of internal developer jargon.
 */
export function drawLeaderCallout(ctx, { x, y, lx, ly, title, subtitle = null, color = "#38BDF8", alpha = 1.0, align = "left", fontDisp = "sans-serif", fontMono = "monospace" }) {
  if (alpha <= 0.02) return;
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));

  // Anchor dot
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.65)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, 11, 0, Math.PI * 2);
  ctx.stroke();

  // Elbow leader line
  const elbowX = align === "left" ? lx - 16 : lx + 16;
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(elbowX, ly);
  ctx.lineTo(lx, ly);
  ctx.stroke();

  // Crisp subtle backing pill behind text for high contrast
  ctx.font = `700 22px ${fontMono}`;
  const tw = ctx.measureText(title).width;
  ctx.font = `500 18px ${fontDisp}`;
  const sw = subtitle ? ctx.measureText(subtitle).width : 0;
  const bw = Math.max(tw, sw) + 26;
  const bh = subtitle ? 58 : 34;
  const bx = align === "left" ? lx + 6 : lx - bw - 6;
  const by = ly - bh / 2;

  ctx.fillStyle = "rgba(10, 16, 28, 0.78)";
  ctx.beginPath();
  ctx.roundRect(bx, by, bw, bh, 8);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.14)";
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = color;
  ctx.font = `700 20px ${fontMono}`;
  ctx.fillText(title, bx + 13, subtitle ? ly - 11 : ly);
  if (subtitle) {
    ctx.fillStyle = "#E2E8F0";
    ctx.font = `500 17px ${fontDisp}`;
    ctx.fillText(subtitle, bx + 13, ly + 13);
  }
  ctx.restore();
}

/** Deterministic orbital camera path around `center` at `radius` and `elevation`. */
export function orbitShot({ center = [0, 0, 0], radius = 8, elevation = 1.8, angleStart = -0.6, angleEnd = 0.6, u = 0, ease = "easeInOut" } = {}) {
  const k = (EASE_MAP[ease] || easeInOutCubic)(u);
  const ang = lerpVal(angleStart, angleEnd, k);
  return {
    pos: [center[0] + Math.sin(ang) * radius, center[1] + elevation, center[2] + Math.cos(ang) * radius],
    target: [...center],
  };
}

/** Deterministic vertical crane sweep revealing scale or internal cutaway. */
export function craneShot({ x = 0, z = 9, yStart = -0.5, yEnd = 4.2, targetStart = [0, 0, 0], targetEnd = [0, 0.5, 0], u = 0 } = {}) {
  const k = easeInOutCubic(u);
  return {
    pos: [x, lerpVal(yStart, yEnd, k), z],
    target: lerpVec(targetStart, targetEnd, k),
  };
}

/** Smooth deterministic exploded-view separation factor (0 assembled -> 1 exploded -> 0). */
export function explodedFactor(t, start, peakStart, peakEnd, end) {
  if (t <= start || t >= end) return 0;
  if (t < peakStart) return easeInOutCubic((t - start) / Math.max(1e-4, peakStart - start));
  if (t <= peakEnd) return 1;
  return 1 - easeInOutCubic((t - peakEnd) / Math.max(1e-4, end - peakEnd));
}

/** Subtle rule-of-thirds target offset keeping vertical 9:16 subject clear of subtitles. */
export function ruleOfThirdsOffset(target, { isPortrait = true, verticalLift = 0.35 } = {}) {
  return [target[0], target[1] - (isPortrait ? verticalLift : 0), target[2]];
}

// =========================================================================
// V10 Intelligent Cinematic Camera Director (100% backward compatible!)
// =========================================================================

export const SHOT_TYPES_V10 = Object.freeze([
  "establishing", "medium", "closeup", "extreme_closeup",
  "ots_left", "ots_right", "two_shot", "reaction", "insert", "tracking",
]);

/** Build a classic 180-degree-line-safe dialogue shot preset around two actors. */
export function buildDialogueShotPreset(shotType = "two_shot", {
  actorA = [-0.55, 1.52, 0],
  actorB = [0.55, 1.52, 0],
  side = 1, // +1 stays on front side of 180-degree line
  isPortrait = true,
} = {}) {
  const midX = (actorA[0] + actorB[0]) * 0.5;
  const midY = (actorA[1] + actorB[1]) * 0.5;
  const distScale = isPortrait ? 1.18 : 0.95;
  const zSide = Math.abs(side) > 0 ? Math.sign(side) : 1;

  const map = {
    establishing:    { pos: [midX, midY + 0.35, 4.8 * zSide * distScale], target: [midX, midY - 0.18, 0], fov: 44 },
    two_shot:        { pos: [midX, midY + 0.08, 3.15 * zSide * distScale], target: [midX, midY - 0.18, 0], fov: 40 },
    medium:          { pos: [actorA[0], actorA[1] + 0.04, 2.25 * zSide * distScale], target: [actorA[0], actorA[1] - 0.10, 0], fov: 38 },
    closeup:         { pos: [actorA[0] + 0.08, actorA[1] + 0.02, 1.32 * zSide], target: [actorA[0], actorA[1] + 0.02, 0], fov: 34 },
    extreme_closeup: { pos: [actorA[0], actorA[1] + 0.03, 0.78 * zSide], target: [actorA[0], actorA[1] + 0.03, 0], fov: 30 },
    ots_left:        { pos: [actorA[0] - 0.42, actorA[1] + 0.12, 1.15 * zSide], target: [actorB[0], actorB[1], 0], fov: 38 },
    ots_right:       { pos: [actorB[0] + 0.42, actorB[1] + 0.12, 1.15 * zSide], target: [actorA[0], actorA[1], 0], fov: 38 },
    reaction:        { pos: [actorB[0] - 0.12, actorB[1] + 0.02, 1.48 * zSide], target: [actorB[0], actorB[1], 0], fov: 35 },
    insert:          { pos: [midX, midY - 0.25, 1.15 * zSide], target: [midX, midY - 0.34, 0.18], fov: 34 },
    tracking:        { pos: [midX + 0.45, midY + 0.10, 3.0 * zSide * distScale], target: [midX, midY - 0.12, 0], fov: 40 },
  };
  const cfg = map[shotType] || map.two_shot;
  return { shotType, ...cfg, axisSide: zSide };
}

/**
 * Automated 9:16 portrait framing & continuity warnings (screen-space Y in 0..1920).
 */
export function analyzePortraitFraming({
  faceBoxes = [],      // [{ id, x0, y0, x1, y1 }] in pixels
  propBoxes = [],      // [{ id, x0, y0, x1, y1 }]
  captionTopY = 1540,
  width = 1080,
  height = 1920,
  shotSequence = [],   // [{ id, shotType, axisSide }]
  cameraPos = null,
  obstacles = [],      // [{ id, min: [x,y,z], max: [x,y,z] }]
} = {}) {
  const warnings = [];
  for (const f of faceBoxes) {
    if (f.x0 < 16 || f.x1 > width - 16 || f.y0 < 16 || f.y1 > height - 16) {
      warnings.push({ code: "face_clipping", target: f.id, detail: f });
    }
    if (f.y1 > captionTopY) {
      warnings.push({ code: "caption_overlap", target: f.id, detail: { faceBottomY: f.y1, captionTopY } });
    }
    if (f.y0 > height * 0.45) {
      warnings.push({ code: "excessive_headroom", target: f.id, detail: { faceTopY: f.y0 } });
    }
  }
  for (const p of propBoxes) {
    if (p.x0 < 0 || p.x1 > width || p.y0 < 0 || p.y1 > height) {
      warnings.push({ code: "partial_prop", target: p.id, detail: p });
    }
  }
  for (let i = 1; i < shotSequence.length; i++) {
    const prev = shotSequence[i - 1], cur = shotSequence[i];
    if (prev.shotType && cur.shotType && prev.shotType === cur.shotType) {
      warnings.push({ code: "repetitive_angle", target: cur.id, detail: { shotType: cur.shotType } });
    }
    if (prev.axisSide && cur.axisSide && prev.axisSide !== cur.axisSide) {
      warnings.push({ code: "line_180_crossed", target: cur.id });
    }
  }
  if (cameraPos) {
    for (const o of obstacles) {
      if (
        cameraPos[0] >= o.min[0] && cameraPos[0] <= o.max[0] &&
        cameraPos[1] >= o.min[1] && cameraPos[1] <= o.max[1] &&
        cameraPos[2] >= o.min[2] && cameraPos[2] <= o.max[2]
      ) {
        warnings.push({ code: "camera_intersection", target: o.id });
      }
    }
  }
  return { ok: warnings.length === 0, warningCount: warnings.length, warnings };
}
