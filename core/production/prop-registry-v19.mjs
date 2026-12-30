/**
 * explainer-video · core/production/prop-registry-v19.mjs
 * Lightweight reusable prop registry (starting with the real Blender 5.0.1 charpai).
 * Clearly distinguishes approximate perspective matching from photogrammetric reconstruction.
 */
export const PROP_REGISTRY_V19 = Object.freeze({
  charpai: {
    id: "charpai",
    label: "North Indian Wooden & Woven Jute-Rope Charpai (खाट)",
    status: "VERIFIED_3D_PROP_AND_PASSES",
    dimensionsM: { length: 1.85, width: 0.92, seatHeight: 0.44 },
    glbPath: "assets/props/v19/charpai.glb",
    builderScript: "core/render/blender/build-charpai-prop-v19.py",
    passesDir: "projects/studio-v19-stills/prop-passes",
    passes: ["beauty_shadow_rgba", "beauty_only_rgba", "alpha", "shadow", "depth"],
    groundPlaneAligned: true,
    cameraMatchMode: "approximate_perspective_camera_match",
    photogrammetricReconstruction: false,
  },
  clay_pot: { id: "clay_pot", label: "Terracotta Matka Pot", status: "PLANNED_REUSABLE_SLOT", dimensionsM: { diameter: 0.34, height: 0.42 }, glbPath: null },
  wooden_chair: { id: "wooden_chair", label: "Simple Rural Wooden Chair", status: "PLANNED_REUSABLE_SLOT", dimensionsM: { width: 0.46, depth: 0.48, seatHeight: 0.45 }, glbPath: null },
  table: { id: "table", label: "Wooden Table", status: "PLANNED_REUSABLE_SLOT", dimensionsM: { length: 1.20, width: 0.65, height: 0.75 }, glbPath: null },
  cup: { id: "cup", label: "Steel / Clay Chai Cup (Kulhad)", status: "PLANNED_REUSABLE_SLOT", dimensionsM: { diameter: 0.075, height: 0.085 }, glbPath: null },
  mobile_phone: { id: "mobile_phone", label: "Smartphone Prop", status: "PLANNED_REUSABLE_SLOT", dimensionsM: { width: 0.072, height: 0.155, depth: 0.008 }, glbPath: null },
  book: { id: "book", label: "Hardcover / Notebook Prop", status: "PLANNED_REUSABLE_SLOT", dimensionsM: { width: 0.16, height: 0.23, depth: 0.025 }, glbPath: null },
  door: { id: "door", label: "Carved Wooden Door", status: "PLANNED_REUSABLE_SLOT", dimensionsM: { width: 0.96, height: 2.04, depth: 0.05 }, glbPath: null },
});

export function getPropV19(id) {
  return PROP_REGISTRY_V19[id] || null;
}
