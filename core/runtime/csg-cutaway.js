/**
 * explainer-video · core/runtime/csg-cutaway.js
 * Precomputed, cached technical cutaway / boolean subtraction helper using `three-bvh-csg`.
 * Automatically falls back to Three.js clipping planes when CSG fails or is disabled.
 *
 * IMPORTANT: Never call per frame — compute and cache once during scene initialization!
 */
import * as THREE from "/node_modules/three/build/three.module.js";

const geometryCache = new Map();

function isValidGeometry(geo) {
  if (!geo || !geo.attributes?.position) return false;
  const pos = geo.attributes.position;
  if (pos.count < 3) return false;
  for (let i = 0; i < Math.min(pos.count, 32); i++) {
    if (!Number.isFinite(pos.getX(i)) || !Number.isFinite(pos.getY(i)) || !Number.isFinite(pos.getZ(i))) {
      return false;
    }
  }
  return true;
}

/**
 * Compute boolean cutaway `baseGeometry OP cutterGeometry` once and cache by `cacheKey`.
 * Uses dynamic import of `three-bvh-csg` so scenes stay lightweight when CSG is unused.
 */
export async function computeCutawayMesh({
  baseGeometry,
  baseMatrix = null,
  cutterGeometry,
  cutterMatrix = null,
  material,
  operation = "SUBTRACTION", // "SUBTRACTION" | "ADDITION" | "INTERSECTION"
  cacheKey = null,
  fallbackPlane = null,
} = {}) {
  if (cacheKey && geometryCache.has(cacheKey)) {
    return {
      mesh: new THREE.Mesh(geometryCache.get(cacheKey), material),
      mode: "bvh-csg-cached",
      clippingPlane: null,
    };
  }

  try {
    const csg = await import("/node_modules/three-bvh-csg/build/index.module.js");
    const opMap = {
      SUBTRACTION: csg.SUBTRACTION,
      ADDITION: csg.ADDITION,
      INTERSECTION: csg.INTERSECTION,
    };
    const b1 = new csg.Brush(baseGeometry.clone(), material);
    if (baseMatrix) b1.applyMatrix4(baseMatrix);
    b1.updateMatrixWorld(true);

    const b2 = new csg.Brush(cutterGeometry.clone(), material);
    if (cutterMatrix) b2.applyMatrix4(cutterMatrix);
    b2.updateMatrixWorld(true);

    const evaluator = new csg.Evaluator();
    evaluator.useGroups = false;
    const result = evaluator.evaluate(b1, b2, opMap[operation] ?? csg.SUBTRACTION);
    result.geometry.computeVertexNormals();
    if (!isValidGeometry(result.geometry)) {
      throw new Error("CSG produced invalid/empty geometry.");
    }
    if (cacheKey) geometryCache.set(cacheKey, result.geometry);
    return {
      mesh: new THREE.Mesh(result.geometry, material),
      mode: "bvh-csg",
      clippingPlane: null,
    };
  } catch (err) {
    // Graceful fallback to Three.js clipping planes so rendering never breaks
    const plane = fallbackPlane || new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0);
    const mat = material.clone();
    mat.clippingPlanes = [plane];
    mat.side = THREE.DoubleSide;
    const mesh = new THREE.Mesh(baseGeometry.clone(), mat);
    if (baseMatrix) mesh.applyMatrix4(baseMatrix);
    return {
      mesh,
      mode: "clipping-plane-fallback",
      clippingPlane: plane,
      fallbackReason: err.message,
    };
  }
}

export function clearCutawayCache() {
  for (const g of geometryCache.values()) g.dispose();
  geometryCache.clear();
}
