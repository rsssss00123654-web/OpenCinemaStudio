/**
 * OpenCinemaStudio · core/runtime/earth-space-preset.js
 * Reusable photorealistic Earth & space environment rig for Three.js r170.
 *
 * Features:
 * - Equirectangular NASA Blue Marble / Solar System Scope CC-BY 4.0 textures
 * - Physically motivated soft day/night terminator with amber twilight scatter
 * - Controlled city-lights emission strictly masked onto the night hemisphere
 * - Ocean specular vs matte landmass discrimination (no toy blue plastic sphere)
 * - Semi-transparent animated cloud sphere drifting slightly above surface
 * - Restrained Fresnel Rayleigh atmospheric rim halo (no neon bloom overload)
 * - Deterministic starfield with subtle blackbody color temperatures
 * - Geographic coordinate helper `latLonToVec3` & orbital plane ring builder
 *
 * Pure deterministic function of `t` (never uses Math.random / Date.now).
 */
import * as THREE from "/node_modules/three/build/three.module.js";

function seededRng(seed = 24601) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function latLonToVec3(latDeg, lonDeg, radius = 1.0) {
  const phi = (90 - latDeg) * (Math.PI / 180);
  const theta = (lonDeg + 180) * (Math.PI / 180);
  return new THREE.Vector3(
    -radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta)
  );
}

const EARTH_VERT = /* glsl */`
  varying vec2 vUv;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const EARTH_FRAG = /* glsl */`
  uniform sampler2D uDayMap;
  uniform sampler2D uNightMap;
  uniform sampler2D uSpecMap;
  uniform vec3 uSunDir;
  uniform float uHasSpecMap;
  uniform float uNightIntensity;
  uniform float uSpecStrength;

  varying vec2 vUv;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 L = normalize(uSunDir);
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 H = normalize(L + V);

    float ndl = dot(N, L);
    // Soft twilight transition across terminator (avoiding sharp toy edge)
    float dayMask = smoothstep(-0.18, 0.22, ndl);
    float nightMask = smoothstep(0.08, -0.26, ndl);

    // Slight diffuse saturation restraint so oceans stay natural, not cartoon cyan
    vec3 dayTex = texture2D(uDayMap, vUv).rgb;
    float dayLum = dot(dayTex, vec3(0.2126, 0.7152, 0.0722));
    dayTex = mix(vec3(dayLum), dayTex, 0.90);

    float diffuse = max(ndl, 0.0);
    float litFactor = 0.035 + 1.08 * pow(diffuse, 0.92);
    vec3 dayColor = dayTex * litFactor;

    // Ocean specular glint (masked strictly where specular map says water)
    float specMask = uHasSpecMap > 0.5 ? texture2D(uSpecMap, vUv).r : 0.35;
    float spec = pow(max(dot(N, H), 0.0), 38.0) * specMask * smoothstep(0.0, 0.25, ndl) * uSpecStrength;
    dayColor += vec3(0.88, 0.94, 1.0) * spec;

    // Subtle atmospheric Rayleigh veil near glancing limb on day side
    float fres = pow(1.0 - max(dot(N, V), 0.0), 3.2);
    vec3 scatter = vec3(0.26, 0.52, 0.88) * fres * smoothstep(-0.20, 0.35, ndl) * 0.42;

    // Controlled amber twilight scatter right along terminator
    float twi = exp(-pow((ndl + 0.02) / 0.11, 2.0));
    vec3 twilight = vec3(0.55, 0.23, 0.08) * twi * 0.22 * (1.0 - fres * 0.3);

    // City lights strictly on dark hemisphere
    vec3 nightTex = texture2D(uNightMap, vUv).rgb;
    vec3 cityLights = nightTex * vec3(1.05, 0.86, 0.62) * nightMask * uNightIntensity;

    vec3 col = mix(dayTex * 0.022 + cityLights, dayColor, dayMask) + scatter + twilight;
    gl_FragColor = vec4(col, 1.0);
  }
`;

const CLOUDS_FRAG = /* glsl */`
  uniform sampler2D uCloudMap;
  uniform vec3 uSunDir;
  uniform float uOpacity;
  varying vec2 vUv;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  void main() {
    float c = texture2D(uCloudMap, vUv).r;
    float ndl = dot(normalize(vWorldNormal), normalize(uSunDir));
    float lit = 0.04 + 0.96 * smoothstep(-0.22, 0.35, ndl);
    float alpha = smoothstep(0.14, 0.88, c) * uOpacity * (0.18 + 0.82 * smoothstep(-0.25, 0.15, ndl));
    vec3 tint = mix(vec3(0.75, 0.55, 0.45), vec3(0.95, 0.97, 1.0), smoothstep(-0.12, 0.18, ndl));
    gl_FragColor = vec4(tint * lit, alpha);
  }
`;

const ATMO_VERT = /* glsl */`
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const ATMO_FRAG = /* glsl */`
  uniform vec3 uSunDir;
  uniform float uStrength;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uSunDir);
    // BackSide normals point outward from center; glancing edge approaches dot=0
    float rim = clamp(0.68 - dot(-N, V), 0.0, 1.0);
    float glow = pow(rim, 3.6);
    float sunMod = 0.10 + 0.90 * smoothstep(-0.32, 0.48, dot(N, L));
    vec3 dayBlue = vec3(0.24, 0.52, 0.95);
    vec3 sunset = vec3(0.78, 0.38, 0.18);
    vec3 col = mix(sunset, dayBlue, smoothstep(-0.22, 0.25, dot(N, L)));
    gl_FragColor = vec4(col, glow * sunMod * uStrength);
  }
`;

function loadTex(loader, url, { srgb = true } = {}) {
  return new Promise((resolve, reject) => {
    loader.load(
      url,
      (tex) => {
        tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        tex.anisotropy = 4;
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.ClampToEdgeWrapping;
        resolve(tex);
      },
      undefined,
      (err) => reject(new Error(`Failed to load Earth texture ${url}: ${err?.message || err}`))
    );
  });
}

export async function createRealisticEarth({
  radius = 2.0,
  segments = 96,
  dayMapUrl,
  nightMapUrl,
  cloudMapUrl = null,
  specMapUrl = null,
  sunDirection = [1.0, 0.28, 0.72],
  cloudOpacity = 0.58,
  atmosphereStrength = 0.72,
  nightIntensity = 1.15,
  specStrength = 0.28,
} = {}) {
  const loader = new THREE.TextureLoader();
  const [dayMap, nightMap, cloudMap, specMap] = await Promise.all([
    loadTex(loader, dayMapUrl, { srgb: true }),
    loadTex(loader, nightMapUrl, { srgb: true }),
    cloudMapUrl ? loadTex(loader, cloudMapUrl, { srgb: false }) : Promise.resolve(null),
    specMapUrl ? loadTex(loader, specMapUrl, { srgb: false }) : Promise.resolve(null),
  ]);

  const sunDir = new THREE.Vector3(...sunDirection).normalize();
  const group = new THREE.Group();
  group.name = "realistic_earth_rig";

  const earthGeo = new THREE.SphereGeometry(radius, segments, segments);
  const earthMat = new THREE.ShaderMaterial({
    uniforms: {
      uDayMap: { value: dayMap },
      uNightMap: { value: nightMap },
      uSpecMap: { value: specMap || dayMap },
      uSunDir: { value: sunDir.clone() },
      uHasSpecMap: { value: specMap ? 1.0 : 0.0 },
      uNightIntensity: { value: nightIntensity },
      uSpecStrength: { value: specStrength },
    },
    vertexShader: EARTH_VERT,
    fragmentShader: EARTH_FRAG,
  });
  const earthMesh = new THREE.Mesh(earthGeo, earthMat);
  earthMesh.name = "earth_surface";
  group.add(earthMesh);

  let cloudsMesh = null;
  if (cloudMap) {
    const cloudGeo = new THREE.SphereGeometry(radius * 1.012, segments, segments);
    const cloudMat = new THREE.ShaderMaterial({
      uniforms: {
        uCloudMap: { value: cloudMap },
        uSunDir: { value: sunDir.clone() },
        uOpacity: { value: cloudOpacity },
      },
      vertexShader: EARTH_VERT,
      fragmentShader: CLOUDS_FRAG,
      transparent: true,
      depthWrite: false,
    });
    cloudsMesh = new THREE.Mesh(cloudGeo, cloudMat);
    cloudsMesh.name = "earth_clouds";
    group.add(cloudsMesh);
  }

  const atmoGeo = new THREE.SphereGeometry(radius * 1.12, 64, 64);
  const atmoMat = new THREE.ShaderMaterial({
    uniforms: {
      uSunDir: { value: sunDir.clone() },
      uStrength: { value: atmosphereStrength },
    },
    vertexShader: ATMO_VERT,
    fragmentShader: ATMO_FRAG,
    blending: THREE.AdditiveBlending,
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
  });
  const atmoMesh = new THREE.Mesh(atmoGeo, atmoMat);
  atmoMesh.name = "earth_atmosphere";
  group.add(atmoMesh);

  return {
    group,
    earthMesh,
    cloudsMesh,
    atmoMesh,
    setSunDirection(v) {
      const n = new THREE.Vector3(...v).normalize();
      earthMat.uniforms.uSunDir.value.copy(n);
      if (cloudsMesh) cloudsMesh.material.uniforms.uSunDir.value.copy(n);
      atmoMat.uniforms.uSunDir.value.copy(n);
    },
    setTime(t, { earthRotRate = 0.018, cloudDriftRate = 0.025, baseLonOffset = -1.65 } = {}) {
      // Base offset places India/Asia facing forward nicely on default establishing shot
      earthMesh.rotation.y = baseLonOffset + t * earthRotRate;
      if (cloudsMesh) cloudsMesh.rotation.y = baseLonOffset + t * cloudDriftRate;
    },
  };
}

export function createDeterministicStarfield({ count = 2600, minRadius = 42, maxRadius = 85, seed = 24601 } = {}) {
  const rng = seededRng(seed);
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const tintChoices = [
    [0.82, 0.88, 1.00], // B/A blue-white
    [0.98, 0.98, 1.00], // F white
    [1.00, 0.95, 0.86], // G warm white
    [1.00, 0.84, 0.68], // K subtle amber
  ];
  for (let i = 0; i < count; i++) {
    const u = rng();
    const v = rng();
    const theta = 2 * Math.PI * u;
    const phi = Math.acos(2 * v - 1);
    const r = minRadius + rng() * (maxRadius - minRadius);
    positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = r * Math.cos(phi);
    positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

    const lum = 0.30 + Math.pow(rng(), 2.8) * 0.70;
    const t = tintChoices[Math.floor(rng() * tintChoices.length)];
    colors[i * 3] = t[0] * lum;
    colors[i * 3 + 1] = t[1] * lum;
    colors[i * 3 + 2] = t[2] * lum;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  const starCanvas = document.createElement("canvas");
  starCanvas.width = 32;
  starCanvas.height = 32;
  const sctx = starCanvas.getContext("2d");
  const grad = sctx.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0.0, "rgba(255,255,255,1.0)");
  grad.addColorStop(0.28, "rgba(255,255,255,0.85)");
  grad.addColorStop(0.65, "rgba(220,235,255,0.22)");
  grad.addColorStop(1.0, "rgba(220,235,255,0.0)");
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, 32, 32);
  const starTex = new THREE.CanvasTexture(starCanvas);

  const mat = new THREE.PointsMaterial({
    size: 0.48,
    map: starTex,
    alphaTest: 0.01,
    sizeAttenuation: true,
    vertexColors: true,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const pts = new THREE.Points(geo, mat);
  pts.name = "deterministic_starfield";
  return pts;
}

export function createOrbitRing(radius, { inclinationDeg = 55, raanDeg = 0, color = 0x5cc8ff, opacity = 0.34, segments = 128 } = {}) {
  const pts = [];
  for (let i = 0; i <= segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius));
  }
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
  const line = new THREE.LineLoop(geo, mat);
  const holder = new THREE.Group();
  holder.rotation.y = raanDeg * (Math.PI / 180);
  holder.rotation.z = inclinationDeg * (Math.PI / 180);
  holder.add(line);
  return holder;
}
