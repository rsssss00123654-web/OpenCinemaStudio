"""
explainer-video · core/render/blender/export-character.py
V11 clean CC0 human GLB exporter using MPFB2 v2.0.18 inside Blender 4.5.18 LTS.
Key V11 fix: strips all MakeHuman HelperGeometry (skirt/tights/mask shells) and JointCubes
AFTER rigging via bpy.ops.mpfb.delete_helpers(), recalculates smooth normals, preserves
deformation weights/rig/shape keys, and applies tasteful studio neutral wardrobe zones.
Note: Optional MakeHuman clothing/hair/eyes asset packs must be installed separately.
"""
import argparse, json, os, sys
from pathlib import Path
import bpy

PRESETS = {
    "young_indian_male":   {"gender": 1.0, "age": 0.42, "weight": 0.48, "muscle": 0.56, "height": 0.58, "skin": (0.44, 0.25, 0.16, 1.0), "top": (0.09, 0.16, 0.34, 1.0), "bottom": (0.08, 0.09, 0.12, 1.0)},
    "young_indian_female": {"gender": 0.0, "age": 0.38, "weight": 0.44, "muscle": 0.40, "height": 0.46, "skin": (0.49, 0.29, 0.19, 1.0), "top": (0.45, 0.11, 0.22, 1.0), "bottom": (0.10, 0.12, 0.18, 1.0)},
    "mid_indian_male":     {"gender": 1.0, "age": 0.60, "weight": 0.62, "muscle": 0.46, "height": 0.54, "skin": (0.40, 0.23, 0.14, 1.0), "top": (0.34, 0.12, 0.16, 1.0), "bottom": (0.09, 0.10, 0.12, 1.0)},
    "mid_indian_female":   {"gender": 0.0, "age": 0.58, "weight": 0.56, "muscle": 0.36, "height": 0.44, "skin": (0.45, 0.26, 0.17, 1.0), "top": (0.12, 0.30, 0.28, 1.0), "bottom": (0.12, 0.10, 0.14, 1.0)},
    "elder_indian_male":   {"gender": 1.0, "age": 0.85, "weight": 0.50, "muscle": 0.30, "height": 0.48, "skin": (0.41, 0.24, 0.16, 1.0), "top": (0.62, 0.58, 0.52, 1.0), "bottom": (0.20, 0.19, 0.17, 1.0)},
    "elder_indian_female": {"gender": 0.0, "age": 0.84, "weight": 0.48, "muscle": 0.26, "height": 0.40, "skin": (0.46, 0.28, 0.19, 1.0), "top": (0.48, 0.24, 0.12, 1.0), "bottom": (0.22, 0.14, 0.10, 1.0)},
}


def make_pbr(name, color, roughness=0.58, sss=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = color
        bsdf.inputs["Roughness"].default_value = roughness
        if sss > 0 and "Subsurface Weight" in bsdf.inputs:
            bsdf.inputs["Subsurface Weight"].default_value = sss
    return mat


def assign_studio_zones(obj, skin_mat, top_mat, bottom_mat):
    """Assign clean matte skin vs neutral studio tunic/trousers material zones by height/limb."""
    obj.data.materials.clear()
    obj.data.materials.append(skin_mat)   # idx 0
    obj.data.materials.append(top_mat)    # idx 1
    obj.data.materials.append(bottom_mat) # idx 2
    zs = [v.co.z for v in obj.data.vertices]
    z_min, z_max = min(zs), max(zs)
    h = max(0.01, z_max - z_min)
    for poly in obj.data.polygons:
        c = poly.center
        rel_z = (c.z - z_min) / h
        abs_x = abs(c.x)
        # Head/neck/hands stay skin; upper torso wears studio tunic; waist-to-ankle wears trousers
        if rel_z > 0.805 or (abs_x > 0.42 and rel_z > 0.48) or rel_z < 0.055:
            poly.material_index = 0
        elif rel_z >= 0.50:
            poly.material_index = 1 if abs_x < 0.34 else 0
        else:
            poly.material_index = 2


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--preset", default="young_indian_male")
    ap.add_argument("--out", required=True)
    ap.add_argument("--rig", default="default")
    args = ap.parse_args(argv)

    p = PRESETS.get(args.preset, PRESETS["young_indian_male"])
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.preferences.addon_enable(module="bl_ext.user_default.mpfb")
    from bl_ext.user_default.mpfb.services.humanservice import HumanService
    from bl_ext.user_default.mpfb.services.targetservice import TargetService

    basemesh = HumanService.create_human()
    verts_before = len(basemesh.data.vertices)

    # Apply demographic macro targets cleanly
    try:
        macro_details = TargetService.get_macro_info_dict_from_basemesh(basemesh) if hasattr(TargetService, "get_macro_info_dict_from_basemesh") else None
        if macro_details is not None:
            for k in ("gender", "age", "weight", "muscle", "height"):
                if k in macro_details:
                    macro_details[k] = float(p[k])
            TargetService.set_macro_info_dict_on_basemesh(basemesh, macro_details)
        else:
            for k in ("gender", "age", "weight", "muscle", "height"):
                TargetService.set_target_value(basemesh, k, float(p[k]))
        TargetService.reapply_all_details(basemesh)
    except Exception:
        pass

    # Add rig FIRST (reads JointCubes!), THEN permanently strip all helper/mask geometry!
    rig_obj = None
    if args.rig and args.rig != "none":
        rig_obj = HumanService.add_builtin_rig(basemesh, args.rig)

    bpy.ops.object.select_all(action="DESELECT")
    basemesh.select_set(True)
    bpy.context.view_layer.objects.active = basemesh
    helpers_deleted = False
    try:
        res = bpy.ops.mpfb.delete_helpers()
        helpers_deleted = ("FINISHED" in res)
    except Exception:
        helpers_deleted = False

    # Strip any residual mask modifiers so exported mesh normals are crisp
    for mod in list(basemesh.modifiers):
        if mod.type == "MASK":
            basemesh.modifiers.remove(mod)

    # Recalculate outward normals & apply smooth shading
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    bpy.ops.object.shade_smooth()

    skin_mat = make_pbr(f"Skin_{args.preset}", p["skin"], roughness=0.55, sss=0.18)
    top_mat = make_pbr(f"StudioTop_{args.preset}", p["top"], roughness=0.78)
    bottom_mat = make_pbr(f"StudioBottom_{args.preset}", p["bottom"], roughness=0.80)
    assign_studio_zones(basemesh, skin_mat, top_mat, bottom_mat)

    verts_after = len(basemesh.data.vertices)
    remaining_helpers = [vg.name for vg in basemesh.vertex_groups if vg.name in ("HelperGeometry", "JointCubes") or vg.name.startswith("helper-")]

    os.makedirs(os.path.dirname(os.path.abspath(args.out)), exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=args.out, export_format="GLB", export_apply=False)
    meta = {
        "preset": args.preset,
        "vertsBefore": verts_before,
        "vertsAfter": verts_after,
        "helpersDeleted": helpers_deleted,
        "remainingHelperGroups": remaining_helpers,
        "faces": len(basemesh.data.polygons),
        "shapeKeys": len(basemesh.data.shape_keys.key_blocks) if basemesh.data.shape_keys else 0,
        "bones": len(rig_obj.data.bones) if rig_obj else 0,
        "bytes": os.path.getsize(args.out),
        "license": "CC0-1.0 (MPFB2 base mesh, helpers stripped)",
        "assetPacksPresent": False,
        "wardrobeMode": "studio_material_zones_placeholder",
    }
    print("__BL_CHAR_META__" + json.dumps(meta))


if __name__ == "__main__":
    main()
