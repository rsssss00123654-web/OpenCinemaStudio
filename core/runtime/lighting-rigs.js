/**
 * explainer-video · core/runtime/lighting-rigs.js
 * Reusable cinematic lighting rigs & lightweight baked contact-shadow discs
 * tuned for crisp subject separation without expensive real-time shadow maps on CPU WebGL.
 */
import * as THREE from "/node_modules/three/build/three.module.js";

export const LIGHTING_PRESETS = Object.freeze({
  cleanroomLab: {
    background: "#DCE3EC",
    fogColor: "#D6DEE8",
    fogDensity: 0.016,
    exposure: 1.04,
    envIntensity: 0.95,
    key: { color: "#FFFDF8", intensity: 1.65, pos: [6.5, 9.5, 7.5] },
    fill: { color: "#C8DCF2", intensity: 0.72, pos: [-7.0, 4.0, 4.5] },
    rim: { color: "#E8F4FF", intensity: 1.10, pos: [-3.5, 5.5, -7.5] },
    hemi: { sky: "#F2F6FA", ground: "#8D99A8", intensity: 0.78 },
  },
  studioProduct: {
    background: "#1B222D",
    fogColor: "#171D27",
    fogDensity: 0.022,
    exposure: 1.12,
    envIntensity: 1.05,
    key: { color: "#FFF6EA", intensity: 1.95, pos: [6.0, 8.5, 7.0] },
    fill: { color: "#9BB8D8", intensity: 0.58, pos: [-6.5, 3.0, 5.0] },
    rim: { color: "#7DD3FC", intensity: 1.35, pos: [-4.0, 5.0, -6.5] },
    hemi: { sky: "#DCE6F2", ground: "#222A36", intensity: 0.42 },
  },
  scientificOptics: {
    background: "#111824",
    fogColor: "#0E1520",
    fogDensity: 0.020,
    exposure: 1.14,
    envIntensity: 1.00,
    key: { color: "#F8FAFC", intensity: 1.85, pos: [6.0, 9.0, 8.0] },
    fill: { color: "#94A3B8", intensity: 0.62, pos: [-6.5, 3.5, 4.0] },
    rim: { color: "#5EC8F5", intensity: 1.25, pos: [-3.5, 6.0, -7.0] },
    hemi: { sky: "#CBD5E1", ground: "#1E293B", intensity: 0.48 },
  },
  warmDocumentary: {
    background: "#26221E",
    fogColor: "#221E1A",
    fogDensity: 0.020,
    exposure: 1.10,
    envIntensity: 0.90,
    key: { color: "#FFE8C8", intensity: 2.05, pos: [5.5, 8.5, 6.5] },
    fill: { color: "#A9BDD4", intensity: 0.52, pos: [-6.5, 3.0, 4.5] },
    rim: { color: "#F5C996", intensity: 1.20, pos: [-4.0, 4.5, -6.0] },
    hemi: { sky: "#EDE2D4", ground: "#2B241E", intensity: 0.46 },
  },
  brightGallery: {
    background: "#EAE6DF",
    fogColor: "#E6E1D9",
    fogDensity: 0.012,
    exposure: 1.00,
    envIntensity: 0.85,
    key: { color: "#FFF9F0", intensity: 1.55, pos: [7.0, 10.0, 6.5] },
    fill: { color: "#D4E0EE", intensity: 0.65, pos: [-6.0, 5.0, 5.0] },
    rim: { color: "#FFFFFF", intensity: 0.90, pos: [-2.0, 6.0, -8.0] },
    hemi: { sky: "#FFFFFF", ground: "#ABA396", intensity: 0.82 },
  },
  // V24.1 Canonical Reusable Lighting Presets
  product_reveal: {
    background: "#0B111B",
    fogColor: "#080D16",
    fogDensity: 0.032,
    exposure: 1.18,
    envIntensity: 1.15,
    key: { color: "#F6FAFF", intensity: 2.35, pos: [6.0, 10.0, 6.5] },
    fill: { color: "#8DB4DE", intensity: 0.62, pos: [-6.5, 3.5, 5.0] },
    rim: { color: "#4BA8FF", intensity: 2.25, pos: [-5.0, 5.0, -6.5] },
    hemi: { sky: "#CFE2FA", ground: "#101824", intensity: 0.56 },
  },
  dark_tech_docu: {
    background: "#070B12",
    fogColor: "#070B12",
    fogDensity: 0.038,
    exposure: 1.16,
    envIntensity: 1.10,
    key: { color: "#EEF5FF", intensity: 2.20, pos: [5.5, 9.5, 6.2] },
    fill: { color: "#7AA8DC", intensity: 0.55, pos: [-6.0, 2.5, 5.0] },
    rim: { color: "#3B9EFF", intensity: 2.45, pos: [-6.2, 4.8, -5.5] },
    hemi: { sky: "#D6E6FF", ground: "#0E1622", intensity: 0.62 },
  },
  soft_industrial: {
    background: "#1C232D",
    fogColor: "#181E27",
    fogDensity: 0.020,
    exposure: 1.08,
    envIntensity: 0.95,
    key: { color: "#F4F6F9", intensity: 1.75, pos: [7.5, 9.0, 6.0] },
    fill: { color: "#AABCCF", intensity: 0.78, pos: [-6.5, 4.5, 4.0] },
    rim: { color: "#B8D4EE", intensity: 1.15, pos: [-3.0, 5.5, -7.0] },
    hemi: { sky: "#DCE4EE", ground: "#222933", intensity: 0.65 },
  },
  scientific_lab: {
    background: "#DCE3EC",
    fogColor: "#D6DEE8",
    fogDensity: 0.014,
    exposure: 1.04,
    envIntensity: 0.95,
    key: { color: "#FFFFFF", intensity: 1.65, pos: [6.5, 9.5, 7.5] },
    fill: { color: "#C8DCF2", intensity: 0.72, pos: [-7.0, 4.0, 4.5] },
    rim: { color: "#E8F4FF", intensity: 1.10, pos: [-3.5, 5.5, -7.5] },
    hemi: { sky: "#F2F6FA", ground: "#8D99A8", intensity: 0.78 },
  },
  macro_photo: {
    background: "#090D14",
    fogColor: "#070B11",
    fogDensity: 0.048,
    exposure: 1.22,
    envIntensity: 1.32,
    key: { color: "#FFF8EE", intensity: 2.50, pos: [4.2, 7.5, 5.2] },
    fill: { color: "#80AAD6", intensity: 0.48, pos: [-5.0, 2.2, 4.0] },
    rim: { color: "#58B4FF", intensity: 2.60, pos: [-4.5, 4.0, -4.8] },
    hemi: { sky: "#D2E4F8", ground: "#0D131D", intensity: 0.45 },
  },
  outdoor_docu: {
    background: "#C4D6E8",
    fogColor: "#C8D8E8",
    fogDensity: 0.008,
    exposure: 1.02,
    envIntensity: 0.88,
    key: { color: "#FFF2DC", intensity: 2.45, pos: [8.0, 12.0, 7.0] },
    fill: { color: "#9CC0E8", intensity: 0.72, pos: [-7.0, 5.0, 4.0] },
    rim: { color: "#FFE8C4", intensity: 0.85, pos: [-4.0, 6.0, -8.0] },
    hemi: { sky: "#B8D8FA", ground: "#7A7264", intensity: 0.82 },
  },
  historical: {
    background: "#262019",
    fogColor: "#211C15",
    fogDensity: 0.022,
    exposure: 1.08,
    envIntensity: 0.82,
    key: { color: "#FFDFB0", intensity: 2.15, pos: [5.5, 8.0, 6.0] },
    fill: { color: "#8FA4BE", intensity: 0.48, pos: [-6.0, 3.0, 4.5] },
    rim: { color: "#F2BC7D", intensity: 1.25, pos: [-4.0, 4.5, -6.0] },
    hemi: { sky: "#E8D5BC", ground: "#2A2218", intensity: 0.44 },
  },
  character_closeup: {
    background: "#1B1E24",
    fogColor: "#181B21",
    fogDensity: 0.018,
    exposure: 1.10,
    envIntensity: 0.85,
    key: { color: "#FFF0DD", intensity: 1.95, pos: [3.8, 5.5, 5.5] },
    fill: { color: "#A9C0DC", intensity: 0.68, pos: [-4.8, 3.0, 4.5] },
    rim: { color: "#DCEAFF", intensity: 1.45, pos: [-2.8, 4.8, -5.2] },
    hemi: { sky: "#E6ECF5", ground: "#252932", intensity: 0.55 },
  },
  cinematic_night: {
    background: "#060911",
    fogColor: "#060911",
    fogDensity: 0.036,
    exposure: 1.18,
    envIntensity: 0.82,
    key: { color: "#98C2F8", intensity: 1.85, pos: [5.0, 8.5, 5.5] },
    fill: { color: "#2D4C78", intensity: 0.52, pos: [-6.0, 2.5, 4.0] },
    rim: { color: "#5EB8FF", intensity: 2.20, pos: [-5.5, 4.5, -6.0] },
    hemi: { sky: "#5C82B5", ground: "#0B101B", intensity: 0.42 },
  },
  natural_daylight: {
    background: "#E2EBF4",
    fogColor: "#DEE7F0",
    fogDensity: 0.006,
    exposure: 1.00,
    envIntensity: 0.90,
    key: { color: "#FFF8EC", intensity: 2.10, pos: [7.0, 11.0, 7.5] },
    fill: { color: "#B8D2EE", intensity: 0.78, pos: [-6.5, 5.5, 5.0] },
    rim: { color: "#FFFFFF", intensity: 0.85, pos: [-3.0, 6.5, -7.5] },
    hemi: { sky: "#E6F0FA", ground: "#8C949E", intensity: 0.86 },
  },
  // V24.4 Geological & Volcanic Documentary Lighting Rigs
  volcanicDusk: {
    background: "#161922",
    fogColor: "#1E1F28",
    fogDensity: 0.024,
    exposure: 1.12,
    envIntensity: 0.72,
    key: { color: "#FFD2A8", intensity: 1.85, pos: [7.0, 6.5, 5.0] },
    fill: { color: "#6A82A8", intensity: 0.68, pos: [-7.0, 5.5, 4.0] },
    rim: { color: "#FF7836", intensity: 1.65, pos: [0.0, -2.5, -5.5] },
    hemi: { sky: "#5C6F8E", ground: "#2A1B16", intensity: 0.58 },
  },
  subsurfaceMagma: {
    background: "#181515",
    fogColor: "#1B1615",
    fogDensity: 0.022,
    exposure: 1.14,
    envIntensity: 0.66,
    key: { color: "#E8DDD0", intensity: 1.55, pos: [5.5, 7.5, 8.0] },
    fill: { color: "#8B9AAF", intensity: 0.62, pos: [-6.5, 3.0, 5.0] },
    rim: { color: "#FF6A28", intensity: 1.75, pos: [1.5, -3.5, 2.0] },
    hemi: { sky: "#7A7E86", ground: "#3A1F14", intensity: 0.56 },
  },
  geologicalDaylight: {
    background: "#8FA3B8",
    fogColor: "#9BAAB8",
    fogDensity: 0.012,
    exposure: 1.00,
    envIntensity: 0.85,
    key: { color: "#FFEAD0", intensity: 2.35, pos: [8.5, 10.5, 6.0] },
    fill: { color: "#8BAAC8", intensity: 0.72, pos: [-7.0, 4.5, 4.5] },
    rim: { color: "#FFDCBA", intensity: 0.85, pos: [-4.5, 6.0, -7.5] },
    hemi: { sky: "#AFC6DE", ground: "#544C44", intensity: 0.78 },
  },
});

export function applyLightingRig(scene, renderer, presetName = "scientificOptics", overrides = {}) {
  const base = LIGHTING_PRESETS[presetName] || LIGHTING_PRESETS.scientificOptics;
  const cfg = { ...base, ...overrides };

  scene.background = new THREE.Color(cfg.background);
  if (cfg.fogDensity > 0) {
    scene.fog = new THREE.FogExp2(cfg.fogColor, cfg.fogDensity);
  }
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = cfg.exposure;

  const group = new THREE.Group();
  group.name = `lighting-rig:${presetName}`;

  const key = new THREE.DirectionalLight(cfg.key.color, cfg.key.intensity);
  key.position.set(...cfg.key.pos);

  const fill = new THREE.DirectionalLight(cfg.fill.color, cfg.fill.intensity);
  fill.position.set(...cfg.fill.pos);

  const rim = new THREE.DirectionalLight(cfg.rim.color, cfg.rim.intensity);
  rim.position.set(...cfg.rim.pos);

  const hemi = new THREE.HemisphereLight(cfg.hemi.sky, cfg.hemi.ground, cfg.hemi.intensity);

  group.add(key, fill, rim, hemi);
  scene.add(group);
  return { group, key, fill, rim, hemi, config: cfg };
}

/**
 * Lightweight radial contact-shadow disc placed directly under resting equipment.
 * Replaces expensive real-time PCF shadows on CPU SwiftShader while grounding 3D geometry cleanly.
 */
export function createContactShadow({ radiusX = 3.0, radiusZ = 2.4, opacity = 0.42, color = "#000000" } = {}) {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size; canvas.height = size;
  const ctx = canvas.getContext("2d");
  const g = ctx.createRadialGradient(size / 2, size / 2, size * 0.08, size / 2, size / 2, size * 0.49);
  g.addColorStop(0, "rgba(0,0,0,1.0)");
  g.addColorStop(0.55, "rgba(0,0,0,0.48)");
  g.addColorStop(1, "rgba(0,0,0,0.0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  const mat = new THREE.MeshBasicMaterial({
    color,
    alphaMap: tex,
    transparent: true,
    opacity,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(radiusX * 2, radiusZ * 2), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.name = "contact-shadow";
  return mesh;
}
