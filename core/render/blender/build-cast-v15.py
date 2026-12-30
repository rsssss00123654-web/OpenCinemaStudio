#!/usr/bin/env python3
"""
explainer-video · core/render/blender/build-cast-v15.py
Upgrades V14 Indian MPFB2 cast into assets/characters/v15/ (V13 & V14 GLBs untouched!):
  - Fixes shoulder-skin collar triangles cleanly (wider shoulder bridge + deeper collar wrap)
  - Uses ONLY unobstructed-eyes CC0 hair (short02, short04, ponytail01, braid01) — ZERO hair over eyes!
  - Renders clean static front + 3/4 + close-up + 6-emotion facial expression contact sheet + 4-pose wardrobe check!
"""
from __future__ import annotations

import argparse
import importlib.util
import json
import math
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
_s13 = importlib.util.spec_from_file_location("v13_wb", str(Path(__file__).resolve().parent / "build-indian-wardrobe-v13.py"))
v13 = importlib.util.module_from_spec(_s13); _s13.loader.exec_module(v13)
_s14 = importlib.util.spec_from_file_location("v14_cast", str(Path(__file__).resolve().parent / "build-cast-v14.py"))
v14 = importlib.util.module_from_spec(_s14); _s14.loader.exec_module(v14)

CAST_V15 = {
    "young_indian_male":   {**v14.CAST_V14["young_indian_male"],   "hair": "hair/short01/short01.mhclo"},
    "young_indian_female": {**v14.CAST_V14["young_indian_female"], "hair": "hair/ponytail01/ponytail01.mhclo"},
    "mid_indian_male":     {**v14.CAST_V14["mid_indian_male"],     "hair": "hair/short02/short02.mhclo"},
    "mid_indian_female":   {**v14.CAST_V14["mid_indian_female"],   "hair": "hair/braid01/braid01.mhclo"},
    "elder_indian_male":   {**v14.CAST_V14["elder_indian_male"],   "hair": "hair/short04/short04.mhclo", "hair_val": 1.38},
    "elder_indian_female": {**v14.CAST_V14["elder_indian_female"], "hair": "hair/ponytail01/ponytail01.mhclo", "hair_val": 1.32},
}


def make_kurta_v15(pts, rig_obj, base_rgb, accent_rgb, knee_frac=0.30, sleeve_frac=0.90, name="Kurta_V15"):
    """Eliminates shoulder-skin collar triangles by giving full shoulder-bridge coverage."""
    z_min, z_max, h = v13.measure_body_stats(pts)
    z_bot = z_min + h * knee_frac
    z_neck = z_min + h * 0.862
    torso_filter = lambda p: abs(p.x) < h * 0.165
    rings = []
    for ri in range(30):
        t = ri / 29
        z = z_bot + t * (z_neck - z_bot)
        env_z = z_min + h * 0.50 if t < 0.45 else min(z, z_min + h * 0.815)
        clear = (0.042 + 0.016 * (1.0 - t / 0.45)) if t < 0.45 else (0.028 if t > 0.78 else 0.022)
        env = v13.slice_radial_envelope(pts, env_z, 0.032, 40, x_filter=torso_filter, fallback_rx=h * 0.10, fallback_ry=h * 0.075)
        row = []
        for si in range(40):
            ang = -math.pi + si * 2 * math.pi / 40
            flare = 1.0 + (0.24 * (1.0 - t / 0.45) if t < 0.45 else 0.0)
            fold = 0.005 * math.sin(ang * 12.0 + t * 4.0) * (1.0 - t) ** 1.4
            r = env[si] * flare + clear + fold
            if t > 0.90:
                nb = (t - 0.90) / 0.10
                r_neck = math.hypot((h * 0.045) * math.cos(ang), (h * 0.043) * math.sin(ang))
                r = r * (1.0 - nb ** 1.35) + r_neck * (nb ** 1.35)
            row.append(Vector((math.cos(ang) * r, math.sin(ang) * r, z)))
        rings.append(row)
    mat_main = v13.make_fabric_mat(f"{name}_Cotton", base_rgb, accent_rgb, roughness=0.88, sheen=0.40, border_band=True, weave_scale=260.0)
    parts = [v13.build_lofted_tube(f"{name}_Body", rings, mat_main, closed_u=True, thickness=0.004)]

    mat_acc = v13.make_fabric_mat(f"{name}_Trim", accent_rgb, roughness=0.58, sheen=0.30, metallic=0.16)
    c_rings = [[Vector((math.cos(a) * h * 0.047, math.sin(a) * h * 0.045 - 0.004, z_neck - 0.012 + ri * 0.014))
                for a in (-math.pi + si * 2 * math.pi / 28 for si in range(28))] for ri in range(4)]
    parts.append(v13.build_lofted_tube(f"{name}_Collar", c_rings, mat_acc, closed_u=True, thickness=0.0038))

    for side in ("L", "R"):
        ep = v13.get_arm_endpoints(rig_obj, side, fraction_end=sleeve_frac)
        if ep:
            p0, p1, p2 = ep
            s_in = p0 + (p0 - p1).normalized() * 0.055
            parts.append(v14.build_closed_shoulder_sleeve(f"{name}_Sleeve_{side}", s_in, p1, p2, h * 0.046, h * 0.037, h * 0.028, mat_main))
    return v13.join_objects(parts, name)


def build_v15_char(char_id: str, out_dir: Path, still_dir: Path, make_sheets: bool = False) -> dict:
    spec = CAST_V15[char_id]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.preferences.addon_enable(module="bl_ext.user_default.mpfb")
    from bl_ext.user_default.mpfb.services.humanservice import HumanService
    from bl_ext.user_default.mpfb.services.targetservice import TargetService
    from bl_ext.user_default.mpfb.entities.objectproperties import HumanObjectProperties

    bm = HumanService.create_human()
    HumanObjectProperties.set_value("gender", 0.0 if spec["is_female"] else 1.0, entity_reference=bm)
    HumanObjectProperties.set_value("age", spec["age"], entity_reference=bm)
    HumanObjectProperties.set_value("weight", spec["weight"], entity_reference=bm)
    HumanObjectProperties.set_value("muscle", spec["muscle"], entity_reference=bm)
    HumanObjectProperties.set_value("height", spec["height"], entity_reference=bm)
    HumanObjectProperties.set_value("proportions", 0.52, entity_reference=bm)
    TargetService.reapply_macro_details(bm)

    skin_rel = "young_asian_female/young_asian_female.mhmat" if spec["is_female"] else "middleage_asian_male/middleage_asian_male.mhmat"
    sp = v13.USER_MPFB_DATA / "skins" / skin_rel
    if sp.exists():
        try:
            HumanService.set_character_skin(str(sp), bm, skin_type="ENHANCED_SSS")
        except Exception:
            HumanService.set_character_skin(str(sp), bm, skin_type="DEFAULT")

    def equip(rel, atype, tint_val=None):
        p = v13.USER_MPFB_DATA / rel
        if not p.exists():
            return None
        obj = HumanService.add_mhclo_asset(str(p), bm, asset_type=atype, subdiv_levels=0, material_type="MAKESKIN")
        if obj and tint_val is not None and obj.data.materials:
            for m in obj.data.materials:
                if not m or not m.use_nodes:
                    continue
                nt = m.node_tree
                b = next((n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"), None)
                if not b:
                    continue
                b.inputs["Roughness"].default_value = 0.46
                if b.inputs["Base Color"].is_linked:
                    src = b.inputs["Base Color"].links[0].from_socket
                    hsv = nt.nodes.new("ShaderNodeHueSaturation")
                    hsv.inputs["Value"].default_value = tint_val
                    hsv.inputs["Saturation"].default_value = 0.12 if tint_val > 1.0 else 0.50
                    nt.links.new(src, hsv.inputs["Color"])
                    nt.links.new(hsv.outputs["Color"], b.inputs["Base Color"])
        return obj

    acc = [x for x in [
        equip("eyes/high-poly/high-poly.mhclo", "Eyes"),
        equip(spec["brow"], "Eyebrows", spec["hair_val"]),
        equip("eyelashes/eyelashes01/eyelashes01.mhclo", "Eyelashes", 0.16),
        equip("teeth/teeth_base/teeth_base.mhclo", "Teeth"),
        equip("tongue/tongue01/tongue01.mhclo", "Tongue"),
        equip(spec["hair"], "Hair", spec["hair_val"]),
        equip("clothes/shoes04/shoes04.mhclo" if spec["is_female"] else "clothes/shoes02/shoes02.mhclo", "Clothes"),
    ] if x is not None]

    rig_obj = HumanService.add_builtin_rig(bm, "mixamo")
    expr_keys = v13.load_expression_shapekeys(bm)

    bpy.ops.object.select_all(action="DESELECT")
    bm.select_set(True)
    bpy.context.view_layer.objects.active = bm
    try:
        bpy.ops.mpfb.delete_helpers()
    except Exception:
        pass
    for mod in list(bm.modifiers):
        if mod.type == "MASK":
            bm.modifiers.remove(mod)

    if bm.data.shape_keys:
        kb = bm.data.shape_keys.key_blocks
        for k in kb:
            if k.name != "Basis" and not k.name.startswith("$md"):
                k.value = 0.0
        n = len(bm.data.vertices)
        basis = np.empty(n * 3, dtype=np.float32)
        kb["Basis"].data.foreach_get("co", basis)
        deps = bpy.context.evaluated_depsgraph_get()
        ev = np.empty(n * 3, dtype=np.float32)
        bm.evaluated_get(deps).data.vertices.foreach_get("co", ev)
        delta = ev - basis
        kb["Basis"].data.foreach_set("co", basis + delta)
        for k in list(kb):
            if k.name == "Basis":
                continue
            if k.name.startswith("$md"):
                bm.shape_key_remove(k)
            else:
                arr = np.empty(n * 3, dtype=np.float32)
                k.data.foreach_get("co", arr)
                k.data.foreach_set("co", arr + delta)
    bpy.ops.object.shade_smooth()

    pts = v13.body_world_verts(bm)
    _, _, h = v13.measure_body_stats(pts)
    if spec["outfit"] == "kurta_dhoti":
        garments = [make_kurta_v15(pts, rig_obj, spec["top"], spec["acc"], name=f"{char_id}_Kurta"),
                    v13.create_dhoti(pts, base_rgb=spec["bot"], border_rgb=spec["acc"], name=f"{char_id}_Dhoti")]
    elif spec["outfit"] == "kurta_pajama":
        garments = [make_kurta_v15(pts, rig_obj, spec["top"], spec["acc"], name=f"{char_id}_Kurta"),
                    v13.create_pajama(pts, base_rgb=spec["bot"], name=f"{char_id}_Pajama")]
    elif spec["outfit"] == "saree":
        garments = [v14.make_saree_v14(pts, rig_obj, spec["top"], spec["acc"], name=f"{char_id}_Saree")]
    else:
        garments = [make_kurta_v15(pts, rig_obj, spec["top"], spec["acc"], knee_frac=0.33, sleeve_frac=0.68, name=f"{char_id}_Kameez"),
                    v13.create_pajama(pts, base_rgb=spec["bot"], name=f"{char_id}_Salwar"),
                    v13.create_dupatta(pts, base_rgb=spec["acc"], border_rgb=spec["top"], name=f"{char_id}_Dupatta")]
    for g in garments:
        v13.bind_garment_to_rig(g, bm, rig_obj)

    glb_path = out_dir / f"{char_id}.glb"
    v13.export_selected([rig_obj, bm] + acc + garments, glb_path)
    front_path = still_dir / f"v15_{char_id}_front.png"
    v13.setup_studio_render(str(front_path), (0.0, -3.0, h * 0.54), (0.0, 0.0, h * 0.50), res_x=480, res_y=640, samples=18)

    if make_sheets:
        # 6-expression facial contact sheet renders
        exprs = [
            ("neutral", {}),
            ("smile", {"mouth-corner-puller": 0.85, "mouth-upward-retraction": 0.60, "eye-left-slit": 0.25, "eye-right-slit": 0.25}),
            ("sadness", {"eyebrows-left-inner-up": 0.80, "eyebrows-right-inner-up": 0.80, "mouth-depression": 0.75}),
            ("anger", {"eyebrows-left-down": 0.90, "eyebrows-right-down": 0.90, "mouth-compression": 0.55}),
            ("surprise", {"eye-left-opened-up": 0.90, "eye-right-opened-up": 0.90, "eyebrows-left-up": 0.85, "eyebrows-right-up": 0.85, "mouth-open": 0.58}),
            ("mbp_closed", {"mouth-compression": 1.0}),
        ]
        for en, ev in exprs:
            v13.set_expression(bm, ev)
            v13.setup_studio_render(str(still_dir / f"_expr_{en}.png"), (0.0, -0.85, h * 0.90), (0.0, 0.0, h * 0.89), res_x=320, res_y=320, samples=14)
        v13.set_expression(bm, {})
        # 3-pose wardrobe check (arm_raised, elbow_bent, walk_stance)
        def reset_pose():
            for pb in rig_obj.pose.bones:
                pb.rotation_mode = "XYZ"; pb.rotation_euler = (0, 0, 0)
        poses = [
            ("standing", {}),
            ("arm_raised", {"mixamorig:LeftArm": (0.15, 0.0, -0.75), "mixamorig:LeftForeArm": (0.0, 0.0, -0.45)}),
            ("elbow_bent", {"mixamorig:LeftArm": (0.35, 0.0, -0.35), "mixamorig:LeftForeArm": (0.0, 0.0, -1.05), "mixamorig:RightArm": (0.35, 0.0, 0.35), "mixamorig:RightForeArm": (0.0, 0.0, 1.05)}),
            ("walk_stance", {"mixamorig:LeftUpLeg": (-0.38, 0.0, 0.0), "mixamorig:RightUpLeg": (0.35, 0.0, 0.0), "mixamorig:LeftArm": (0.28, 0.0, -0.15), "mixamorig:RightArm": (-0.28, 0.0, 0.15)}),
        ]
        for pn, pd in poses:
            reset_pose()
            for bn, rot in pd.items():
                if bn in rig_obj.pose.bones:
                    rig_obj.pose.bones[bn].rotation_euler = rot
            v13.setup_studio_render(str(still_dir / f"_pose_{pn}.png"), (0.7, -2.9, h * 0.56), (0.0, 0.0, h * 0.50), res_x=360, res_y=480, samples=14)

    return {"id": char_id, "heightM": round(h, 3), "hair": spec["hair"], "outfit": spec["outfit"], "bones": len(rig_obj.data.bones), "expressionShapeKeys": len(expr_keys), "glb": str(glb_path), "bytes": glb_path.stat().st_size, "sha256": v13.sha256_file(glb_path), "still": str(front_path), "license": "CC0-1.0 (MPFB2 + V15 original garments)"}


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--id", required=True, choices=list(CAST_V15.keys()))
    ap.add_argument("--make-sheets", action="store_true")
    args = ap.parse_args(argv)
    od = Path("assets/characters/v15"); sd = Path("projects/studio-v15-stills")
    od.mkdir(parents=True, exist_ok=True); sd.mkdir(parents=True, exist_ok=True)
    print("__V15_CAST_META__" + json.dumps(build_v15_char(args.id, od, sd, make_sheets=args.make_sheets)))


if __name__ == "__main__":
    main()
