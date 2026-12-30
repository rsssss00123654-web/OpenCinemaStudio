/**
 * explainer-video · core/runtime/vfx-system.js
 * Deterministic, seek-safe reusable VFX module tuned for both CPU & future GPU rendering.
 *
 * Design note on determinism:
 *   `three.quarks@0.16.0` IS installed and compatible with Three.js 0.170.0, and we export
 *   `tryLoadThreeQuarks()` for interactive/GPU-batched emitters. For guaranteed zero-drift
 *   random-access frame seeking across parallel workers (chunk boundaries at any t), our
 *   built-in closed-form `InstancedMesh` VFX presets compute EVERY particle's position,
 *   scale, rotation, and color strictly as a pure function of `(t, seed, index)`!
 */
import * as THREE from "/node_modules/three/build/three.module.js";

export async function tryLoadThreeQuarks() {
  try {
    const q = await import("/node_modules/three.quarks/dist/three.quarks.esm.js");
    return { ok: true, module: q };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

function hashSeed(seed, i, salt = 0) {
  let x = (Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) + Math.imul(i + 1, 0xc2b2ae35) + Math.imul(salt + 1, 0x27d4eb2f)) >>> 0;
  x ^= x >>> 16; x = Math.imul(x, 0x7feb352d) >>> 0;
  x ^= x >>> 15; x = Math.imul(x, 0x846ca68b) >>> 0;
  x ^= x >>> 16;
  return x / 4294967296;
}

function makeSoftSpriteTexture({ inner = "rgba(255,255,255,1)", mid = "rgba(255,255,255,0.45)", outer = "rgba(255,255,255,0)" } = {}) {
  const c = document.createElement("canvas");
  c.width = 128; c.height = 128;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0.0, inner);
  g.addColorStop(0.45, mid);
  g.addColorStop(1.0, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export const VFX_PRESETS = Object.freeze({
  combustion: { count: 96, life: 0.72, speed: 2.2, spread: 0.34, sizeMin: 0.14, sizeMax: 0.34, colorStart: "#FFF7D6", colorMid: "#F97316", colorEnd: "#7C2D12", additive: true },
  fire:       { count: 64, life: 0.90, speed: 1.6, spread: 0.45, sizeMin: 0.18, sizeMax: 0.42, colorStart: "#FEF08A", colorMid: "#EA580C", colorEnd: "#451A03", additive: true },
  smoke:      { count: 48, life: 2.40, speed: 0.85, spread: 0.85, sizeMin: 0.35, sizeMax: 0.95, colorStart: "#94A3B8", colorMid: "#64748B", colorEnd: "#334155", additive: false },
  steam:      { count: 48, life: 2.00, speed: 0.95, spread: 0.65, sizeMin: 0.28, sizeMax: 0.78, colorStart: "#F8FAFC", colorMid: "#CBD5E1", colorEnd: "#94A3B8", additive: false },
  dust:       { count: 60, life: 3.50, speed: 0.25, spread: 2.40, sizeMin: 0.04, sizeMax: 0.10, colorStart: "#E2D6C1", colorMid: "#B8A992", colorEnd: "#7A6F5E", additive: false },
  sparks:     { count: 42, life: 0.55, speed: 3.80, spread: 1.25, sizeMin: 0.025, sizeMax: 0.06, colorStart: "#FEF9C3", colorMid: "#F59E0B", colorEnd: "#DC2626", additive: true },
  airflow:    { count: 72, life: 1.25, speed: 3.20, spread: 0.35, sizeMin: 0.03, sizeMax: 0.08, colorStart: "#E0F2FE", colorMid: "#38BDF8", colorEnd: "#0284C7", additive: true },
  heatHaze:   { count: 28, life: 1.10, speed: 2.40, spread: 0.50, sizeMin: 0.32, sizeMax: 0.68, colorStart: "#FDE68A", colorMid: "#F97316", colorEnd: "#334155", additive: true },
});

/**
 * Creates a deterministic, seek-safe soft billboard/puff particle emitter.
 * Calling `emitter.setTime(t)` jumps instantly to exact frame state at any timestamp `t`.
 */
export function createDeterministicEmitter(presetName = "combustion", opts = {}) {
  const base = VFX_PRESETS[presetName] || VFX_PRESETS.combustion;
  const cfg = {
    ...base,
    seed: 101,
    dir: new THREE.Vector3(1, 0, 0),
    origin: new THREE.Vector3(0, 0, 0),
    ringRadius: 0.0,
    ...opts,
  };
  const count = cfg.count;
  const geo = new THREE.PlaneGeometry(1, 1);
  const spriteTex = makeSoftSpriteTexture();
  const mat = new THREE.MeshBasicMaterial({
    map: spriteTex,
    transparent: true,
    opacity: cfg.opacity ?? (cfg.additive ? 0.55 : 0.36),
    blending: cfg.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.name = `vfx:${presetName}`;
  const colorArr = new Float32Array(count * 3);
  mesh.instanceColor = new THREE.InstancedBufferAttribute(colorArr, 3);

  const c0 = new THREE.Color(cfg.colorStart);
  const c1 = new THREE.Color(cfg.colorMid);
  const c2 = new THREE.Color(cfg.colorEnd);
  const tmpColor = new THREE.Color();
  const dirN = cfg.dir.clone().normalize();
  const up = Math.abs(dirN.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  const t1 = new THREE.Vector3().crossVectors(dirN, up).normalize();
  const t2 = new THREE.Vector3().crossVectors(dirN, t1).normalize();
  const dummy = new THREE.Object3D();

  function setTime(t, camera = null) {
    for (let i = 0; i < count; i++) {
      const phase = hashSeed(cfg.seed, i, 1);
      const u = ((t / cfg.life) + phase) % 1.0;
      const age = u < 0 ? u + 1.0 : u;
      const rA = hashSeed(cfg.seed, i, 2) * Math.PI * 2;
      const rSpread = (hashSeed(cfg.seed, i, 3) * 0.8 + 0.2) * cfg.spread;
      const speedMul = 0.72 + hashSeed(cfg.seed, i, 4) * 0.56;
      const dist = age * cfg.speed * cfg.life * speedMul;

      const radOffset = cfg.ringRadius > 0
        ? cfg.ringRadius * (0.90 + 0.18 * hashSeed(cfg.seed, i, 5))
        : 0;

      const pos = cfg.origin.clone()
        .addScaledVector(dirN, dist)
        .addScaledVector(t1, Math.cos(rA) * (radOffset + rSpread * age))
        .addScaledVector(t2, Math.sin(rA) * (radOffset + rSpread * age));

      // Subtle deterministic curl turbulence
      const swirl = Math.sin(t * 2.4 + i * 0.71) * 0.045 * age;
      pos.y += swirl;

      const envScale = Math.sin(age * Math.PI);
      const baseSz = cfg.sizeMin + (cfg.sizeMax - cfg.sizeMin) * hashSeed(cfg.seed, i, 6);
      const sz = Math.max(0.001, baseSz * (0.45 + age * 0.85) * (0.35 + 0.65 * envScale));

      dummy.position.copy(pos);
      if (camera) dummy.quaternion.copy(camera.quaternion);
      else dummy.rotation.set(0, 0, rA + age * 0.9);
      dummy.scale.setScalar(sz);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);

      // Smooth 3-stop thermal/opacity color ramp
      if (age < 0.45) tmpColor.lerpColors(c0, c1, age / 0.45);
      else tmpColor.lerpColors(c1, c2, (age - 0.45) / 0.55);
      tmpColor.multiplyScalar(envScale * 1.1);
      mesh.setColorAt(i, tmpColor);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor.needsUpdate = true;
  }

  setTime(0);
  return {
    mesh,
    config: cfg,
    setTime,
    dispose() { geo.dispose(); mat.dispose(); spriteTex.dispose(); },
  };
}

/**
 * Multi-layered soft textured cumulus cloud deck (NO low-poly faceted spheres!).
 */
export function createSoftCloudLayer({ count = 64, width = 110, depth = 75, y = -3.8, seed = 42 } = {}) {
  const geo = new THREE.PlaneGeometry(1, 1);
  const tex = makeSoftSpriteTexture({
    inner: "rgba(255,252,246,0.92)",
    mid: "rgba(235,240,247,0.52)",
    outer: "rgba(218,228,242,0.0)",
  });
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.78, depthWrite: false, side: THREE.DoubleSide });
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.name = "vfx:soft-clouds";
  const dummy = new THREE.Object3D();
  const basePos = [];
  for (let i = 0; i < count; i++) {
    const x = (hashSeed(seed, i, 1) - 0.5) * width;
    const yy = y + (hashSeed(seed, i, 2) - 0.5) * 2.2;
    const z = (hashSeed(seed, i, 3) - 0.5) * depth;
    const sx = 12 + hashSeed(seed, i, 4) * 18;
    const sy = 5 + hashSeed(seed, i, 5) * 7;
    basePos.push({ x, y: yy, z, sx, sy });
  }
  function setTime(t, camera = null, driftSpeed = 1.6) {
    for (let i = 0; i < count; i++) {
      const b = basePos[i];
      let x = b.x - t * driftSpeed;
      while (x < -width / 2) x += width;
      dummy.position.set(x, b.y, b.z);
      if (camera) dummy.quaternion.copy(camera.quaternion);
      else dummy.rotation.set(0, 0, 0);
      dummy.scale.set(b.sx, b.sy, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }
  setTime(0);
  return { mesh, setTime, dispose() { geo.dispose(); mat.dispose(); tex.dispose(); } };
}
