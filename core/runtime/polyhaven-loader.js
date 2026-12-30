/**
 * explainer-video · core/runtime/polyhaven-loader.js
 * Three.js runtime loader for locally cached Poly Haven CC0 PBR textures & HDRI environments.
 * Precomputes PMREM environment maps once at scene setup (zero per-frame recalculation).
 */
import * as THREE from "/node_modules/three/build/three.module.js";
import { RGBELoader } from "/node_modules/three/examples/jsm/loaders/RGBELoader.js";

function toWebPath(absOrRelPath) {
  const s = String(absOrRelPath || "");
  if (s.startsWith("http://") || s.startsWith("https://") || s.startsWith("/")) return s;
  return `/${s.replace(/^\.?\//, "")}`;
}

/**
 * Load a cached Poly Haven HDRI (.hdr) and bake a reusable PMREM environment texture once.
 */
export async function loadCachedHDRI(renderer, hdriUrl, { scene = null, intensity = 1.0 } = {}) {
  const loader = new RGBELoader();
  const hdrTex = await loader.loadAsync(toWebPath(hdriUrl));
  hdrTex.mapping = THREE.EquirectangularReflectionMapping;
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envRT = pmrem.fromEquirectangular(hdrTex);
  hdrTex.dispose();
  pmrem.dispose();
  if (scene) {
    scene.environment = envRT.texture;
    scene.environmentIntensity = intensity;
  }
  return envRT.texture;
}

/**
 * Load cached Poly Haven PBR texture maps into a configured MeshStandardMaterial.
 * Expects manifest-style `{ map, roughnessMap, normalMap, metalnessMap, aoMap }` web URLs.
 */
export async function loadCachedPBRMaterial(mapUrls = {}, opts = {}) {
  const {
    repeat = [1, 1],
    color = 0xffffff,
    metalness = 0.85,
    roughness = 0.35,
    normalScale = 0.65,
    envMapIntensity = 1.0,
    side = THREE.FrontSide,
  } = opts;

  const texLoader = new THREE.TextureLoader();
  const loadMap = async (url, isColor = false) => {
    if (!url) return null;
    const t = await texLoader.loadAsync(toWebPath(url));
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
    t.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.needsUpdate = true;
    return t;
  };

  const [map, roughnessMap, normalMap, metalnessMap, aoMap] = await Promise.all([
    loadMap(mapUrls.map, true),
    loadMap(mapUrls.roughnessMap, false),
    loadMap(mapUrls.normalMap, false),
    loadMap(mapUrls.metalnessMap, false),
    loadMap(mapUrls.aoMap, false),
  ]);

  const mat = new THREE.MeshStandardMaterial({
    color,
    map,
    roughnessMap,
    normalMap,
    metalnessMap,
    aoMap,
    metalness: metalnessMap ? 1.0 : metalness,
    roughness: roughnessMap ? 1.0 : roughness,
    normalScale: new THREE.Vector2(normalScale, normalScale),
    envMapIntensity,
    side,
  });
  return mat;
}
