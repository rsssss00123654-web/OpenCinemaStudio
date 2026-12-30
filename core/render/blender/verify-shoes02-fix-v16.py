#!/usr/bin/env python3
"""
explainer-video · core/render/blender/verify-shoes02-fix-v16.py
Fixes the V15 walk_stance shoes02 defect:
  Root cause: add_mhclo_asset() leaves shoes02 parented to basemesh with 0 modifiers & 0 vertex groups.
  Fix: Transfer bone weights from rigged MPFB2 basemesh via DATA_TRANSFER + bind ARMATURE modifier.
Renders ONE static walk_stance proof still (ZERO video!) to verify shoes track the stepping feet.
"""
import importlib.util, sys
from pathlib import Path
import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))
_s13 = importlib.util.spec_from_file_location("v13_wb", str(Path(__file__).resolve().parent / "build-indian-wardrobe-v13.py"))
v13 = importlib.util.module_from_spec(_s13); _s13.loader.exec_module(v13)

def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.preferences.addon_enable(module="bl_ext.user_default.mpfb")
    from bl_ext.user_default.mpfb.services.humanservice import HumanService
    from bl_ext.user_default.mpfb.services.targetservice import TargetService
    from bl_ext.user_default.mpfb.entities.objectproperties import HumanObjectProperties

    bm = HumanService.create_human()
    HumanObjectProperties.set_value("gender", 1.0, entity_reference=bm)
    HumanObjectProperties.set_value("age", 0.50, entity_reference=bm)
    HumanObjectProperties.set_value("height", 0.58, entity_reference=bm)
    TargetService.reapply_macro_details(bm)

    shoes = HumanService.add_mhclo_asset(str(v13.USER_MPFB_DATA / "clothes/shoes02/shoes02.mhclo"), bm, asset_type="Clothes", subdiv_levels=0, material_type="MAKESKIN")
    rig = HumanService.add_builtin_rig(bm, "mixamo")

    # THE FIX: transfer bone vertex weights & bind Armature modifier to shoes02!
    v13.bind_garment_to_rig(shoes, bm, rig)
    shoes_vgs = len(shoes.vertex_groups)
    shoes_arm = any(m.type == "ARMATURE" and m.object == rig for m in shoes.modifiers)

    # Pose into walk_stance
    for bn, rot in {
        "mixamorig:LeftUpLeg": (-0.42, 0.0, 0.0),
        "mixamorig:RightUpLeg": (0.38, 0.0, 0.0),
        "mixamorig:LeftLeg": (0.18, 0.0, 0.0),
    }.items():
        if bn in rig.pose.bones:
            rig.pose.bones[bn].rotation_mode = "XYZ"
            rig.pose.bones[bn].rotation_euler = rot

    out = "projects/studio-v16-stills/v16_shoes02_walk_fixed.png"
    Path(out).parent.mkdir(parents=True, exist_ok=True)
    v13.setup_studio_render(out, (2.2, -1.8, 0.45), (0.0, 0.0, 0.28), res_x=640, res_y=480, samples=20)
    print(f"SHOES_FIX_OK vgroups={shoes_vgs} armature_bound={shoes_arm} out={out}")

if __name__ == "__main__":
    main()
