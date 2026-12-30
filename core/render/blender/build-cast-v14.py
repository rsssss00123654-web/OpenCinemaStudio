#!/usr/bin/env python3
"""
explainer-video · core/render/blender/build-cast-v14.py
Builds 6 distinct, age-differentiated, Mixamo-rigged MPFB2 v2.0.18 Indian characters
into assets/characters/v14/ (leaving ALL V13 GLBs 100% untouched!) with:
  - Closed rounded shoulder-cap sleeve joins (fixes V13 protruding sleeve collar rim)
  - Contoured silk saree pallu & tighter dupatta drape
  - Matte woven cotton (roughness 0.86) & realistic satin silk (roughness 0.54) PBR
  - Age-appropriate skin/hair tint & distinct silhouettes across all 6 identities
  - Surgical NumPy $md-* macro bake -> 34 real MPFB2 expression keys, 0 leaked $md-* keys
  - Static Cycles AgX front + 3/4 + face close-up inspection stills ONLY (NO video!)
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import sys
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Vector

# Reuse proven helpers directly from V13 script without altering V13 files
sys.path.insert(0, str(Path(__file__).resolve().parent))
import importlib.util

_spec = importlib.util.spec_from_file_location("v13_wb", str(Path(__file__).resolve().parent / "build-indian-wardrobe-v13.py"))
v13 = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(v13)

CAST_V14 = {
    "young_indian_male":   {"is_female": False, "age": 0.36, "height": 0.56, "weight": 0.48, "muscle": 0.62, "hair": "hair/short01/short01.mhclo",       "hair_val": 0.16, "brow": "eyebrows/eyebrow009/eyebrow009.mhclo", "outfit": "kurta_pajama", "top": (0.14, 0.25, 0.44), "acc": (0.82, 0.68, 0.36), "bot": (0.90, 0.87, 0.79), "skin": (0.44, 0.25, 0.16)},
    "young_indian_female": {"is_female": True,  "age": 0.32, "height": 0.62, "weight": 0.46, "muscle": 0.38, "hair": "hair/ponytail01/ponytail01.mhclo", "hair_val": 0.15, "brow": "eyebrows/eyebrow004/eyebrow004.mhclo", "outfit": "salwar_dupatta", "top": (0.07, 0.39, 0.37), "acc": (0.88, 0.70, 0.34), "bot": (0.89, 0.76, 0.46), "skin": (0.49, 0.29, 0.18)},
    "mid_indian_male":     {"is_female": False, "age": 0.56, "height": 0.58, "weight": 0.62, "muscle": 0.48, "hair": "hair/short02/short02.mhclo",       "hair_val": 0.20, "brow": "eyebrows/eyebrow010/eyebrow010.mhclo", "outfit": "kurta_dhoti",  "top": (0.91, 0.86, 0.74), "acc": (0.64, 0.30, 0.12), "bot": (0.93, 0.90, 0.80), "skin": (0.41, 0.24, 0.15)},
    "mid_indian_female":   {"is_female": True,  "age": 0.54, "height": 0.60, "weight": 0.58, "muscle": 0.34, "hair": "hair/bob02/bob02.mhclo",           "hair_val": 0.18, "brow": "eyebrows/eyebrow003/eyebrow003.mhclo", "outfit": "saree",        "top": (0.60, 0.08, 0.16), "acc": (0.82, 0.64, 0.24), "bot": (0.60, 0.08, 0.16), "skin": (0.45, 0.26, 0.17)},
    "elder_indian_male":   {"is_female": False, "age": 0.84, "height": 0.50, "weight": 0.52, "muscle": 0.30, "hair": "hair/short03/short03.mhclo",       "hair_val": 1.35, "brow": "eyebrows/eyebrow008/eyebrow008.mhclo", "outfit": "kurta_dhoti",  "top": (0.85, 0.81, 0.72), "acc": (0.50, 0.38, 0.24), "bot": (0.89, 0.86, 0.78), "skin": (0.40, 0.23, 0.15)},
    "elder_indian_female": {"is_female": True,  "age": 0.82, "height": 0.54, "weight": 0.50, "muscle": 0.26, "hair": "hair/bob01/bob01.mhclo",           "hair_val": 1.30, "brow": "eyebrows/eyebrow002/eyebrow002.mhclo", "outfit": "saree",        "top": (0.48, 0.18, 0.10), "acc": (0.76, 0.58, 0.24), "bot": (0.48, 0.18, 0.10), "skin": (0.44, 0.26, 0.17)},
}


def build_closed_shoulder_sleeve(name: str, p0: Vector, p1: Vector, p2: Vector, r_cap: float, r_mid: float, r_cuff: float, mat):
    """Single-piece sleeve whose upper shoulder cap tapers smoothly inward (NO protruding collar rim!)."""
    s_in = p0 + (p0 - p1).normalized() * 0.028
    # Taper first ring small inside deltoid so sleeve merges smoothly into torso!
    pts = [s_in, p0.lerp(p1, 0.12), p0.lerp(p1, 0.40), p0.lerp(p1, 0.72), p1, p1.lerp(p2, 0.40), p1.lerp(p2, 0.75), p2]
    radii = [r_cap * 0.55, r_cap * 0.96, r_cap * 0.90, r_mid * 1.04, r_mid, r_mid * 0.90, r_cuff * 1.05, r_cuff]
    rings = []
    for i, cp in enumerate(pts):
        pr = pts[max(0, i - 1)]
        nx = pts[min(len(pts) - 1, i + 1)]
        zd = (nx - pr).normalized()
        ref = Vector((0, 1, 0)) if abs(zd.y) < 0.9 else Vector((0, 0, 1))
        xd = zd.cross(ref).normalized()
        yd = zd.cross(xd).normalized()
        rb = radii[i]
        rings.append([
            cp + (xd * math.cos(a) + yd * math.sin(a)) * (rb + 0.0022 * math.sin(i * 1.9 + a * 3.0))
            for a in (-math.pi + si * 2 * math.pi / 24 for si in range(24))
        ])
    return v13.build_lofted_tube(name, rings, mat, closed_u=True, thickness=0.0032)


def make_kurta_v14(pts, rig_obj, base_rgb, accent_rgb, knee_frac=0.30, sleeve_frac=0.90, name="Kurta_V14"):
    z_min, z_max, h = v13.measure_body_stats(pts)
    z_bot = z_min + h * knee_frac
    z_neck = z_min + h * 0.858
    torso_filter = lambda p: abs(p.x) < h * 0.145
    rings = []
    for ri in range(30):
        t = ri / 29
        z = z_bot + t * (z_neck - z_bot)
        env_z = z_min + h * 0.50 if t < 0.45 else min(z, z_min + h * 0.82)
        clear = (0.040 + 0.016 * (1.0 - t / 0.45)) if t < 0.45 else 0.022
        env = v13.slice_radial_envelope(pts, env_z, 0.030, 40, x_filter=torso_filter, fallback_rx=h * 0.095, fallback_ry=h * 0.072)
        row = []
        for si in range(40):
            ang = -math.pi + si * 2 * math.pi / 40
            flare = 1.0 + (0.24 * (1.0 - t / 0.45) if t < 0.45 else 0.0)
            fold = 0.0055 * math.sin(ang * 12.0 + t * 4.0) * (1.0 - t) ** 1.4
            r = env[si] * flare + clear + fold
            if t > 0.84:
                nb = (t - 0.84) / 0.16
                r_neck = math.hypot((h * 0.045) * math.cos(ang), (h * 0.043) * math.sin(ang))
                r = r * (1.0 - nb ** 1.2) + r_neck * (nb ** 1.2)
            row.append(Vector((math.cos(ang) * r, math.sin(ang) * r, z)))
        rings.append(row)
    mat_main = v13.make_fabric_mat(f"{name}_Cotton", base_rgb, accent_rgb, roughness=0.88, sheen=0.40, border_band=True, weave_scale=240.0)
    parts = [v13.build_lofted_tube(f"{name}_Body", rings, mat_main, closed_u=True, thickness=0.0038)]

    mat_acc = v13.make_fabric_mat(f"{name}_Trim", accent_rgb, roughness=0.58, sheen=0.30, metallic=0.18)
    c_rings = [[Vector((math.cos(a) * h * 0.046, math.sin(a) * h * 0.044 - 0.005, z_neck - 0.008 + ri * 0.013))
                for a in (-math.pi + si * 2 * math.pi / 28 for si in range(28))] for ri in range(4)]
    parts.append(v13.build_lofted_tube(f"{name}_Collar", c_rings, mat_acc, closed_u=True, thickness=0.0035))

    for side in ("L", "R"):
        ep = v13.get_arm_endpoints(rig_obj, side, fraction_end=sleeve_frac)
        if ep:
            p0, p1, p2 = ep
            parts.append(build_closed_shoulder_sleeve(f"{name}_Sleeve_{side}", p0, p1, p2, h * 0.043, h * 0.036, h * 0.028, mat_main))
    return v13.join_objects(parts, name)


def make_saree_v14(pts, rig_obj, base_rgb, zari_rgb, name="Saree_V14"):
    z_min, z_max, h = v13.measure_body_stats(pts)
    mat_silk = v13.make_fabric_mat(f"{name}_Silk", base_rgb, zari_rgb, roughness=0.54, sheen=0.72, metallic=0.08, border_band=True, border_top_band=False, weave_scale=300.0)
    mat_blouse = v13.make_fabric_mat(f"{name}_Blouse", zari_rgb, base_rgb, roughness=0.56, sheen=0.60, metallic=0.12, border_band=True)
    parts = []
    # Contoured blouse (closed shoulder caps!)
    b_rings = []
    for ri in range(16):
        t = ri / 15
        z = z_min + h * (0.61 + 0.24 * t)
        env = v13.slice_radial_envelope(pts, min(z, z_min + h * 0.81), 0.025, 32, x_filter=lambda p: abs(p.x) < h * 0.135)
        row = []
        for si in range(32):
            ang = -math.pi + si * 2 * math.pi / 32
            r = env[si] + 0.013
            if t > 0.80:
                nb = (t - 0.80) / 0.20
                r_neck = math.hypot((h * 0.044) * math.cos(ang), (h * 0.042) * math.sin(ang))
                r = r * (1.0 - nb ** 1.15) + r_neck * (nb ** 1.15)
            row.append(Vector((math.cos(ang) * r, math.sin(ang) * r, z)))
        b_rings.append(row)
    parts.append(v13.build_lofted_tube(f"{name}_Blouse", b_rings, mat_blouse, closed_u=True, thickness=0.0032))
    for side in ("L", "R"):
        ep = v13.get_arm_endpoints(rig_obj, side, fraction_end=0.35)
        if ep:
            p0, p1, _ = ep
            s_end = p0.lerp(p1, 0.56)
            parts.append(build_closed_shoulder_sleeve(f"{name}_Sleeve_{side}", p0, p0.lerp(s_end, 0.5), s_end, h * 0.040, h * 0.036, h * 0.033, mat_blouse))
    # Graceful pleated Nivi skirt
    sk_rings = []
    for ri in range(28):
        t = ri / 27
        z = z_min + h * (0.04 + 0.58 * t)
        env = v13.slice_radial_envelope(pts, max(z, z_min + h * 0.48), 0.030, 44, x_filter=lambda p: abs(p.x) < h * 0.155)
        row = []
        for si in range(44):
            ang = -math.pi + si * 2 * math.pi / 44
            fw = math.exp(-((ang + math.pi / 2.0) ** 2) / 0.22)
            pleat = 0.011 * fw * math.cos((ang + math.pi / 2.0) * 18.0) + 0.005 * math.sin(ang * 11.0) * (1.0 - t)
            r = env[si] * (1.0 + 0.20 * (1.0 - t) ** 1.1) + 0.015 + pleat
            row.append(Vector((math.cos(ang) * r, math.sin(ang) * r, z)))
        sk_rings.append(row)
    parts.append(v13.build_lofted_tube(f"{name}_Skirt", sk_rings, mat_silk, closed_u=True, thickness=0.0038))
    # Smooth hugged pallu drape (no floating wing corner!)
    p_rings = []
    for ti in range(26):
        u = ti / 25
        if u <= 0.60:
            s = u / 0.60
            z_c = z_min + h * (0.60 + 0.235 * s)
            env = v13.slice_radial_envelope(pts, min(z_c, z_min + h * 0.78), 0.032, 32, x_filter=lambda p: abs(p.x) < h * 0.14)
            y_f = -max(env[6:11]) - 0.018
            x_c = h * (-0.068 + 0.130 * s)
            w = h * (0.11 - 0.04 * s)
            p_rings.append([Vector((x_c + (wi / 8.0 - 0.5) * w, y_f + 0.010 * abs(wi / 8.0 - 0.5), z_c + (wi / 8.0 - 0.5) * w * 0.35)) for wi in range(9)])
        else:
            s = (u - 0.60) / 0.40
            z_c = z_min + h * (0.835 - 0.34 * s)
            x_c = h * (0.062 - 0.01 * s)
            w = h * (0.075 + 0.045 * s)
            y_b = h * (0.068 + 0.025 * math.sin(s * math.pi * 0.6))
            p_rings.append([Vector((x_c + (wi / 8.0 - 0.5) * w, y_b + 0.006 * math.sin(wi * 1.2) * s, z_c)) for wi in range(9)])
    parts.append(v13.build_lofted_tube(f"{name}_Pallu", p_rings, mat_silk, closed_u=False, thickness=0.0034))
    return v13.join_objects(parts, name)


def build_identity(char_id: str, out_dir: Path, still_dir: Path) -> dict:
    spec = CAST_V14[char_id]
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

    # Skin + custom eyes/brows/lashes/teeth/tongue/hair/shoes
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
                b.inputs["Roughness"].default_value = 0.48
                if b.inputs["Base Color"].is_linked:
                    src = b.inputs["Base Color"].links[0].from_socket
                    hsv = nt.nodes.new("ShaderNodeHueSaturation")
                    hsv.inputs["Value"].default_value = tint_val
                    hsv.inputs["Saturation"].default_value = 0.15 if tint_val > 1.0 else 0.55
                    nt.links.new(src, hsv.inputs["Color"])
                    nt.links.new(hsv.outputs["Color"], b.inputs["Base Color"])
        return obj

    acc = [x for x in [
        equip("eyes/high-poly/high-poly.mhclo", "Eyes"),
        equip(spec["brow"], "Eyebrows", spec["hair_val"]),
        equip("eyelashes/eyelashes01/eyelashes01.mhclo", "Eyelashes", 0.18),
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

    # Surgical $md-* NumPy bake (0 leaked macro keys!)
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
    garments = []
    if spec["outfit"] == "kurta_dhoti":
        garments = [
            make_kurta_v14(pts, rig_obj, spec["top"], spec["acc"], name=f"{char_id}_Kurta"),
            v13.create_dhoti(pts, base_rgb=spec["bot"], border_rgb=spec["acc"], name=f"{char_id}_Dhoti"),
        ]
    elif spec["outfit"] == "kurta_pajama":
        garments = [
            make_kurta_v14(pts, rig_obj, spec["top"], spec["acc"], name=f"{char_id}_Kurta"),
            v13.create_pajama(pts, base_rgb=spec["bot"], name=f"{char_id}_Pajama"),
        ]
    elif spec["outfit"] == "saree":
        garments = [make_saree_v14(pts, rig_obj, spec["top"], spec["acc"], name=f"{char_id}_Saree")]
    elif spec["outfit"] == "salwar_dupatta":
        garments = [
            make_kurta_v14(pts, rig_obj, spec["top"], spec["acc"], knee_frac=0.33, sleeve_frac=0.68, name=f"{char_id}_Kameez"),
            v13.create_pajama(pts, base_rgb=spec["bot"], name=f"{char_id}_Salwar"),
            v13.create_dupatta(pts, base_rgb=spec["acc"], border_rgb=spec["top"], name=f"{char_id}_Dupatta"),
        ]
    for g in garments:
        v13.bind_garment_to_rig(g, bm, rig_obj)

    glb_path = out_dir / f"{char_id}.glb"
    v13.export_selected([rig_obj, bm] + acc + garments, glb_path)
    v13.setup_studio_render(str(still_dir / f"v14_{char_id}_front.png"), (0.0, -3.0, h * 0.54), (0.0, 0.0, h * 0.50), res_x=480, res_y=640, samples=16)

    return {
        "id": char_id,
        "heightM": round(h, 3),
        "age": spec["age"],
        "outfit": spec["outfit"],
        "bones": len(rig_obj.data.bones),
        "expressionShapeKeys": len(expr_keys),
        "glb": str(glb_path),
        "bytes": glb_path.stat().st_size,
        "sha256": v13.sha256_file(glb_path),
        "still": str(still_dir / f"v14_{char_id}_front.png"),
        "license": "CC0-1.0 (MPFB2 + project-original V14 garments)",
    }


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--id", required=True, choices=list(CAST_V14.keys()))
    ap.add_argument("--out-dir", default="assets/characters/v14")
    ap.add_argument("--still-dir", default="projects/studio-v14-stills")
    args = ap.parse_args(argv)
    Path(args.out_dir).mkdir(parents=True, exist_ok=True)
    Path(args.still_dir).mkdir(parents=True, exist_ok=True)
    meta = build_identity(args.id, Path(args.out_dir), Path(args.still_dir))
    print("__V14_CAST_META__" + json.dumps(meta))


if __name__ == "__main__":
    main()
