/**
 * explainer-video · core/runtime/materials-pbr.js
 * Reusable photorealistic PBR material presets tuned for CPU SwiftShader WebGL
 * (NO expensive transmission shaders, crisp anisotropic procedural grain, optional Poly Haven enhancement).
 */
import * as THREE from "/node_modules/three/build/three.module.js";

const _texCache = new Map();

function seededRand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Generates a tileable brushed-metal / machined-surface normal+roughness canvas texture pair.
 * Cached by key so repeated materials reuse identical GPU/CPU textures.
 */
export function getBrushedMetalMaps({ key = "brushed-h", size = 256, vertical = false, strength = 0.55, seed = 42 } = {}) {
  const fullKey = `${key}:${size}:${vertical ? 1 : 0}:${strength}:${seed}`;
  if (_texCache.has(fullKey)) return _texCache.get(fullKey);

  const rng = seededRand(seed);
  const rc = document.createElement("canvas");
  rc.width = size; rc.height = size;
  const rctx = rc.getContext("2d");

  const bc = document.createElement("canvas");
  bc.width = size; bc.height = size;
  const bctx = bc.getContext("2d");

  rctx.fillStyle = "#808080";
  rctx.fillRect(0, 0, size, size);
  bctx.fillStyle = "#808080";
  bctx.fillRect(0, 0, size, size);

  const streaks = Math.round(size * 3.2);
  for (let i = 0; i < streaks; i++) {
    const pos = rng() * size;
    const width = 0.6 + rng() * 1.4;
    const shade = Math.round(128 + (rng() - 0.5) * 90 * strength);
    const alpha = 0.16 + rng() * 0.24;
    rctx.fillStyle = `rgba(${shade},${shade},${shade},${alpha})`;
    bctx.fillStyle = `rgba(${shade},${shade},${shade},${alpha})`;
    if (vertical) {
      rctx.fillRect(pos, 0, width, size);
      bctx.fillRect(pos, 0, width, size);
    } else {
      rctx.fillRect(0, pos, size, width);
      bctx.fillRect(0, pos, size, width);
    }
  }

  // Subtle cross-variation band so surface never looks mathematically flat
  const grad = vertical
    ? rctx.createLinearGradient(0, 0, size, 0)
    : rctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, "rgba(255,255,255,0.04)");
  grad.addColorStop(0.5, "rgba(0,0,0,0.05)");
  grad.addColorStop(1, "rgba(255,255,255,0.04)");
  rctx.fillStyle = grad;
  rctx.fillRect(0, 0, size, size);

  const roughnessMap = new THREE.CanvasTexture(rc);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.colorSpace = THREE.NoColorSpace;

  const bumpMap = new THREE.CanvasTexture(bc);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.colorSpace = THREE.NoColorSpace;

  const pair = { roughnessMap, bumpMap };
  _texCache.set(fullKey, pair);
  return pair;
}

/**
 * Generates a soft micro-grain map for matte plastics, powder-coated enclosures, and ceramics.
 */
export function getMicroGrainMap({ size = 128, contrast = 28, seed = 99 } = {}) {
  const key = `grain:${size}:${contrast}:${seed}`;
  if (_texCache.has(key)) return _texCache.get(key);
  const rng = seededRand(seed);
  const c = document.createElement("canvas");
  c.width = size; c.height = size;
  const ctx = c.getContext("2d");
  const img = ctx.createImageData(size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.max(0, Math.min(255, Math.round(128 + (rng() - 0.5) * contrast * 2)));
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  _texCache.set(key, tex);
  return tex;
}

export function createMaterialPresets({ envMapIntensity = 1.0 } = {}) {
  const brushedH = getBrushedMetalMaps({ key: "brushed-h", size: 256, vertical: false, strength: 0.55, seed: 11 });
  const brushedV = getBrushedMetalMaps({ key: "brushed-v", size: 256, vertical: true, strength: 0.45, seed: 23 });
  const grain = getMicroGrainMap({ size: 128, contrast: 22, seed: 71 });

  return {
    brushedAluminium(overrides = {}) {
      return new THREE.MeshStandardMaterial({
        color: "#D4DCE6",
        metalness: 0.90,
        roughness: 0.30,
        roughnessMap: brushedH.roughnessMap,
        bumpMap: brushedH.bumpMap,
        bumpScale: 0.008,
        envMapIntensity: envMapIntensity * 1.15,
        ...overrides,
      });
    },
    polishedStainless(overrides = {}) {
      return new THREE.MeshStandardMaterial({
        color: "#CBD5E1",
        metalness: 0.96,
        roughness: 0.16,
        roughnessMap: brushedV.roughnessMap,
        bumpMap: brushedV.bumpMap,
        bumpScale: 0.004,
        envMapIntensity: envMapIntensity * 1.28,
        ...overrides,
      });
    },
    anodizedMetal(overrides = {}) {
      return new THREE.MeshStandardMaterial({
        color: "#2F3D4F",
        metalness: 0.80,
        roughness: 0.34,
        roughnessMap: brushedH.roughnessMap,
        bumpMap: grain,
        bumpScale: 0.004,
        envMapIntensity: envMapIntensity * 1.05,
        ...overrides,
      });
    },
    industrialPaintedSteel(overrides = {}) {
      return new THREE.MeshStandardMaterial({
        color: "#E4E8EE",
        metalness: 0.12,
        roughness: 0.44,
        bumpMap: grain,
        bumpScale: 0.005,
        envMapIntensity: envMapIntensity * 0.72,
        ...overrides,
      });
    },
    machinedMetal(overrides = {}) {
      return new THREE.MeshStandardMaterial({
        color: "#9AA6B4",
        metalness: 0.88,
        roughness: 0.28,
        roughnessMap: brushedV.roughnessMap,
        bumpMap: brushedV.bumpMap,
        bumpScale: 0.010,
        envMapIntensity: envMapIntensity * 1.12,
        ...overrides,
      });
    },
    opticalMirror(overrides = {}) {
      return new THREE.MeshStandardMaterial({
        color: "#ECF4FB",
        metalness: 1.0,
        roughness: 0.035,
        envMapIntensity: envMapIntensity * 1.60,
        ...overrides,
      });
    },
    ceramic(overrides = {}) {
      return new THREE.MeshStandardMaterial({
        color: "#ECEAE3",
        metalness: 0.04,
        roughness: 0.36,
        bumpMap: grain,
        bumpScale: 0.003,
        envMapIntensity: envMapIntensity * 0.65,
        ...overrides,
      });
    },
    mattePlastic(overrides = {}) {
      return new THREE.MeshStandardMaterial({
        color: "#222933",
        metalness: 0.02,
        roughness: 0.72,
        bumpMap: grain,
        bumpScale: 0.006,
        envMapIntensity: envMapIntensity * 0.42,
        ...overrides,
      });
    },
    rubberSeal(overrides = {}) {
      return new THREE.MeshStandardMaterial({
        color: "#15191F",
        metalness: 0.0,
        roughness: 0.88,
        bumpMap: grain,
        bumpScale: 0.005,
        envMapIntensity: envMapIntensity * 0.25,
        ...overrides,
      });
    },
    // Single-pass refractive-look Fresnel glass (avoids expensive double-pass transmission on CPU!)
    scientificGlass(overrides = {}) {
      return new THREE.MeshStandardMaterial({
        color: "#CFE8F8",
        metalness: 0.14,
        roughness: 0.08,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
        envMapIntensity: envMapIntensity * 1.55,
        side: THREE.DoubleSide,
        ...overrides,
      });
    },
    copper(overrides = {}) {
      return new THREE.MeshStandardMaterial({
        color: "#C87D55",
        metalness: 0.94,
        roughness: 0.24,
        roughnessMap: brushedH.roughnessMap,
        envMapIntensity: envMapIntensity * 1.25,
        ...overrides,
      });
    },
    brass(overrides = {}) {
      return new THREE.MeshStandardMaterial({
        color: "#C2A15E",
        metalness: 0.90,
        roughness: 0.28,
        roughnessMap: brushedV.roughnessMap,
        envMapIntensity: envMapIntensity * 1.15,
        ...overrides,
      });
    },
    molybdenumFilm(overrides = {}) {
      return new THREE.MeshStandardMaterial({
        color: "#8D99A8",
        metalness: 0.94,
        roughness: 0.22,
        envMapIntensity: envMapIntensity * 1.20,
        ...overrides,
      });
    },
    siliconFilm(overrides = {}) {
      return new THREE.MeshStandardMaterial({
        color: "#3888B8",
        metalness: 0.55,
        roughness: 0.18,
        emissive: "#0B3A5E",
        emissiveIntensity: 0.22,
        envMapIntensity: envMapIntensity * 1.15,
        ...overrides,
      });
    },
    // V24.1 Universal Material Additions (cached procedural micro-maps, CPU+GPU friendly)
    goldContact(overrides = {}) {
      return new THREE.MeshStandardMaterial({
        color: "#DCB865",
        metalness: 0.96,
        roughness: 0.18,
        roughnessMap: brushedV.roughnessMap,
        bumpMap: brushedV.bumpMap,
        bumpScale: 0.002,
        envMapIntensity: envMapIntensity * 1.38,
        ...overrides,
      });
    },
    pcbSubstrate(overrides = {}) {
      return new THREE.MeshStandardMaterial({
        color: "#112420",
        metalness: 0.22,
        roughness: 0.52,
        bumpMap: grain,
        bumpScale: 0.005,
        envMapIntensity: envMapIntensity * 0.72,
        ...overrides,
      });
    },
    carbonFiber(overrides = {}) {
      return new THREE.MeshStandardMaterial({
        color: "#1B2028",
        metalness: 0.35,
        roughness: 0.36,
        roughnessMap: brushedH.roughnessMap,
        bumpMap: brushedV.bumpMap,
        bumpScale: 0.012,
        envMapIntensity: envMapIntensity * 0.95,
        ...overrides,
      });
    },
    concrete(overrides = {}) {
      return new THREE.MeshStandardMaterial({
        color: "#8E9297",
        metalness: 0.0,
        roughness: 0.88,
        bumpMap: grain,
        bumpScale: 0.014,
        envMapIntensity: envMapIntensity * 0.38,
        ...overrides,
      });
    },
    wood(overrides = {}) {
      return new THREE.MeshStandardMaterial({
        color: "#7E5B3E",
        metalness: 0.0,
        roughness: 0.76,
        roughnessMap: brushedH.roughnessMap,
        bumpMap: brushedH.bumpMap,
        bumpScale: 0.012,
        envMapIntensity: envMapIntensity * 0.42,
        ...overrides,
      });
    },
    fabric(overrides = {}) {
      return new THREE.MeshStandardMaterial({
        color: "#5C6B7C",
        metalness: 0.0,
        roughness: 0.94,
        bumpMap: grain,
        bumpScale: 0.008,
        envMapIntensity: envMapIntensity * 0.28,
        ...overrides,
      });
    },
    skinSurface(overrides = {}) {
      return new THREE.MeshStandardMaterial({
        color: "#C49270",
        metalness: 0.0,
        roughness: 0.62,
        bumpMap: grain,
        bumpScale: 0.002,
        envMapIntensity: envMapIntensity * 0.48,
        ...overrides,
      });
    },
    siliconDieEtched(overrides = {}) {
      return new THREE.MeshStandardMaterial({
        color: "#1B2E4A",
        metalness: 0.90,
        roughness: 0.16,
        emissive: "#164E8A",
        emissiveIntensity: 0.35,
        roughnessMap: brushedV.roughnessMap,
        envMapIntensity: envMapIntensity * 1.35,
        ...overrides,
      });
    },
    hbmStack(overrides = {}) {
      return new THREE.MeshStandardMaterial({
        color: "#293649",
        metalness: 0.88,
        roughness: 0.22,
        roughnessMap: brushedH.roughnessMap,
        envMapIntensity: envMapIntensity * 1.24,
        ...overrides,
      });
    },
    // ── V24.4 Material System V3 — Geological, Volcanic & Reference-Calibrated PBR ──
    volcanicBasalt(overrides = {}) {
      const m = getGeologicalMaps({ kind: "basalt", size: 256, seed: 401 });
      return new THREE.MeshStandardMaterial({
        map: m.albedoMap, roughnessMap: m.roughnessMap, bumpMap: m.bumpMap, aoMap: m.aoMap,
        bumpScale: 0.045, metalness: 0.02, roughness: 0.92, envMapIntensity: envMapIntensity * 0.28,
        ...overrides,
      });
    },
    porousVolcanicRock(overrides = {}) {
      const m = getGeologicalMaps({ kind: "scoria", size: 256, seed: 409 });
      return new THREE.MeshStandardMaterial({
        map: m.albedoMap, roughnessMap: m.roughnessMap, bumpMap: m.bumpMap, aoMap: m.aoMap,
        bumpScale: 0.068, metalness: 0.01, roughness: 0.96, envMapIntensity: envMapIntensity * 0.22,
        ...overrides,
      });
    },
    obsidian(overrides = {}) {
      const m = getGeologicalMaps({ kind: "obsidian", size: 256, seed: 419 });
      return new THREE.MeshStandardMaterial({
        map: m.albedoMap, roughnessMap: m.roughnessMap, bumpMap: m.bumpMap,
        bumpScale: 0.018, metalness: 0.08, roughness: 0.16, envMapIntensity: envMapIntensity * 1.15,
        ...overrides,
      });
    },
    weatheredStone(overrides = {}) {
      const m = getGeologicalMaps({ kind: "strata", size: 256, seed: 431 });
      return new THREE.MeshStandardMaterial({
        map: m.albedoMap, roughnessMap: m.roughnessMap, bumpMap: m.bumpMap, aoMap: m.aoMap,
        bumpScale: 0.042, metalness: 0.0, roughness: 0.89, envMapIntensity: envMapIntensity * 0.30,
        ...overrides,
      });
    },
    granite(overrides = {}) {
      const m = getGeologicalMaps({ kind: "granite", size: 256, seed: 439 });
      return new THREE.MeshStandardMaterial({
        map: m.albedoMap, roughnessMap: m.roughnessMap, bumpMap: m.bumpMap, aoMap: m.aoMap,
        bumpScale: 0.032, metalness: 0.03, roughness: 0.82, envMapIntensity: envMapIntensity * 0.36,
        ...overrides,
      });
    },
    wetRock(overrides = {}) {
      const m = getGeologicalMaps({ kind: "basalt", size: 256, seed: 443 });
      return new THREE.MeshStandardMaterial({
        map: m.albedoMap, roughnessMap: m.roughnessMap, bumpMap: m.bumpMap,
        bumpScale: 0.038, color: "#9098a0", metalness: 0.06, roughness: 0.28, envMapIntensity: envMapIntensity * 0.92,
        ...overrides,
      });
    },
    sand(overrides = {}) {
      const m = getGeologicalMaps({ kind: "sand", size: 256, seed: 457 });
      return new THREE.MeshStandardMaterial({
        map: m.albedoMap, roughnessMap: m.roughnessMap, bumpMap: m.bumpMap,
        bumpScale: 0.022, metalness: 0.0, roughness: 0.94, envMapIntensity: envMapIntensity * 0.24,
        ...overrides,
      });
    },
    soil(overrides = {}) {
      const m = getGeologicalMaps({ kind: "soil", size: 256, seed: 461 });
      return new THREE.MeshStandardMaterial({
        map: m.albedoMap, roughnessMap: m.roughnessMap, bumpMap: m.bumpMap,
        bumpScale: 0.036, metalness: 0.0, roughness: 0.95, envMapIntensity: envMapIntensity * 0.20,
        ...overrides,
      });
    },
    layeredMantleRock(overrides = {}) {
      const m = getGeologicalMaps({ kind: "mantle", size: 256, seed: 467 });
      return new THREE.MeshStandardMaterial({
        map: m.albedoMap, roughnessMap: m.roughnessMap, bumpMap: m.bumpMap, aoMap: m.aoMap,
        emissive: new THREE.Color("#ff5b1f"), emissiveMap: m.emissiveMap, emissiveIntensity: 0.35,
        bumpScale: 0.048, metalness: 0.02, roughness: 0.88, envMapIntensity: envMapIntensity * 0.28,
        ...overrides,
      });
    },
    coolingLavaCrust(overrides = {}) {
      const m = getGeologicalMaps({ kind: "lava_crust", size: 256, seed: 479 });
      return new THREE.MeshStandardMaterial({
        map: m.albedoMap, roughnessMap: m.roughnessMap, bumpMap: m.bumpMap, aoMap: m.aoMap,
        emissive: new THREE.Color("#ff6a18"), emissiveMap: m.emissiveMap, emissiveIntensity: 0.85,
        bumpScale: 0.062, metalness: 0.05, roughness: 0.84, envMapIntensity: envMapIntensity * 0.30,
        ...overrides,
      });
    },
    moltenLava(overrides = {}) {
      const m = getGeologicalMaps({ kind: "molten_lava", size: 256, seed: 487 });
      return new THREE.MeshStandardMaterial({
        map: m.albedoMap, roughnessMap: m.roughnessMap, bumpMap: m.bumpMap,
        emissive: new THREE.Color("#ff4a12"), emissiveMap: m.emissiveMap, emissiveIntensity: 1.55,
        bumpScale: 0.048, metalness: 0.04, roughness: 0.78, envMapIntensity: envMapIntensity * 0.16,
        ...overrides,
      });
    },
  };
}

// Deterministic 2D value-noise & fBM helpers for procedural geological PBR maps (zero Math.random!)
function _hash2(ix, iy, seed) {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
function _tileNoise(u, v, period, seed) {
  const x = u * period, y = v * period;
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const fx = x - x0, fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const ix0 = ((x0 % period) + period) % period, ix1 = (ix0 + 1) % period;
  const iy0 = ((y0 % period) + period) % period, iy1 = (iy0 + 1) % period;
  const a = _hash2(ix0, iy0, seed), b = _hash2(ix1, iy0, seed);
  const c = _hash2(ix0, iy1, seed), d = _hash2(ix1, iy1, seed);
  return (a * (1 - sx) + b * sx) * (1 - sy) + (c * (1 - sx) + d * sx) * sy;
}
function _fbm(u, v, seed, baseP = 6) {
  let val = 0, amp = 0.5, p = baseP, norm = 0;
  for (let o = 0; o < 4; o++) {
    val += amp * _tileNoise(u, v, p, seed + o * 31);
    norm += amp; amp *= 0.5; p *= 2;
  }
  return val / norm;
}

/**
 * V24.4 Tileable geological PBR texture generator (albedo + roughness + bump + AO + selective emissive cracks).
 * Ensures rocks/lava NEVER appear uniformly plastic or neon orange. Cached by (kind, size, seed).
 */
export function getGeologicalMaps({ kind = "basalt", size = 256, seed = 401 } = {}) {
  const key = `geo:${kind}:${size}:${seed}`;
  if (_texCache.has(key)) return _texCache.get(key);
  const mk = () => { const c = document.createElement("canvas"); c.width = size; c.height = size; return [c, c.getContext("2d")]; };
  const [ac, ag] = mk(), [rc, rg] = mk(), [bc, bg] = mk(), [oc, og] = mk(), [ec, eg] = mk();
  const ai = ag.createImageData(size, size), ri = rg.createImageData(size, size);
  const bi = bg.createImageData(size, size), oi = og.createImageData(size, size), ei = eg.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = (y * size + x) * 4;
      const n1 = _fbm(u, v, seed, 6);
      const n2 = _fbm(u, v, seed + 101, 12);
      const ridge = 1 - Math.abs(n2 * 2 - 1);
      const crack = Math.pow(ridge, 6);
      let r = 50, g = 50, b = 52, ro = 230, bu = 128, ao = 225, er = 0, egc = 0, eb = 0;

      if (kind === "basalt") {
        const pores = n2 < 0.28 ? 0.52 : 1.0;
        const base = (38 + n1 * 34) * pores;
        r = base * 1.02; g = base * 1.00; b = base * 1.06;
        ro = 212 + (1 - n1) * 40; bu = base * 2.8; ao = pores < 1 ? 110 : 210 + n1 * 40;
      } else if (kind === "scoria") {
        const pit = Math.pow(n2, 1.8) < 0.16 ? 0.35 : 1.0;
        const base = (44 + n1 * 38) * pit;
        r = base * 1.16; g = base * 0.90; b = base * 0.84;
        ro = 235 + (1 - pit) * 20; bu = pit < 1 ? 28 : 110 + n1 * 120; ao = pit < 1 ? 75 : 220;
      } else if (kind === "obsidian") {
        const band = 18 + n1 * 22 + Math.sin(u * Math.PI * 10 + n2 * 6) * 6;
        r = band * 0.95; g = band * 0.98; b = band * 1.12;
        ro = 28 + n2 * 45; bu = 115 + ridge * 70; ao = 235;
      } else if (kind === "strata") {
        const wave = Math.sin(v * Math.PI * 16 + n1 * 4.5) * 0.5 + 0.5;
        r = 62 + wave * 54 + n2 * 22; g = 52 + wave * 38 + n2 * 18; b = 46 + wave * 26 + n2 * 14;
        ro = 215 + n2 * 36; bu = 85 + wave * 120; ao = 180 + wave * 65;
      } else if (kind === "granite") {
        const sp = _hash2(x, y, seed + 53);
        const fleck = sp > 0.82 ? 1.38 : sp < 0.22 ? 0.58 : 1.0;
        const base = (108 + n1 * 46) * fleck;
        r = base * 1.02; g = base * 0.98; b = base * 0.94;
        ro = 195 + n2 * 48; bu = 95 + fleck * 55; ao = 205 + n1 * 40;
      } else if (kind === "sand") {
        const rip = Math.sin(v * Math.PI * 22 + n1 * 3.0) * 0.5 + 0.5;
        r = 122 + rip * 26 + n2 * 18; g = 104 + rip * 22 + n2 * 16; b = 82 + rip * 16 + n2 * 12;
        ro = 232 + n2 * 20; bu = 100 + rip * 80; ao = 210 + rip * 35;
      } else if (kind === "soil") {
        r = 64 + n1 * 36; g = 48 + n1 * 28; b = 34 + n1 * 18;
        ro = 236 + n2 * 18; bu = 80 + n2 * 120; ao = 175 + n1 * 65;
      } else if (kind === "mantle") {
        // Mostly solid dark olive-slate peridotite with subtle localized partial-melt veins
        const vein = crack > 0.42 ? (crack - 0.42) / 0.58 : 0;
        r = 42 + n1 * 24 + vein * 180; g = 46 + n1 * 22 + vein * 65; b = 38 + n1 * 18;
        ro = 222 + (1 - vein) * 28; bu = 95 + n1 * 110; ao = 195 + n1 * 45;
        er = vein * 255; egc = vein * 88; eb = vein * 18;
      } else if (kind === "lava_crust") {
        // Dark ropy pahoehoe cooling crust with sparse deep crimson-orange fissures ONLY inside cracks
        const rope = Math.sin(u * Math.PI * 16 + n1 * 7.0) * 0.5 + 0.5;
        const glow = crack > 0.44 ? Math.min(1, (crack - 0.44) / 0.52) : 0;
        r = 16 + rope * 18 + glow * 210; g = 15 + rope * 15 + glow * 52; b = 17 + rope * 14 + glow * 8;
        ro = glow > 0.25 ? 140 : 225 + rope * 28; bu = 50 + rope * 150 - glow * 40; ao = 115 + rope * 105;
        er = glow * 255; egc = Math.pow(glow, 1.8) * 92; eb = Math.pow(glow, 3.0) * 14;
      } else if (kind === "molten_lava") {
        // Realistic dark cooling basaltic crust plates (65%) with deep fiery crimson-amber channels (35%)!
        const melt = Math.min(1, Math.max(0, (n1 * 0.55 + ridge * 0.65 - 0.52) * 3.1));
        r = 18 + melt * 232; g = 14 + Math.pow(melt, 1.75) * 120; b = 15 + Math.pow(melt, 3.4) * 24;
        ro = 235 - melt * 95; bu = 60 + (1 - melt) * 155; ao = 125 + (1 - melt) * 95;
        er = Math.pow(melt, 1.15) * 255; egc = Math.pow(melt, 2.0) * 118; eb = Math.pow(melt, 3.6) * 22;
      }

      const c255 = (x) => Math.max(0, Math.min(255, Math.round(x)));
      ai.data[idx] = c255(r); ai.data[idx + 1] = c255(g); ai.data[idx + 2] = c255(b); ai.data[idx + 3] = 255;
      ri.data[idx] = ri.data[idx + 1] = ri.data[idx + 2] = c255(ro); ri.data[idx + 3] = 255;
      bi.data[idx] = bi.data[idx + 1] = bi.data[idx + 2] = c255(bu); bi.data[idx + 3] = 255;
      oi.data[idx] = oi.data[idx + 1] = oi.data[idx + 2] = c255(ao); oi.data[idx + 3] = 255;
      ei.data[idx] = c255(er); ei.data[idx + 1] = c255(egc); ei.data[idx + 2] = c255(eb); ei.data[idx + 3] = 255;
    }
  }
  ag.putImageData(ai, 0, 0); rg.putImageData(ri, 0, 0); bg.putImageData(bi, 0, 0); og.putImageData(oi, 0, 0); eg.putImageData(ei, 0, 0);
  const mkTex = (c, isColor = false) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    return t;
  };
  const bundle = { albedoMap: mkTex(ac, true), roughnessMap: mkTex(rc), bumpMap: mkTex(bc), aoMap: mkTex(oc), emissiveMap: mkTex(ec, true) };
  _texCache.set(key, bundle);
  return bundle;
}

/**
 * Transitions a molten/crust material smoothly from hot active state (0) toward solidified cool basalt (1).
 */
export function applyLavaCoolingProgress(mat, progress = 0) {
  const p = Math.max(0, Math.min(1, progress));
  if (mat) {
    if ("emissiveIntensity" in mat) {
      mat.emissiveIntensity = Math.max(0, 1.85 * Math.pow(1 - p, 2.1));
    }
    if (mat.color) {
      // Shift actual surface albedo from warm incandescent tint -> dark matte volcanic basalt!
      const r = 1.0 * (1 - p) + 0.24 * p;
      const g = 0.88 * (1 - p) + 0.24 * p;
      const b = 0.78 * (1 - p) + 0.27 * p;
      mat.color.setRGB(r, g, b);
    }
    mat.roughness = 0.72 + p * 0.24;
  }
  return mat;
}

/**
 * Lightweight material registry caching preset instances per key + override hash.
 */
export function createMaterialRegistry(opts = {}) {
  const presets = createMaterialPresets(opts);
  const cache = new Map();
  return {
    get(name, overrides = {}) {
      const key = `${name}:${JSON.stringify(overrides)}`;
      if (cache.has(key)) return cache.get(key);
      if (typeof presets[name] !== "function") {
        throw new Error(`Unknown PBR preset: ${name}`);
      }
      const mat = presets[name](overrides);
      cache.set(key, mat);
      return mat;
    },
    size: () => cache.size,
    presetNames: () => Object.keys(presets),
    dispose() {
      for (const m of cache.values()) m.dispose?.();
      cache.clear();
    },
  };
}
