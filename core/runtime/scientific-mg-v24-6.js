/**
 * OpenCinemaStudio · core/runtime/scientific-mg-v24-6.js
 * Reusable deterministic scientific motion graphics primitives for Three.js + 2D Canvas.
 * Built for clear spatial communication (zero neon clutter, zero AI-garbled text).
 */
import * as THREE from "/node_modules/three/build/three.module.js";

/**
 * Creates expanding one-way radio wavefront rings traveling from `origin` toward `target`.
 */
export function createSignalWavefrontRig({ count = 5, color = 0x4dd2ff } = {}) {
  const group = new THREE.Group();
  group.name = "signal_wavefront_rig";
  const rings = [];
  for (let i = 0; i < count; i++) {
    const geo = new THREE.RingGeometry(0.92, 1.0, 64);
    const mat = new THREE.MeshBasicMaterial({
      color,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(geo, mat);
    rings.push(mesh);
    group.add(mesh);
  }

  return {
    group,
    update(t, origin, target, { speed = 0.55, maxScale = 0.65, active = true } = {}) {
      group.visible = active;
      if (!active) return;
      const dir = new THREE.Vector3().subVectors(target, origin).normalize();
      const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
      for (let i = 0; i < rings.length; i++) {
        const phase = ((t * speed) + i / rings.length) % 1;
        const pos = new THREE.Vector3().lerpVectors(origin, target, phase);
        rings[i].position.copy(pos);
        rings[i].quaternion.copy(quat);
        const s = 0.08 + phase * maxScale;
        rings[i].scale.setScalar(s);
        rings[i].material.opacity = Math.sin(phase * Math.PI) * 0.68;
      }
    },
  };
}

/**
 * Creates a clean dashed range / pseudorange line connecting satellite and receiver.
 */
export function createRangeLine({ color = 0x7dd3fc, opacity = 0.85 } = {}) {
  const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 1, 0)]);
  const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
  const line = new THREE.Line(geo, mat);
  return {
    line,
    update(origin, target, opacityOverride = opacity) {
      const pos = line.geometry.attributes.position;
      pos.setXYZ(0, origin.x, origin.y, origin.z);
      pos.setXYZ(1, target.x, target.y, target.z);
      pos.needsUpdate = true;
      mat.opacity = opacityOverride;
    },
  };
}

/**
 * Creates a translucent 3D trilateration sphere shell with delicate equator/meridian arcs
 * so viewers immediately perceive spherical intersection volume on mobile 9:16 screens.
 */
export function createTrilaterationSphere({ radius = 1.0, color = 0x38bdf8, shellOpacity = 0.10, wireOpacity = 0.45 } = {}) {
  const group = new THREE.Group();
  const sGeo = new THREE.SphereGeometry(radius, 48, 36);
  const sMat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: shellOpacity,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const shell = new THREE.Mesh(sGeo, sMat);
  group.add(shell);

  // Subtle meridian/equator ring guides for readable 3D depth without messy wireframe clutter
  const ringPts = [];
  for (let i = 0; i <= 96; i++) {
    const a = (i / 96) * Math.PI * 2;
    ringPts.push(new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius));
  }
  const rGeo = new THREE.BufferGeometry().setFromPoints(ringPts);
  const rMat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: wireOpacity, depthWrite: false });
  const eq = new THREE.LineLoop(rGeo, rMat);
  const m1 = new THREE.LineLoop(rGeo, rMat.clone());
  m1.rotation.x = Math.PI / 2;
  const m2 = new THREE.LineLoop(rGeo, rMat.clone());
  m2.rotation.z = Math.PI / 2;
  group.add(eq, m1, m2);

  return {
    group,
    setReveal(alpha = 1.0) {
      const a = Math.max(0, Math.min(1, alpha));
      group.visible = a > 0.01;
      sMat.opacity = shellOpacity * a;
      eq.material.opacity = wireOpacity * a;
      m1.material.opacity = wireOpacity * a * 0.72;
      m2.material.opacity = wireOpacity * a * 0.72;
    },
    setRadiusScale(scale = 1.0) {
      group.scale.setScalar(Math.max(0.01, scale));
    },
  };
}

/**
 * Draws a crisp, high-contrast scientific badge / pill callout on a 2D overlay Canvas.
 * Keeps WCAG contrast >= 7:1 without bulky presentation boxes.
 */
export function drawScientificPill(ctx, text, x, y, {
  fontSize = 28,
  fontWeight = 600,
  color = "#e6f3ff",
  accent = "#38bdf8",
  bg = "rgba(6, 13, 24, 0.80)",
  align = "center",
  padX = 22,
  padY = 12,
  alpha = 1.0,
} = {}) {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = `${fontWeight} ${fontSize}px "Noto Sans Devanagari", "Inter", sans-serif`;
  const m = ctx.measureText(text);
  const w = m.width + padX * 2;
  const h = fontSize + padY * 2;
  const rx = align === "center" ? x - w / 2 : align === "right" ? x - w : x;
  const ry = y - h / 2;

  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(rx, ry, w, h, h * 0.36);
  ctx.fill();

  // Subtle accent bar on left edge instead of heavy glowing border
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.roundRect(rx + 6, ry + h * 0.24, 4, h * 0.52, 2);
  ctx.fill();

  ctx.fillStyle = color;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillText(text, rx + padX + 4, y + 1);
  ctx.restore();
}

/**
 * Draws a subtle clock-bias comparison card (Satellite Atomic vs Smartphone Quartz).
 */
export function drawClockComparisonWidget(ctx, x, y, w, h, {
  atomicErrorLabel = "± कुछ नैनोसेकंड",
  quartzOffsetMs = 0.0,
  corrected = false,
  alpha = 1.0,
} = {}) {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = "rgba(7, 14, 26, 0.84)";
  ctx.strokeStyle = corrected ? "rgba(52, 211, 153, 0.65)" : "rgba(56, 189, 248, 0.45)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 20);
  ctx.fill();
  ctx.stroke();

  const half = w / 2;
  ctx.textAlign = "center";
  ctx.fillStyle = "#94a3b8";
  ctx.font = '600 22px "Inter", "Noto Sans Devanagari", sans-serif';
  ctx.fillText("ATOMIC CLOCK", x + half * 0.5, y + 40);
  ctx.fillText("PHONE QUARTZ", x + half * 1.5, y + 40);

  ctx.fillStyle = "#34d399";
  ctx.font = '700 32px "JetBrains Mono", "Inter", sans-serif';
  ctx.fillText("0.000 ns", x + half * 0.5, y + 92);
  ctx.font = '500 20px "Noto Sans Devanagari", "Inter", sans-serif';
  ctx.fillStyle = "#cbd5e1";
  ctx.fillText(atomicErrorLabel, x + half * 0.5, y + 128);

  const offsetText = corrected ? "0.000 ms ✓" : `${quartzOffsetMs >= 0 ? "+" : ""}${quartzOffsetMs.toFixed(3)} ms`;
  ctx.fillStyle = corrected ? "#34d399" : "#fbbf24";
  ctx.font = '700 32px "JetBrains Mono", "Inter", sans-serif';
  ctx.fillText(offsetText, x + half * 1.5, y + 92);
  ctx.font = '500 20px "Noto Sans Devanagari", "Inter", sans-serif';
  ctx.fillStyle = corrected ? "#a7f3d0" : "#fde68a";
  ctx.fillText(corrected ? "4th sat solved!" : "clock bias (b)", x + half * 1.5, y + 128);

  ctx.strokeStyle = "rgba(148, 163, 184, 0.25)";
  ctx.beginPath();
  ctx.moveTo(x + half, y + 22);
  ctx.lineTo(x + half, y + h - 22);
  ctx.stroke();
  ctx.restore();
}
