/**
 * explainer-video · core/runtime/meshopt-glb-loader.js
 * Extends existing `glb-loader.js` with optional `EXT_meshopt_compression` decoding
 * using Three.js's bundled `MeshoptDecoder` (zero changes required to docs/ Pages sync).
 */
import { createGLTFLoader, applyStudioPBR, normalizeGLBModel, computeObjectBounds, registerGLBBounds, THREE } from "./glb-loader.js";
import { MeshoptDecoder } from "/node_modules/three/examples/jsm/libs/meshopt_decoder.module.js";

export { THREE, applyStudioPBR, normalizeGLBModel, computeObjectBounds, registerGLBBounds };

export function createMeshoptGLTFLoader(opts = {}) {
  const { draco = true, meshopt = true, dracoDecoderPath } = opts;
  const { loader, dracoLoader } = createGLTFLoader({ draco, dracoDecoderPath });
  if (meshopt) {
    loader.setMeshoptDecoder(MeshoptDecoder);
  }
  return { loader, dracoLoader };
}

export async function loadOptimizedGLB(url, opts = {}) {
  const { loader, dracoLoader } = createMeshoptGLTFLoader(opts);
  try {
    const gltf = await loader.loadAsync(url);
    const content = gltf.scene || gltf.scenes?.[0];
    if (!content) throw new Error(`GLB loaded without scene: ${url}`);
    const meshCount = applyStudioPBR(content, {
      castShadow: opts.castShadow ?? false,
      receiveShadow: opts.receiveShadow ?? false,
      envMapIntensity: opts.envMapIntensity ?? 1.0,
      materialHook: opts.materialHook ?? null,
    });
    const norm = opts.normalize === false ? null : normalizeGLBModel(content, opts);
    const root = new THREE.Group();
    const pivot = norm ? norm.pivot : content;
    root.add(pivot);
    return {
      gltf,
      root,
      pivot,
      content,
      meshCount,
      metrics: norm,
      dispose() {
        dracoLoader?.dispose?.();
      },
    };
  } catch (err) {
    dracoLoader?.dispose?.();
    throw err;
  }
}
