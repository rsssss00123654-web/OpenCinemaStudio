/**
 * explainer-video · core/runtime/editorial-motion.js
 * V5 Original Deterministic Editorial Motion Graphics Library (unified-canvas safe).
 *
 * Zero external DOM nodes — renders cleanly inside ExplainerStage's single canvas
 * so WebCodecs VideoEncoder & canvas.toDataURL capture ALL typography & graphics losslessly!
 * Zero Math.random() / Date.now() — strictly pure functions of `t`.
 */

const clamp01 = (x) => Math.max(0, Math.min(1, x));
const easeOutExpo = (x) => (x >= 1 ? 1 : 1 - Math.pow(2, -10 * clamp01(x)));
const easeOutCubic = (x) => 1 - Math.pow(1 - clamp01(x), 3);
const easeInOutCubic = (x) => {
  const c = clamp01(x);
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
};

/** Animated architectural L-corner brackets framing a subject or viewport safe region. */
export function drawCornerBrackets(ctx, { x, y, w, h, size = 34, lineWidth = 2.5, color = "#F59E0B", progress = 1.0, alpha = 1.0 } = {}) {
  const p = easeOutCubic(progress);
  if (p <= 0.01 || alpha <= 0.01) return;
  const s = size * p;
  ctx.save();
  ctx.globalAlpha = clamp01(alpha);
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = "square";
  const corners = [
    [[x, y + s], [x, y], [x + s, y]],
    [[x + w - s, y], [x + w, y], [x + w, y + s]],
    [[x, y + h - s], [x, y + h], [x + s, y + h]],
    [[x + w - s, y + h], [x + w, y + h], [x + w, y + h - s]],
  ];
  for (const [[x0, y0], [x1, y1], [x2, y2]] of corners) {
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  }
  ctx.restore();
}

/** Editorial sweeping highlight bar behind text or section headers. */
export function drawHighlightBar(ctx, { x, y, w, h, color = "rgba(245,158,11,0.28)", accentColor = "#F59E0B", progress = 1.0, radius = 6 } = {}) {
  const p = easeOutExpo(progress);
  if (p <= 0.01) return;
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.roundRect(x, y, Math.max(4, w * p), h, radius); ctx.fill();
  ctx.fillStyle = accentColor;
  ctx.fillRect(x, y, 4, h);
  ctx.restore();
}

/** Clip-masked editorial text reveal (vertical slide + opacity settle). */
export function drawEditorialReveal(ctx, { text, x, y, font, color = "#F8FAFC", progress = 1.0, align = "left", lineHeight = 56, maxWidth = 920 } = {}) {
  const p = easeOutCubic(progress);
  if (p <= 0.01) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x - (align === "center" ? maxWidth / 2 : 0) - 8, y - lineHeight, maxWidth + 16, lineHeight * 1.45);
  ctx.clip();
  ctx.globalAlpha = clamp01(p * 1.15);
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = "alphabetic";
  ctx.fillText(text, x, y + (1 - p) * lineHeight * 0.65, maxWidth);
  ctx.restore();
}

/** Documentary lower third with animated accent bar, title, and subtitle. */
export function drawLowerThird(ctx, { x = 72, y = 1430, title, subtitle = "", accent = "#F59E0B", progress = 1.0, alpha = 1.0, fontTitle = "700 32px sans-serif", fontSub = "500 21px monospace" } = {}) {
  const p = easeOutCubic(progress);
  if (p <= 0.01 || alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = clamp01(alpha * p);
  ctx.font = fontTitle;
  const tw = ctx.measureText(title).width;
  ctx.font = fontSub;
  const sw = subtitle ? ctx.measureText(subtitle).width : 0;
  const bw = Math.max(tw, sw) + 52;
  const bh = subtitle ? 86 : 56;
  const slideX = (1 - p) * -28;
  ctx.translate(slideX, 0);

  ctx.fillStyle = "rgba(8, 12, 20, 0.84)";
  ctx.beginPath(); ctx.roundRect(x, y, bw * (0.25 + 0.75 * p), bh, 10); ctx.fill();
  ctx.fillStyle = accent;
  ctx.fillRect(x, y + 8, 5, bh - 16);

  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillStyle = "#F8FAFC";
  ctx.font = fontTitle;
  ctx.fillText(title, x + 22, y + 14);
  if (subtitle) {
    ctx.fillStyle = "#CBD5E1";
    ctx.font = fontSub;
    ctx.fillText(subtitle, x + 22, y + 52);
  }
  ctx.restore();
}

/** Editorial metric/gauge card (e.g., BYPASS RATIO, PRESSURE, THRUST). */
export function drawMetricCard(ctx, { x, y, w = 310, h = 112, label, value, unit = "", fillRatio = 0.0, accent = "#38BDF8", progress = 1.0, fontMono = "monospace", fontDisp = "sans-serif" } = {}) {
  const p = easeOutCubic(progress);
  if (p <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = clamp01(p);
  ctx.translate(0, (1 - p) * 18);
  ctx.fillStyle = "rgba(9, 14, 24, 0.82)";
  ctx.strokeStyle = "rgba(255,255,255,0.14)";
  ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 14); ctx.fill(); ctx.stroke();

  ctx.textAlign = "left"; ctx.textBaseline = "top";
  ctx.fillStyle = accent;
  ctx.font = `700 17px ${fontMono}`;
  ctx.fillText(label, x + 20, y + 16);

  ctx.fillStyle = "#F8FAFC";
  ctx.font = `800 38px ${fontDisp}`;
  const vw = ctx.measureText(value).width;
  ctx.fillText(value, x + 20, y + 40);
  if (unit) {
    ctx.fillStyle = "#94A3B8";
    ctx.font = `600 19px ${fontMono}`;
    ctx.fillText(unit, x + 28 + vw, y + 55);
  }
  // Animated progress bar
  const barX = x + 20, barY = y + h - 18, barW = w - 40;
  ctx.fillStyle = "rgba(148,163,184,0.22)";
  ctx.beginPath(); ctx.roundRect(barX, barY, barW, 6, 3); ctx.fill();
  ctx.fillStyle = accent;
  ctx.beginPath(); ctx.roundRect(barX, barY, Math.max(4, barW * clamp01(fillRatio) * p), 6, 3); ctx.fill();
  ctx.restore();
}

/** Animated cursor pointer with subtle click ripple. */
export function drawCursorPointer(ctx, { x, y, clickProgress = 0.0, color = "#F8FAFC", accent = "#38BDF8" } = {}) {
  ctx.save();
  if (clickProgress > 0 && clickProgress < 1) {
    const r = 8 + clickProgress * 32;
    ctx.strokeStyle = accent;
    ctx.globalAlpha = 1 - clickProgress;
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
    ctx.globalAlpha = 1;
  }
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.strokeStyle = "#0F172A";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(0, 26); ctx.lineTo(7, 20);
  ctx.lineTo(13, 31); ctx.lineTo(17, 29); ctx.lineTo(11, 18); ctx.lineTo(20, 18);
  ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.restore();
}

/** Cinematic title sequence card with thin rule lines & tracking settle. */
export function drawTitleSequence(ctx, { W, H, eyebrow = "", title, subtitle = "", accent = "#F59E0B", progress = 1.0, fadeOut = 0.0, fontHi = "sans-serif", fontMono = "monospace" } = {}) {
  const pin = easeOutCubic(progress);
  const alpha = clamp01(pin) * (1 - clamp01(fadeOut));
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  // Soft top/bottom readability gradient (keeps 3D engine visible behind!)
  const g = ctx.createLinearGradient(0, 0, 0, H * 0.42);
  g.addColorStop(0, "rgba(6,10,18,0.88)");
  g.addColorStop(0.62, "rgba(6,10,18,0.62)");
  g.addColorStop(1, "rgba(6,10,18,0.0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H * 0.42);

  const cx = W / 2;
  const lineW = 190 * pin;
  ctx.fillStyle = accent;
  ctx.fillRect(cx - lineW / 2, 168, lineW, 3);

  if (eyebrow) {
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillStyle = accent;
    ctx.font = `700 20px ${fontMono}`;
    ctx.fillText(eyebrow, cx, 144);
  }
  ctx.textAlign = "center"; ctx.textBaseline = "top";
  ctx.fillStyle = "#F8FAFC";
  ctx.font = `800 56px ${fontHi}`;
  ctx.shadowColor = "rgba(0,0,0,0.65)"; ctx.shadowBlur = 18;
  ctx.fillText(title, cx, 188 + (1 - pin) * 18, W - 120);
  if (subtitle) {
    ctx.shadowBlur = 8;
    ctx.fillStyle = "#E2E8F0";
    ctx.font = `600 28px ${fontHi}`;
    ctx.fillText(subtitle, cx, 268 + (1 - pin) * 12, W - 140);
  }
  ctx.restore();
}

/** Smooth cinematic wipe / flash transition between major acts. */
export function drawEditorialTransition(ctx, { W, H, progress = 0.0, style = "dip_dark", color = "#070B14" } = {}) {
  const p = clamp01(progress);
  if (p <= 0 || p >= 1) return;
  ctx.save();
  if (style === "dip_dark") {
    const a = Math.sin(p * Math.PI);
    ctx.fillStyle = color;
    ctx.globalAlpha = a * 0.88;
    ctx.fillRect(0, 0, W, H);
  } else if (style === "wipe_horizontal") {
    const x = easeInOutCubic(p) * W;
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.92;
    ctx.fillRect(x - 160, 0, 160, H);
  }
  ctx.restore();
}

/** Word-by-word animated Devanagari/Latin captions with restrained amber/cyan highlight. */
export function drawKineticCaptions(ctx, cues, t, W, H, { fontHi = "'Noto Sans Devanagari', sans-serif", accent = "#F59E0B", bottomY = 1650 } = {}) {
  let active = null;
  for (const cue of cues || []) {
    if (t >= cue.start - 0.05 && t <= cue.end + 0.14) { active = cue; break; }
  }
  if (!active) return;

  const words = active.words && active.words.length ? active.words : [{ text: active.text, start: active.start, end: active.end }];
  // Chunk long captions into readable 4–5 word mobile lines
  const MAX_W = W - 140;
  ctx.save();
  ctx.font = `700 42px ${fontHi}`;
  const activeIdx = words.findIndex((w) => t >= w.start - 0.04 && t <= w.end + 0.18);
  const anchorIdx = activeIdx >= 0 ? activeIdx : 0;
  const pageSize = 5;
  const pageStart = Math.floor(anchorIdx / pageSize) * pageSize;
  const slice = words.slice(pageStart, pageStart + pageSize);

  const spaceW = ctx.measureText(" ").width;
  const widths = slice.map((w) => ctx.measureText(w.text).width);
  const totalW = widths.reduce((a, b) => a + b, 0) + Math.max(0, slice.length - 1) * spaceW;
  const scale = totalW > MAX_W ? MAX_W / totalW : 1.0;

  const pillW = Math.min(W - 88, totalW * scale + 54);
  const pillH = 74;
  const pillX = (W - pillW) / 2;
  const pillY = bottomY - pillH / 2;

  ctx.fillStyle = "rgba(7, 11, 18, 0.86)";
  ctx.strokeStyle = "rgba(255,255,255,0.14)";
  ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.roundRect(pillX, pillY, pillW, pillH, 16); ctx.fill(); ctx.stroke();

  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  let curX = (W - totalW * scale) / 2;
  ctx.translate(curX, bottomY);
  ctx.scale(scale, scale);
  let dx = 0;
  for (let i = 0; i < slice.length; i++) {
    const w = slice[i];
    const isCurrent = t >= w.start - 0.04 && t <= w.end + 0.12;
    const isPast = t > w.end + 0.12;
    ctx.fillStyle = isCurrent ? accent : isPast ? "#F8FAFC" : "rgba(226,232,240,0.68)";
    ctx.fillText(w.text, dx, 0);
    dx += widths[i] + spaceW;
  }
  ctx.restore();
}

// =========================================================================
// V7 REUSABLE DOCUMENTARY MOTION GRAPHICS & SCIENTIFIC INFOGRAPHICS
// (Mobile-first typography, high contrast, unified-canvas WebCodecs safe!)
// =========================================================================

/** Larger 52px mobile-first kinetic Hindi captions with animated underline sweep. */
export function drawV7KineticCaptions(ctx, cues, t, W, H, {
  fontHi = "'Noto Sans Devanagari', sans-serif",
  accent = "#F59E0B",
  bottomY = 1650,
  pageSize = 4,
} = {}) {
  let active = null;
  for (const cue of cues || []) {
    if (t >= cue.start - 0.05 && t <= cue.end + 0.14) { active = cue; break; }
  }
  if (!active) return;

  const words = active.words && active.words.length
    ? active.words
    : [{ text: active.text, start: active.start, end: active.end }];
  const activeIdx = Math.max(0, words.findIndex((w) => t >= w.start - 0.04 && t <= w.end + 0.18));
  const pageStart = Math.floor(activeIdx / pageSize) * pageSize;
  const slice = words.slice(pageStart, pageStart + pageSize);

  ctx.save();
  ctx.font = `800 52px ${fontHi}`;
  const MAX_W = W - 124;
  const spW = ctx.measureText(" ").width;
  const ws = slice.map((w) => ctx.measureText(w.text).width);
  const totW = ws.reduce((a, b) => a + b, 0) + Math.max(0, slice.length - 1) * spW;
  const scale = totW > MAX_W ? MAX_W / totW : 1.0;

  const pillW = Math.min(W - 60, totW * scale + 70);
  const pillH = 98;
  const px = (W - pillW) / 2;
  const py = bottomY - pillH / 2;

  ctx.shadowColor = "rgba(0,0,0,0.65)";
  ctx.shadowBlur = 22;
  ctx.fillStyle = "rgba(5, 9, 17, 0.88)";
  ctx.strokeStyle = "rgba(255,255,255,0.20)";
  ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.roundRect(px, py, pillW, pillH, 22); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.stroke();

  ctx.textAlign = "left"; ctx.textBaseline = "middle";
  ctx.translate((W - totW * scale) / 2, bottomY);
  ctx.scale(scale, scale);
  let dx = 0;
  for (let i = 0; i < slice.length; i++) {
    const w = slice[i];
    const cur = t >= w.start - 0.04 && t <= w.end + 0.12;
    const past = t > w.end + 0.12;
    ctx.fillStyle = cur ? accent : past ? "#FFFFFF" : "rgba(226,232,240,0.68)";
    ctx.fillText(w.text, dx, -2);
    if (cur) {
      const wp = clamp01((t - w.start) / Math.max(0.08, w.end - w.start));
      ctx.fillStyle = accent;
      ctx.fillRect(dx, 30, ws[i] * wp, 4);
    }
    dx += ws[i] + spW;
  }
  ctx.restore();
}

/** High-legibility editorial callout card (fixes V6 small-label critique!). */
export function drawFramelessCard(ctx, {
  x = 64, y = 132, eyebrow = "", title = "", subtitle = "",
  accent = "#F59E0B", progress = 1.0, alpha = 1.0,
  fontMono = "monospace", fontHi = "sans-serif", fontDisp = "sans-serif",
  maxW = 940,
} = {}) {
  const p = easeOutCubic(progress);
  if (p <= 0.01 || alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = clamp01(alpha * p);
  ctx.translate((1 - p) * -22, 0);

  ctx.fillStyle = "rgba(5, 9, 18, 0.72)";
  ctx.beginPath(); ctx.roundRect(x, y, maxW, subtitle ? 132 : 96, 14); ctx.fill();
  ctx.fillStyle = accent;
  ctx.fillRect(x, y + 14, 6, (subtitle ? 132 : 96) - 28);

  ctx.textAlign = "left"; ctx.textBaseline = "top";
  if (eyebrow) {
    ctx.fillStyle = accent;
    ctx.font = `800 22px ${fontMono}`;
    ctx.fillText(eyebrow, x + 28, y + 16);
  }
  ctx.fillStyle = "#F8FAFC";
  ctx.font = `800 38px ${fontHi || fontDisp}`;
  ctx.fillText(title, x + 28, y + (eyebrow ? 46 : 18), maxW - 48);
  if (subtitle) {
    ctx.fillStyle = "#CBD5E1";
    ctx.font = `600 24px ${fontDisp}`;
    ctx.fillText(subtitle, x + 28, y + 92, maxW - 48);
  }
  ctx.restore();
}

/** Documentary archival photo plate (e.g., real EHT M87* / Sgr A* observations) with Ken Burns zoom. */
export function drawArchivalPhotoPlate(ctx, img, {
  W = 1080, H = 1920, u = 0,
  title = "", credit = "", note = "", accent = "#F59E0B",
  fontHi = "sans-serif", fontMono = "monospace",
  boxY = 390, boxH = 920,
} = {}) {
  if (!img || !img.complete || !img.naturalWidth) return;
  const p = clamp01(u);
  const boxX = 64, boxW = W - 128;

  ctx.save();
  // Deep ambient space backdrop
  ctx.fillStyle = "#04060B";
  ctx.fillRect(0, 0, W, H);

  // Softly framed square/rect photo with subtle Ken Burns push-in
  ctx.save();
  ctx.beginPath(); ctx.roundRect(boxX, boxY, boxW, boxH, 24); ctx.clip();
  const scale = 1.04 + 0.10 * p;
  const iw = img.naturalWidth, ih = img.naturalHeight;
  const ir = iw / ih, br = boxW / boxH;
  let dw, dh;
  if (ir > br) { dh = boxH * scale; dw = dh * ir; }
  else { dw = boxW * scale; dh = dw / ir; }
  const dx = boxX + (boxW - dw) / 2 + (p - 0.5) * -18;
  const dy = boxY + (boxH - dh) / 2;
  ctx.drawImage(img, dx, dy, dw, dh);
  ctx.restore();

  // Crisp subtle border & corner ticks
  ctx.strokeStyle = "rgba(255,255,255,0.22)";
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(boxX, boxY, boxW, boxH, 24); ctx.stroke();
  drawCornerBrackets(ctx, { x: boxX - 10, y: boxY - 10, w: boxW + 20, h: boxH + 20, size: 34, color: accent, progress: 1.0 });

  // Clear archival label & license credit
  if (title) {
    ctx.textAlign = "left"; ctx.textBaseline = "top";
    ctx.fillStyle = accent;
    ctx.font = `800 22px ${fontMono}`;
    ctx.fillText("ACTUAL RADIO OBSERVATION · EHT", boxX, boxY - 100);
    ctx.fillStyle = "#F8FAFC";
    ctx.font = `800 44px ${fontHi}`;
    ctx.fillText(title, boxX, boxY - 68);
  }
  if (credit) {
    ctx.fillStyle = "rgba(203,213,225,0.88)";
    ctx.font = `600 21px ${fontMono}`;
    ctx.textAlign = "center";
    ctx.fillText(credit, W / 2, boxY + boxH + 24);
  }
  if (note) {
    ctx.fillStyle = "#FCD34D";
    ctx.font = `700 22px ${fontMono}`;
    ctx.textAlign = "center";
    ctx.fillText(note, W / 2, boxY + boxH + 58);
  }
  ctx.restore();
}

/** Synchronized dual-clock gravitational time dilation infographic. */
export function drawDualClockComparison(ctx, {
  W = 1080, y = 980, progress = 1.0, simTime = 0, dilationFactor = 0.22,
  fontHi = "sans-serif", fontMono = "monospace",
} = {}) {
  const p = easeOutCubic(progress);
  if (p <= 0.02) return;
  const cardW = 456, cardH = 440, gap = 40;
  const xL = (W - (cardW * 2 + gap)) / 2;
  const xR = xL + cardW + gap;

  const drawClock = (x, label, sub, rate, accent, seconds) => {
    ctx.save();
    ctx.globalAlpha = p;
    ctx.translate(0, (1 - p) * 28);
    ctx.fillStyle = "rgba(6, 10, 20, 0.88)";
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.roundRect(x, y, cardW, cardH, 24); ctx.fill(); ctx.stroke();

    ctx.textAlign = "center"; ctx.textBaseline = "top";
    ctx.fillStyle = accent;
    ctx.font = `800 22px ${fontMono}`;
    ctx.fillText(label, x + cardW / 2, y + 26);

    const cx = x + cardW / 2, cy = y + 205, rad = 112;
    ctx.strokeStyle = "rgba(255,255,255,0.22)";
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2); ctx.stroke();
    // 12 tick marks
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
      const r0 = i % 3 === 0 ? rad - 20 : rad - 12;
      ctx.strokeStyle = i % 3 === 0 ? "#F8FAFC" : "rgba(255,255,255,0.45)";
      ctx.lineWidth = i % 3 === 0 ? 4 : 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a) * (rad - 4), cy + Math.sin(a) * (rad - 4));
      ctx.stroke();
    }
    // Sweeping second hand
    const handA = seconds * Math.PI * 0.55 - Math.PI / 2;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(handA) * (rad - 24), cy + Math.sin(handA) * (rad - 24));
    ctx.stroke();
    ctx.fillStyle = "#F8FAFC";
    ctx.beginPath(); ctx.arc(cx, cy, 8, 0, Math.PI * 2); ctx.fill();

    // Digital readout
    ctx.fillStyle = "#F8FAFC";
    ctx.font = `800 34px ${fontMono}`;
    const mm = String(Math.floor(seconds / 60)).padStart(2, "0");
    const ss = (seconds % 60).toFixed(1).padStart(4, "0");
    ctx.fillText(`${mm}:${ss}`, cx, y + 340);
    ctx.fillStyle = "#CBD5E1";
    ctx.font = `600 22px ${fontHi}`;
    ctx.fillText(sub, cx, y + 388);
    ctx.restore();
  };

  drawClock(xL, "FAR OBSERVER", "समय सामान्य (तेज़)", 1.0, "#38BDF8", simTime * 2.4);
  drawClock(xR, "NEAR HORIZON", "दूर से दिखता है धीमा", dilationFactor, "#F59E0B", simTime * 2.4 * dilationFactor);
}

/** Mass-dependent Tidal Force / Spaghettification comparison diagram. */
export function drawTidalForceDiagram(ctx, {
  W = 1080, y = 440, progress = 1.0, t = 0,
  fontHi = "sans-serif", fontMono = "monospace",
} = {}) {
  const p = easeOutCubic(progress);
  if (p <= 0.02) return;
  const x = 64, w = W - 128, h = 920;
  ctx.save();
  ctx.globalAlpha = p;
  ctx.fillStyle = "rgba(5, 9, 18, 0.88)";
  ctx.strokeStyle = "rgba(56,189,248,0.28)";
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 26); ctx.fill(); ctx.stroke();

  ctx.textAlign = "center"; ctx.textBaseline = "top";
  ctx.fillStyle = "#F59E0B";
  ctx.font = `800 24px ${fontMono}`;
  ctx.fillText("TIDAL GRADIENT AT EVENT HORIZON  ·  Δg ∝ M / r³", W / 2, y + 32);

  // Two side-by-side panels: Stellar-Mass vs Supermassive
  const colW = (w - 96) / 2;
  const drawPanel = (px, title, subtitle, stretch, bhR, color, badge) => {
    const cx = px + colW / 2;
    ctx.fillStyle = "rgba(255,255,255,0.04)";
    ctx.beginPath(); ctx.roundRect(px, y + 92, colW, 760, 18); ctx.fill();
    ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.stroke();

    ctx.fillStyle = color;
    ctx.font = `800 28px ${fontHi}`;
    ctx.fillText(title, cx, y + 120);
    ctx.fillStyle = "#CBD5E1";
    ctx.font = `600 21px ${fontMono}`;
    ctx.fillText(subtitle, cx, y + 162);

    // Event horizon arc at bottom
    const bhCy = y + 730;
    ctx.fillStyle = "#020408";
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(cx, bhCy, bhR, Math.PI, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = color;
    ctx.font = `700 18px ${fontMono}`;
    ctx.fillText("EVENT HORIZON", cx, bhCy - 30);

    // Falling test body stretched according to mass-dependent tidal force!
    const bobY = y + 365 + Math.sin(t * 1.4) * 14;
    const hBody = 80 * stretch;
    const wBody = 58 / Math.sqrt(stretch);
    ctx.fillStyle = "#F8FAFC";
    ctx.beginPath(); ctx.ellipse(cx, bobY, wBody / 2, hBody / 2, 0, 0, Math.PI * 2); ctx.fill();

    // Strong/weak pulling arrows on feet vs head
    const drawArr = (ay, dy, txt) => {
      ctx.strokeStyle = color; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(cx, ay); ctx.lineTo(cx, ay + dy); ctx.stroke();
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.moveTo(cx, ay + dy + 14); ctx.lineTo(cx - 12, ay + dy - 4); ctx.lineTo(cx + 12, ay + dy - 4); ctx.closePath(); ctx.fill();
      ctx.font = `700 18px ${fontMono}`;
      ctx.fillText(txt, cx + 64, ay + dy * 0.4);
    };
    drawArr(bobY + hBody / 2 + 8, stretch > 2 ? 78 : 34, stretch > 2 ? "HUGE PULL" : "GENTLE");
    drawArr(bobY - hBody / 2 - 48, stretch > 2 ? 26 : 30, stretch > 2 ? "WEAK" : "SIMILAR");

    ctx.fillStyle = color;
    ctx.font = `800 24px ${fontHi}`;
    ctx.fillText(badge, cx, y + 790);
  };

  drawPanel(x + 32, "स्टेलर-मास", "~10× सूर्य (छोटा Rₛ)", 2.75, 118, "#EF4444", "बाहर ही टूट जाता है!");
  drawPanel(x + 64 + colW, "सुपरमैसिव", "~10⁹× सूर्य (विशाल Rₛ)", 1.06, 178, "#38BDF8", "अंदर जाना संभव*");

  ctx.fillStyle = "rgba(203,213,225,0.75)";
  ctx.font = `600 18px ${fontMono}`;
  ctx.fillText("*Event horizon crossing survivable initially; escape still impossible.", W / 2, y + 876);
  ctx.restore();
}

/** Educational Black Hole Shadow vs Event Horizon vs Photon Sphere schematic. */
export function drawAnatomyDiagram(ctx, {
  W = 1080, y = 410, progress = 1.0,
  fontHi = "sans-serif", fontMono = "monospace",
} = {}) {
  const p = easeOutCubic(progress);
  if (p <= 0.02) return;
  const cx = W / 2, cy = y + 390;
  ctx.save();
  ctx.globalAlpha = p;

  // Crisp subtle dark backing card so rings & labels read clearly over bright disks
  ctx.fillStyle = "rgba(4, 7, 15, 0.84)";
  ctx.strokeStyle = "rgba(255,255,255,0.18)";
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(64, y + 36, W - 128, 760, 26); ctx.fill(); ctx.stroke();

  // Outer observed shadow (~2.6 R_s)
  const rShadow = 210 * p;
  ctx.fillStyle = "rgba(4, 6, 12, 0.88)";
  ctx.strokeStyle = "#F59E0B";
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(cx, cy, rShadow, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

  // Photon sphere (1.5 R_s)
  const rPhoton = rShadow * (1.5 / 2.6);
  ctx.setLineDash([12, 10]);
  ctx.strokeStyle = "#FDE68A";
  ctx.lineWidth = 3.5;
  ctx.beginPath(); ctx.arc(cx, cy, rPhoton, 0, Math.PI * 2); ctx.stroke();

  // True Event Horizon (1.0 R_s)
  const rHorizon = rShadow * (1.0 / 2.6);
  ctx.setLineDash([]);
  ctx.fillStyle = "#000000";
  ctx.strokeStyle = "#38BDF8";
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(cx, cy, rHorizon, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

  // Clean vertical-safe callouts (lines terminate neatly clear of text!)
  const callSafe = (px, py, tx, ty, align, text, sub, color) => {
    ctx.strokeStyle = color; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(tx, ty); ctx.stroke();
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(px, py, 7, 0, Math.PI * 2); ctx.fill();
    ctx.textAlign = align;
    ctx.textBaseline = "middle";
    const off = align === "left" ? 12 : align === "right" ? -12 : 0;
    const textShiftY = ty < cy ? -38 : 34;
    ctx.font = `800 30px ${fontHi}`;
    ctx.fillText(text, tx + off, ty + textShiftY - 14);
    ctx.fillStyle = "#E2E8F0";
    ctx.font = `600 22px ${fontMono}`;
    ctx.fillText(sub, tx + off, ty + textShiftY + 20);
  };
  callSafe(cx - rShadow * 0.65, cy - rShadow * 0.76, cx - 220, cy - rShadow - 62, "center", "OBSERVED SHADOW", "~2.6 Rₛ", "#F59E0B");
  callSafe(cx + rPhoton * 0.85, cy - rPhoton * 0.52, cx + 225, cy - rShadow - 62, "center", "PHOTON SPHERE", "1.5 Rₛ", "#FDE68A");
  callSafe(cx, cy + rHorizon, cx, cy + rShadow + 54, "center", "EVENT HORIZON", "1.0 Rₛ (no escape boundary)", "#38BDF8");

  ctx.textAlign = "center";
  ctx.fillStyle = "#94A3B8";
  ctx.font = `700 20px ${fontMono}`;
  ctx.fillText("SCHWARZSCHILD RADII · TO SCALE (NON-ROTATING)", cx, cy + rShadow + 150);
  ctx.restore();
}
