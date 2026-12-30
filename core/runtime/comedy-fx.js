/**
 * explainer-video · core/runtime/comedy-fx.js
 * V8 Reusable Comedy VFX, Fireworks, Whip-Pans & Speaker-Badged Captions.
 * Strictly deterministic functions of `t` (zero Math.random / Date.now).
 */

const hash = (n) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
};

/** Deterministic 3D Fireworks particle bursts (multiple staggered shells!). */
export function createFireworksSystem(THREE, { burstCount = 6, sparksPerBurst = 72 } = {}) {
  const total = burstCount * sparksPerBurst;
  const geo = new THREE.SphereGeometry(0.065, 6, 6);
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95 });
  const mesh = new THREE.InstancedMesh(geo, mat, total);
  const dummy = new THREE.Object3D();
  const palette = ["#FBBF24", "#FB7185", "#38BDF8", "#A855F7", "#34D399", "#F97316"];
  const col = new THREE.Color();

  const bursts = [];
  for (let b = 0; b < burstCount; b++) {
    bursts.push({
      cx: (hash(b * 3.1 + 1) - 0.5) * 14.0,
      cy: 4.2 + hash(b * 5.7 + 2) * 5.5,
      cz: -10.5 - hash(b * 7.3 + 3) * 6.0,
      period: 2.6 + hash(b * 2.3 + 4) * 1.4,
      phase: b * 0.52,
      color: palette[b % palette.length],
    });
  }

  for (let b = 0; b < burstCount; b++) {
    col.set(bursts[b].color);
    for (let i = 0; i < sparksPerBurst; i++) {
      mesh.setColorAt(b * sparksPerBurst + i, col);
    }
  }
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;

  function setTime(t) {
    let idx = 0;
    for (let b = 0; b < burstCount; b++) {
      const br = bursts[b];
      const u = ((t + br.phase) % br.period) / br.period;
      for (let i = 0; i < sparksPerBurst; i++) {
        const s1 = hash(b * 100 + i * 1.73 + 0.1);
        const s2 = hash(b * 100 + i * 2.91 + 0.4);
        const s3 = hash(b * 100 + i * 4.17 + 0.7);
        const th = s1 * Math.PI * 2;
        const ph = Math.acos(2 * s2 - 1);
        const spd = 2.8 + s3 * 3.8;
        const dx = Math.sin(ph) * Math.cos(th);
        const dy = Math.sin(ph) * Math.sin(th);
        const dz = Math.cos(ph);

        if (u < 0.22) {
          // Rising rocket trail
          const ru = u / 0.22;
          dummy.position.set(br.cx, -1.0 + ru * (br.cy + 1.0), br.cz);
          dummy.scale.setScalar(i === 0 ? 1.6 : 0.001);
        } else {
          // Expanding spherical firework burst with gravity droop
          const eu = (u - 0.22) / 0.78;
          const r = spd * (1 - Math.exp(-eu * 3.2)) * 0.95;
          const grav = eu * eu * 2.4;
          dummy.position.set(br.cx + dx * r, br.cy + dy * r - grav, br.cz + dz * r);
          const sc = Math.max(0.001, (1 - eu) * (0.9 + 0.6 * Math.sin(eu * 18 + i)));
          dummy.scale.setScalar(sc);
        }
        dummy.updateMatrix();
        mesh.setMatrixAt(idx++, dummy.matrix);
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  return { mesh, setTime };
}

/** Falling New Year confetti shower (InstancedMesh, pure function of t). */
export function createConfettiSystem(THREE, { count = 140 } = {}) {
  const geo = new THREE.PlaneGeometry(0.14, 0.08);
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  const palette = ["#FBBF24", "#FB7185", "#38BDF8", "#34D399", "#F8FAFC", "#A78BFA"];
  const col = new THREE.Color();
  for (let i = 0; i < count; i++) {
    col.set(palette[i % palette.length]);
    mesh.setColorAt(i, col);
  }
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  const dummy = new THREE.Object3D();

  function setTime(t) {
    for (let i = 0; i < count; i++) {
      const rx = (hash(i * 3.1 + 1) - 0.5) * 10.5;
      const rz = -4.0 + hash(i * 4.7 + 2) * 8.0;
      const spd = 1.2 + hash(i * 2.9 + 3) * 1.4;
      const y = 7.5 - ((t * spd + hash(i * 6.3 + 4) * 9.0) % 8.5);
      dummy.position.set(rx + Math.sin(t * 2.2 + i) * 0.35, y, rz);
      dummy.rotation.set(t * 3.4 + i, t * 2.1 + i * 0.7, t * 4.0);
      dummy.scale.setScalar(1.0);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  return { mesh, setTime };
}

/** Smooth 2D Whip-Pan transition overlay (horizontal motion smear). */
export function drawWhipPan(ctx, W, H, progress, dir = 1) {
  const p = Math.max(0, Math.min(1, progress));
  const peak = Math.sin(p * Math.PI);
  if (peak < 0.02) return;
  ctx.save();
  ctx.fillStyle = `rgba(12, 16, 28, ${peak * 0.85})`;
  ctx.fillRect(0, 0, W, H);
  // Crisp comic horizontal speed streaks
  for (let i = 0; i < 18; i++) {
    const y = (i / 18) * H + ((i * 53) % 60);
    const len = 300 + (i % 5) * 160;
    const x = dir > 0 ? p * (W + len) - len : W - p * (W + len);
    ctx.fillStyle = `rgba(255,255,255,${peak * (0.14 + (i % 3) * 0.09)})`;
    ctx.fillRect(x, y, len, 6 + (i % 4) * 5);
  }
  ctx.restore();
}

/** Floating comic symbol overlay (Zzz, ?, !, ₹, frost puffs). */
export function drawComicSymbol(ctx, { text, x, y, size = 64, color = "#FBBF24", alpha = 1, rot = 0, font = "sans-serif" } = {}) {
  if (alpha <= 0.02) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.font = `900 ${size}px ${font}`;
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.lineWidth = 10; ctx.strokeStyle = "#060910";
  ctx.strokeText(text, 0, 0);
  ctx.fillStyle = color;
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

/** Bold mobile-first speaker-badged Hindi comedy captions! */
export function drawComedyCaptions(ctx, cues, t, W, H, { fontHi = "'Noto Sans Devanagari', sans-serif", fontMono = "monospace", bottomY = 1620 } = {}) {
  let active = null;
  for (const cue of cues || []) {
    if (t >= cue.start - 0.05 && t <= cue.end + 0.16) { active = cue; break; }
  }
  if (!active) return;

  const accent = active.accent || "#FBBF24";
  const words = active.words && active.words.length ? active.words : [{ text: active.text, start: active.start, end: active.end }];
  const activeIdx = Math.max(0, words.findIndex((w) => t >= w.start - 0.04 && t <= w.end + 0.18));
  const pageSize = 4;
  const pageStart = Math.floor(activeIdx / pageSize) * pageSize;
  const slice = words.slice(pageStart, pageStart + pageSize);

  ctx.save();
  // Floating speaker pill above caption box
  ctx.font = `800 22px ${fontMono}`;
  const lbl = String(active.speakerLabel || active.speaker || "").toUpperCase();
  const lw = ctx.measureText(lbl).width + 36;
  ctx.fillStyle = accent;
  ctx.beginPath(); ctx.roundRect((W - lw) / 2, bottomY - 96, lw, 38, 19); ctx.fill();
  ctx.fillStyle = "#0B1120";
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(lbl, W / 2, bottomY - 77);

  // Caption line pill
  ctx.font = `800 50px ${fontHi}`;
  const MAX_W = W - 120;
  const spW = ctx.measureText(" ").width;
  const ws = slice.map((w) => ctx.measureText(w.text).width);
  const totW = ws.reduce((a, b) => a + b, 0) + Math.max(0, slice.length - 1) * spW;
  const scale = totW > MAX_W ? MAX_W / totW : 1.0;

  const pillW = Math.min(W - 60, totW * scale + 68);
  const pillH = 92;
  ctx.shadowColor = "rgba(0,0,0,0.6)"; ctx.shadowBlur = 18;
  ctx.fillStyle = "rgba(6, 10, 18, 0.90)";
  ctx.strokeStyle = accent; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.roundRect((W - pillW) / 2, bottomY - pillH / 2, pillW, pillH, 22); ctx.fill();
  ctx.shadowBlur = 0; ctx.stroke();

  ctx.textAlign = "left"; ctx.textBaseline = "middle";
  ctx.translate((W - totW * scale) / 2, bottomY);
  ctx.scale(scale, scale);
  let dx = 0;
  for (let i = 0; i < slice.length; i++) {
    const w = slice[i];
    const cur = t >= w.start - 0.04 && t <= w.end + 0.12;
    const past = t > w.end + 0.12;
    ctx.fillStyle = cur ? accent : past ? "#FFFFFF" : "rgba(226,232,240,0.72)";
    ctx.fillText(w.text, dx, -2);
    dx += ws[i] + spW;
  }
  ctx.restore();
}
