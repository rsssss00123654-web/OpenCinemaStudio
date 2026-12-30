#!/usr/bin/env python3
"""
explainer-video · core/render/blender/build-indian-wardrobe-v13.py
Builds original, CC0-1.0, anatomically fitted & rigged Indian wardrobe GLBs
(kurta, pajama, dhoti, saree, salwar suit, dupatta) directly off real MPFB2 v2.0.18
human bodies inside Blender 4.5.18 LTS, attaches all 34 MPFB2 facial expression
shape keys + Mixamo rig + CC0 eyes/brows/lashes/hair/teeth/shoes, exports standalone
garment GLBs & full dressed character GLBs, and renders Cycles static QA stills (NO video!).
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import os
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector

USER_MPFB_DATA = Path.home() / ".config/blender/4.5/extensions/.user/user_default/mpfb/data"
SYS_MPFB_DATA = Path.home() / ".config/blender/4.5/extensions/user_default/mpfb/data"


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def make_fabric_mat(
    name: str,
    base_rgb: tuple[float, float, float],
    accent_rgb: tuple[float, float, float] | None = None,
    roughness: float = 0.78,
    sheen: float = 0.35,
    metallic: float = 0.0,
    border_band: bool = False,
    border_top_band: bool = False,
    weave_scale: float = 180.0,
):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if "Sheen Weight" in bsdf.inputs:
        bsdf.inputs["Sheen Weight"].default_value = sheen

    tc = nt.nodes.new("ShaderNodeTexCoord")
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = weave_scale
    noise.inputs["Detail"].default_value = 4.0
    nt.links.new(tc.outputs["Object"], noise.inputs["Vector"])

    # Subtle bump for woven cotton / silk texture
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.08
    bump.inputs["Distance"].default_value = 0.002
    nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

    if border_band and accent_rgb:
        # Use UV Y-coord for crisp gold zari / contrasting hem borders
        sep = nt.nodes.new("ShaderNodeSeparateXYZ")
        nt.links.new(tc.outputs["UV"], sep.inputs["Vector"])
        lt = nt.nodes.new("ShaderNodeMath")
        lt.operation = "LESS_THAN"
        lt.inputs[1].default_value = 0.085
        nt.links.new(sep.outputs["Y"], lt.inputs[0])
        if border_top_band:
            gt = nt.nodes.new("ShaderNodeMath")
            gt.operation = "GREATER_THAN"
            gt.inputs[1].default_value = 0.915
            nt.links.new(sep.outputs["Y"], gt.inputs[0])
            mx = nt.nodes.new("ShaderNodeMath")
            mx.operation = "MAXIMUM"
            nt.links.new(lt.outputs["Value"], mx.inputs[0])
            nt.links.new(gt.outputs["Value"], mx.inputs[1])
            fac_sock = mx.outputs["Value"]
        else:
            fac_sock = lt.outputs["Value"]

        mix = nt.nodes.new("ShaderNodeMix")
        mix.data_type = "RGBA"
        mix.inputs["A"].default_value = (*base_rgb, 1.0)
        mix.inputs["B"].default_value = (*accent_rgb, 1.0)
        nt.links.new(fac_sock, mix.inputs["Factor"])
        nt.links.new(mix.outputs["Result"], bsdf.inputs["Base Color"])

        # Slight metallic sheen on zari border
        m_mix = nt.nodes.new("ShaderNodeMapRange")
        m_mix.inputs["To Min"].default_value = metallic
        m_mix.inputs["To Max"].default_value = 0.55
        nt.links.new(fac_sock, m_mix.inputs["Value"])
        nt.links.new(m_mix.outputs["Result"], bsdf.inputs["Metallic"])
    else:
        bsdf.inputs["Base Color"].default_value = (*base_rgb, 1.0)

    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def body_world_verts(obj) -> list[Vector]:
    """Return all evaluated mesh vertices excluding MakeHuman HelperGeometry/JointCubes."""
    deps = bpy.context.evaluated_depsgraph_get()
    eo = obj.evaluated_get(deps)
    mesh = eo.to_mesh()
    mw = eo.matrix_world
    skip_groups = set()
    for vg in obj.vertex_groups:
        if vg.name in ("HelperGeometry", "JointCubes") or vg.name.startswith("helper-"):
            skip_groups.add(vg.index)
    pts = []
    for v in mesh.vertices:
        if skip_groups and any(g.group in skip_groups and g.weight > 0.1 for g in v.groups):
            continue
        pts.append(mw @ v.co)
    eo.to_mesh_clear()
    return pts


def slice_radial_envelope(
    pts: list[Vector],
    z: float,
    z_half: float,
    n_seg: int,
    cx: float = 0.0,
    cy: float = 0.0,
    x_filter=None,
    fallback_rx: float = 0.12,
    fallback_ry: float = 0.10,
) -> list[float]:
    bins = [0.0] * n_seg
    counts = [0] * n_seg
    for p in pts:
        if abs(p.z - z) > z_half:
            continue
        if x_filter and not x_filter(p):
            continue
        dx = p.x - cx
        dy = p.y - cy
        r = math.hypot(dx, dy)
        ang = math.atan2(dy, dx)
        idx = int(((ang + math.pi) / (2.0 * math.pi)) * n_seg) % n_seg
        if r > bins[idx]:
            bins[idx] = r
        counts[idx] += 1
    # Fill empty bins smoothly from neighbors or ellipse fallback
    out = bins[:]
    for i in range(n_seg):
        if out[i] <= 0.005:
            ang = -math.pi + (i + 0.5) * (2.0 * math.pi / n_seg)
            ell = math.hypot(fallback_rx * math.cos(ang), fallback_ry * math.sin(ang))
            # average nearby populated bins if available
            nbrs = [bins[(i + d) % n_seg] for d in (-2, -1, 1, 2) if bins[(i + d) % n_seg] > 0.005]
            out[i] = max(nbrs) if nbrs else ell
    # Mild circular smoothing to remove jagged vertex spikes
    sm = []
    for i in range(n_seg):
        val = 0.2 * out[(i - 1) % n_seg] + 0.6 * out[i] + 0.2 * out[(i + 1) % n_seg]
        sm.append(max(val, out[i] * 0.985))
    return sm


def build_lofted_tube(
    name: str,
    rings_xyz: list[list[Vector]],
    mat,
    closed_u: bool = True,
    cap_top: bool = False,
    thickness: float = 0.004,
):
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    n_rings = len(rings_xyz)
    n_seg = len(rings_xyz[0])
    v_grid = []
    for ri, ring in enumerate(rings_xyz):
        row = [bm.verts.new(p) for p in ring]
        v_grid.append(row)
    bm.verts.ensure_lookup_table()
    col_count = n_seg if closed_u else n_seg - 1
    for ri in range(n_rings - 1):
        v0 = ri / max(1, n_rings - 1)
        v1 = (ri + 1) / max(1, n_rings - 1)
        for ci in range(col_count):
            cn = (ci + 1) % n_seg
            u0 = ci / max(1, col_count)
            u1 = (ci + 1) / max(1, col_count)
            try:
                f = bm.faces.new((v_grid[ri][ci], v_grid[ri][cn], v_grid[ri + 1][cn], v_grid[ri + 1][ci]))
                f.smooth = True
                f.loops[0][uv_layer].uv = (u0, v0)
                f.loops[1][uv_layer].uv = (u1, v0)
                f.loops[2][uv_layer].uv = (u1, v1)
                f.loops[3][uv_layer].uv = (u0, v1)
            except ValueError:
                pass
    if cap_top and closed_u:
        bm.faces.new(v_grid[-1]).smooth = True
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat)
    # Give crisp cloth thickness so edges & hems look physical from any angle
    sol = obj.modifiers.new("FabricThickness", "SOLIDIFY")
    sol.thickness = thickness
    sol.offset = 1.0
    sub = obj.modifiers.new("Smooth", "SUBSURF")
    sub.levels = 1
    sub.render_levels = 1
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.ops.object.modifier_apply(modifier="FabricThickness")
    bpy.ops.object.modifier_apply(modifier="Smooth")
    bpy.ops.object.shade_smooth()
    return obj


def build_cylinder_along_arm(name: str, p_start: Vector, p_end: Vector, r_start: float, r_end: float, mat, n_seg: int = 20, n_rings: int = 10, fold_amp: float = 0.0025):
    axis = (p_end - p_start)
    length = axis.length
    if length < 0.01:
        return None
    z_dir = axis.normalized()
    ref = Vector((0, 1, 0)) if abs(z_dir.y) < 0.9 else Vector((0, 0, 1))
    x_dir = z_dir.cross(ref).normalized()
    y_dir = z_dir.cross(x_dir).normalized()
    rings = []
    for ri in range(n_rings):
        t = ri / (n_rings - 1)
        c = p_start.lerp(p_end, t)
        r_base = r_start * (1.0 - t) + r_end * t
        ring = []
        for si in range(n_seg):
            ang = -math.pi + si * (2.0 * math.pi / n_seg)
            wrinkle = fold_amp * math.sin(t * 20.0 + ang * 2.0) * math.sin(t * math.pi)
            r = r_base + wrinkle
            ring.append(c + (x_dir * math.cos(ang) + y_dir * math.sin(ang)) * r)
        rings.append(ring)
    return build_lofted_tube(name, rings, mat, closed_u=True, thickness=0.0035)


def join_objects(objs: list, name: str):
    objs = [o for o in objs if o is not None]
    if not objs:
        return None
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1:
        bpy.ops.object.join()
    joined = bpy.context.view_layer.objects.active
    joined.name = name
    return joined


def bind_garment_to_rig(garment_obj, body_obj, rig_obj):
    """Transfer real bone vertex weights from MPFB2 body mesh so garment deforms seamlessly."""
    if not rig_obj or not body_obj:
        return
    # Ensure modifier order & bind to same armature
    dt = garment_obj.modifiers.new("TransferWeights", "DATA_TRANSFER")
    dt.object = body_obj
    dt.use_vert_data = True
    dt.data_types_verts = {"VGROUP_WEIGHTS"}
    dt.vert_mapping = "POLYINTERP_NEAREST"
    bpy.ops.object.select_all(action="DESELECT")
    garment_obj.select_set(True)
    bpy.context.view_layer.objects.active = garment_obj
    bpy.ops.object.datalayout_transfer(modifier="TransferWeights")
    bpy.ops.object.modifier_apply(modifier="TransferWeights")
    # Remove any MakeHuman helper vertex groups accidentally copied
    for vg in list(garment_obj.vertex_groups):
        if vg.name in ("HelperGeometry", "JointCubes") or vg.name.startswith("helper-"):
            garment_obj.vertex_groups.remove(vg)
    # Normalize weights so rigged garments track Mixamo bones cleanly
    try:
        bpy.ops.object.vertex_group_normalize_all(group_select_mode='ALL', lock_active=False)
    except Exception:
        pass
    arm = garment_obj.modifiers.new("Armature", "ARMATURE")
    arm.object = rig_obj
    garment_obj.parent = rig_obj
    garment_obj.matrix_parent_inverse = rig_obj.matrix_world.inverted()


def get_arm_endpoints(rig_obj, side: str = "L", fraction_end: float = 0.90):
    """Extract shoulder->wrist segment in world coordinates from Mixamo/default rig."""
    mw = rig_obj.matrix_world
    candidates = {
        "L": (("mixamorig:LeftArm", "LeftArm", "upperarm01.L"), ("mixamorig:LeftForeArm", "LeftForeArm", "lowerarm01.L"), ("mixamorig:LeftHand", "LeftHand", "wrist.L")),
        "R": (("mixamorig:RightArm", "RightArm", "upperarm01.R"), ("mixamorig:RightForeArm", "RightForeArm", "lowerarm01.R"), ("mixamorig:RightHand", "RightHand", "wrist.R")),
    }[side]

    def find_bone(names):
        for n in names:
            if n in rig_obj.data.bones:
                return rig_obj.data.bones[n]
            for b in rig_obj.data.bones:
                if n.lower() in b.name.lower():
                    return b
        return None

    b_arm = find_bone(candidates[0])
    b_fore = find_bone(candidates[1])
    b_hand = find_bone(candidates[2])
    if b_arm and b_hand:
        p0 = mw @ b_arm.head_local
        p1 = mw @ (b_fore.head_local if b_fore else b_arm.tail_local)
        p2 = mw @ b_hand.head_local
        return p0, p1, p1.lerp(p2, fraction_end)
    return None


def measure_body_stats(pts: list[Vector]):
    zs = [p.z for p in pts]
    z_min, z_max = min(zs), max(zs)
    return z_min, z_max, z_max - z_min


def create_kurta(pts, rig_obj, base_rgb=(0.93, 0.87, 0.74), accent_rgb=(0.68, 0.34, 0.12), knee_frac=0.30, sleeve_frac=0.92, name="Indian_Kurta"):
    z_min, z_max, h = measure_body_stats(pts)
    z_bot = z_min + h * knee_frac
    z_shoulder = z_min + h * 0.840
    z_neck = z_min + h * 0.858
    n_rings = 28
    n_seg = 40
    torso_filter = lambda p: abs(p.x) < h * 0.140
    rings = []
    for ri in range(n_rings):
        t = ri / (n_rings - 1)  # 0 = hem, 1 = neck base
        z = z_bot + t * (z_neck - z_bot)
        # Smooth generous skirt clearance below waist so pajama/dhoti stay INSIDE the kurta!
        if t < 0.45:
            env_z = z_min + h * 0.50
            clearance = 0.042 + 0.018 * (1.0 - t / 0.45)
        elif t > 0.90:
            # Smoothly curve shoulder cap inward to meet the neck cleanly (no flat shelf!)
            env_z = z_shoulder - 0.015
            neck_blend = (t - 0.90) / 0.10
            clearance = 0.016 * (1.0 - neck_blend) + 0.008 * neck_blend
        else:
            env_z = z
            clearance = 0.022
        env = slice_radial_envelope(pts, env_z, 0.030, n_seg, x_filter=torso_filter, fallback_rx=h * 0.095, fallback_ry=h * 0.070)
        ring = []
        for si in range(n_seg):
            ang = -math.pi + si * (2.0 * math.pi / n_seg)
            pleat = 0.006 * math.sin(ang * 10.0) * (1.0 - t) ** 1.6 if t < 0.5 else 0.0
            flare = 1.0 + (0.26 * (1.0 - t / 0.45) if t < 0.45 else 0.0)
            r = env[si] * flare + clearance + pleat
            if t > 0.88:
                # Taper smoothly toward neck ring at the very top
                nb = (t - 0.88) / 0.12
                rx = h * 0.044 + 0.008
                ry = h * 0.042 + 0.008
                r_neck = math.hypot(rx * math.cos(ang), ry * math.sin(ang))
                r = r * (1.0 - nb ** 1.15) + r_neck * (nb ** 1.15)
            ring.append(Vector((math.cos(ang) * r, math.sin(ang) * r, z)))
        rings.append(ring)
    mat_main = make_fabric_mat(f"{name}_Cotton", base_rgb, accent_rgb, roughness=0.82, sheen=0.45, border_band=True)
    parts = [build_lofted_tube(f"{name}_Body", rings, mat_main, closed_u=True, thickness=0.004)]

    # Snug Mandarin collar (bandhgala) around the neck base
    c_rings = []
    col_rx, col_ry = h * 0.046, h * 0.044
    for ri in range(4):
        z = z_neck - 0.008 + ri * 0.014
        c_rings.append([Vector((math.cos(a) * col_rx, math.sin(a) * col_ry - 0.005, z))
                        for a in (-math.pi + si * 2 * math.pi / 28 for si in range(28))])
    mat_acc = make_fabric_mat(f"{name}_Trim", accent_rgb, roughness=0.52, sheen=0.30, metallic=0.22)
    parts.append(build_lofted_tube(f"{name}_Collar", c_rings, mat_acc, closed_u=True, thickness=0.0038))

    # Front placket flush against chest
    chest_env = slice_radial_envelope(pts, z_min + h * 0.77, 0.030, 32, x_filter=torso_filter, fallback_rx=h * 0.09, fallback_ry=h * 0.07)
    chest_y = -max(chest_env[6:10]) - 0.024
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, chest_y, z_neck - h * 0.088))
    placket = bpy.context.active_object
    placket.scale = (0.020, 0.009, h * 0.145)
    placket.data.materials.append(mat_acc)
    bpy.ops.object.transform_apply(scale=True)
    parts.append(placket)
    mat_brass = make_fabric_mat(f"{name}_Brass", (0.80, 0.63, 0.22), roughness=0.28, sheen=0.0, metallic=0.92)
    for bi in range(4):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=8, radius=0.005, location=(0.0, chest_y - 0.006, z_neck - h * (0.035 + bi * 0.032)))
        b = bpy.context.active_object
        b.data.materials.append(mat_brass)
        parts.append(b)

    # Continuous single-piece sleeves (deep shoulder -> elbow -> wrist, ZERO elbow gap!)
    for side in ("L", "R"):
        ep = get_arm_endpoints(rig_obj, side, fraction_end=sleeve_frac)
        if ep:
            p0, p1, p2 = ep
            s_in = p0 + (p0 - p1).normalized() * 0.045
            sleeve_pts = [s_in, p0.lerp(p1, 0.35), p0.lerp(p1, 0.7), p1, p1.lerp(p2, 0.35), p1.lerp(p2, 0.7), p2]
            radii = [h * 0.050, h * 0.045, h * 0.040, h * 0.037, h * 0.034, h * 0.031, h * 0.028]
            s_rings = []
            for idx_p, cp in enumerate(sleeve_pts):
                prev_p = sleeve_pts[max(0, idx_p - 1)]
                next_p = sleeve_pts[min(len(sleeve_pts) - 1, idx_p + 1)]
                z_dir = (next_p - prev_p).normalized()
                ref = Vector((0, 1, 0)) if abs(z_dir.y) < 0.9 else Vector((0, 0, 1))
                x_dir = z_dir.cross(ref).normalized()
                y_dir = z_dir.cross(x_dir).normalized()
                rb = radii[idx_p]
                s_rings.append([cp + (x_dir * math.cos(a) + y_dir * math.sin(a)) * (rb + 0.002 * math.sin(idx_p * 2.1 + a * 2.0))
                                for a in (-math.pi + si * 2 * math.pi / 24 for si in range(24))])
            parts.append(build_lofted_tube(f"{name}_Sleeve_{side}", s_rings, mat_main, closed_u=True, thickness=0.0035))
    return join_objects(parts, name)


def create_pajama(pts, base_rgb=(0.90, 0.87, 0.80), name="Indian_Pajama"):
    z_min, z_max, h = measure_body_stats(pts)
    z_hip = z_min + h * 0.54
    z_crotch = z_min + h * 0.455
    z_ankle = z_min + h * 0.06
    mat = make_fabric_mat(f"{name}_Cotton", base_rgb, roughness=0.84, sheen=0.40)
    parts = []
    # Waist/hip wrap
    w_rings = []
    for ri in range(8):
        t = ri / 7
        z = z_crotch + t * (z_hip - z_crotch)
        env = slice_radial_envelope(pts, z, 0.025, 32, x_filter=lambda p: abs(p.x) < h * 0.14, fallback_rx=h * 0.095, fallback_ry=h * 0.072)
        w_rings.append([Vector((math.cos(-math.pi + si * 2 * math.pi / 32) * (env[si] + 0.018),
                                math.sin(-math.pi + si * 2 * math.pi / 32) * (env[si] + 0.018), z)) for si in range(32)])
    parts.append(build_lofted_tube(f"{name}_Waist", w_rings, mat, closed_u=True, thickness=0.0035))
    # Two tapered trouser legs
    for side, sign in (("L", 1.0), ("R", -1.0)):
        l_rings = []
        leg_filter = (lambda p, s=sign: p.x * s > 0.004 and abs(p.x) < h * 0.14)
        for ri in range(18):
            t = ri / 17
            z = z_ankle + t * (z_crotch + 0.02 - z_ankle)
            leg_pts = [p for p in pts if abs(p.z - z) < 0.03 and leg_filter(p)]
            cx = sum(p.x for p in leg_pts) / len(leg_pts) if leg_pts else sign * h * 0.055
            cy = sum(p.y for p in leg_pts) / len(leg_pts) if leg_pts else 0.0
            env = slice_radial_envelope(pts, z, 0.03, 24, cx=cx, cy=cy, x_filter=leg_filter, fallback_rx=h * 0.042, fallback_ry=h * 0.042)
            clear = 0.014 + 0.010 * t
            l_rings.append([Vector((cx + math.cos(-math.pi + si * 2 * math.pi / 24) * (env[si] + clear),
                                    cy + math.sin(-math.pi + si * 2 * math.pi / 24) * (env[si] + clear), z)) for si in range(24)])
        parts.append(build_lofted_tube(f"{name}_Leg_{side}", l_rings, mat, closed_u=True, thickness=0.0035))
    return join_objects(parts, name)


def create_dhoti(pts, base_rgb=(0.95, 0.91, 0.80), border_rgb=(0.70, 0.20, 0.08), name="Indian_Dhoti"):
    z_min, z_max, h = measure_body_stats(pts)
    z_waist = z_min + h * 0.50
    z_hem = z_min + h * 0.085
    n_rings = 24
    n_seg = 42
    rings = []
    for ri in range(n_rings):
        t = ri / (n_rings - 1)  # 0 = ankle hem, 1 = tucked under kurta waist
        z = z_hem + t * (z_waist - z_hem)
        env = slice_radial_envelope(pts, max(z, z_min + h * 0.44), 0.032, n_seg, x_filter=lambda p: abs(p.x) < h * 0.16, fallback_rx=h * 0.098, fallback_ry=h * 0.072)
        ring = []
        for si in range(n_seg):
            ang = -math.pi + si * (2.0 * math.pi / n_seg)
            front_w = math.exp(-((ang + math.pi / 2.0) ** 2) / 0.18)
            pleat = (0.012 * front_w * math.cos((ang + math.pi / 2.0) * 18.0)) + 0.006 * math.sin(ang * 8.0) * (1.0 - t)
            # Tuck smoothly narrower above the kurta hem (no belly poke-through!)
            clear = 0.010 if t > 0.60 else 0.018 + 0.012 * math.sin(t * math.pi)
            r = env[si] * (1.0 + 0.10 * (1.0 - t)) + clear + pleat * (1.0 - 0.6 * t)
            ring.append(Vector((math.cos(ang) * r, math.sin(ang) * r, z)))
        rings.append(ring)
    mat_dhoti = make_fabric_mat(f"{name}_Cotton", base_rgb, border_rgb, roughness=0.80, sheen=0.42, border_band=True, border_top_band=False)
    skirt = build_lofted_tube(f"{name}_Wrap", rings, mat_dhoti, closed_u=True, thickness=0.004)

    # Lower central pleated kaccha drape emerging gracefully BELOW kurta hem
    s_rings = []
    z_pleat_top = z_min + h * 0.34
    for ri in range(12):
        t = ri / 11
        z = z_hem + 0.01 + t * (z_pleat_top - z_hem - 0.01)
        env = slice_radial_envelope(pts, z_min + h * 0.45, 0.03, 24, x_filter=lambda p: abs(p.x) < h * 0.14)
        front_r = max(env[5:8]) + 0.028 + 0.008 * math.sin(t * math.pi)
        w = 0.068 * (1.0 - 0.25 * t)
        s_rings.append([Vector((-w + (si / 8.0) * 2.0 * w, -front_r - 0.009 * math.cos((si / 8.0) * math.pi * 4.0), z)) for si in range(9)])
    sash = build_lofted_tube(f"{name}_FrontPleats", s_rings, mat_dhoti, closed_u=False, thickness=0.0038)
    return join_objects([skirt, sash], name)


def create_saree(pts, rig_obj, base_rgb=(0.66, 0.07, 0.16), zari_rgb=(0.86, 0.68, 0.22), name="Indian_Saree"):
    z_min, z_max, h = measure_body_stats(pts)
    mat_silk = make_fabric_mat(f"{name}_Silk", base_rgb, zari_rgb, roughness=0.42, sheen=0.80, metallic=0.12, border_band=True, border_top_band=False, weave_scale=280.0)
    mat_blouse = make_fabric_mat(f"{name}_Blouse", zari_rgb, base_rgb, roughness=0.48, sheen=0.65, metallic=0.18, border_band=True)
    parts = []

    # 1. Fitted Choli Blouse (waist-above to neck slope, continuous sleeves!)
    b_rings = []
    zb0, zb1 = z_min + h * 0.61, z_min + h * 0.848
    for ri in range(16):
        t = ri / 15
        z = zb0 + t * (zb1 - zb0)
        env = slice_radial_envelope(pts, min(z, z_min + h * 0.81), 0.025, 32, x_filter=lambda p: abs(p.x) < h * 0.135, fallback_rx=h * 0.088, fallback_ry=h * 0.070)
        ring = []
        for si in range(32):
            ang = -math.pi + si * 2 * math.pi / 32
            r = env[si] + 0.014
            if t > 0.82:
                nb = (t - 0.82) / 0.18
                r_neck = math.hypot((h * 0.045) * math.cos(ang), (h * 0.043) * math.sin(ang))
                r = r * (1.0 - nb ** 1.1) + r_neck * (nb ** 1.1)
            ring.append(Vector((math.cos(ang) * r, math.sin(ang) * r, z)))
        b_rings.append(ring)
    parts.append(build_lofted_tube(f"{name}_BlouseBody", b_rings, mat_blouse, closed_u=True, thickness=0.0035))
    for side in ("L", "R"):
        ep = get_arm_endpoints(rig_obj, side, fraction_end=0.35)
        if ep:
            p0, p1, _ = ep
            s_in = p0 + (p0 - p1).normalized() * 0.035
            s_end = p0.lerp(p1, 0.58)
            parts.append(build_cylinder_along_arm(f"{name}_BlouseSleeve_{side}", s_in, s_end, h * 0.043, h * 0.034, mat_blouse))

    # 2. Full-length Nivi pleated silk skirt (ankle to tucked under blouse hem)
    sk_rings = []
    zs0, zs1 = z_min + h * 0.045, z_min + h * 0.62
    n_seg = 44
    for ri in range(26):
        t = ri / 25
        z = zs0 + t * (zs1 - zs0)
        env = slice_radial_envelope(pts, max(z, z_min + h * 0.48), 0.030, n_seg, x_filter=lambda p: abs(p.x) < h * 0.155, fallback_rx=h * 0.095, fallback_ry=h * 0.078)
        ring = []
        for si in range(n_seg):
            ang = -math.pi + si * (2.0 * math.pi / n_seg)
            front_w = math.exp(-((ang + math.pi / 2.0) ** 2) / 0.20)
            pleat = 0.012 * front_w * math.cos((ang + math.pi / 2.0) * 18.0) + 0.005 * math.sin(ang * 9.0) * (1.0 - t)
            flare = 1.0 + 0.22 * (1.0 - t) ** 1.1
            r = env[si] * flare + 0.016 + pleat
            ring.append(Vector((math.cos(ang) * r, math.sin(ang) * r, z)))
        sk_rings.append(ring)
    parts.append(build_lofted_tube(f"{name}_Skirt", sk_rings, mat_silk, closed_u=True, thickness=0.004))

    # 3. Diagonal draped Pallu sash curving smoothly across front torso over LEFT shoulder down back
    p_rings = []
    n_steps = 28
    n_w = 12
    for ti in range(n_steps):
        u = ti / (n_steps - 1)
        if u <= 0.62:
            s = u / 0.62
            z = z_min + h * (0.58 + 0.255 * s)
            x_c = h * (-0.095 + 0.180 * s)
            env = slice_radial_envelope(pts, min(z, z_min + h * 0.78), 0.032, 32, x_filter=lambda p: abs(p.x) < h * 0.14)
            y_front = -max(env[5:12]) - 0.024 - 0.010 * math.sin(s * math.pi)
            row = []
            width = h * (0.20 - 0.09 * s)
            for wi in range(n_w):
                wf = (wi / (n_w - 1) - 0.5) * 2.0
                row.append(Vector((x_c + wf * width * 0.58, y_front + abs(wf) * 0.018, z + wf * width * 0.36)))
            p_rings.append(row)
        else:
            s = (u - 0.62) / 0.38
            z = z_min + h * (0.835 - 0.38 * s)
            x_c = h * (0.085 - 0.015 * s)
            y_back = h * (0.072 + 0.035 * math.sin(s * math.pi * 0.7))
            width = h * (0.09 + 0.06 * s)
            row = []
            for wi in range(n_w):
                wf = (wi / (n_w - 1) - 0.5) * 2.0
                ripple = 0.008 * math.sin(wf * math.pi * 2.5) * s
                row.append(Vector((x_c + wf * width * 0.55, y_back + ripple, z)))
            p_rings.append(row)
    parts.append(build_lofted_tube(f"{name}_Pallu", p_rings, mat_silk, closed_u=False, thickness=0.0038))
    return join_objects(parts, name)


def create_salwar_suit(pts, rig_obj, kameez_rgb=(0.08, 0.44, 0.42), salwar_rgb=(0.92, 0.78, 0.48), name="Indian_SalwarSuit"):
    z_min, z_max, h = measure_body_stats(pts)
    kameez = create_kurta(pts, rig_obj, base_rgb=kameez_rgb, accent_rgb=salwar_rgb, knee_frac=0.33, sleeve_frac=0.68, name=f"{name}_Kameez")
    salwar = create_pajama(pts, base_rgb=salwar_rgb, name=f"{name}_Salwar")
    return join_objects([kameez, salwar], name)


def create_dupatta(pts, base_rgb=(0.90, 0.68, 0.22), border_rgb=(0.66, 0.09, 0.18), name="Indian_Dupatta"):
    z_min, z_max, h = measure_body_stats(pts)
    mat = make_fabric_mat(f"{name}_Georgette", base_rgb, border_rgb, roughness=0.58, sheen=0.72, border_band=True, border_top_band=True)
    # Soft curved scarf slung over both shoulders with front drape loop
    rings = []
    n_u = 32
    n_w = 9
    for ui in range(n_u):
        u = ui / (n_u - 1)  # 0 = left trailing tail, 0.5 = front chest dip, 1 = right trailing tail
        ang = (u - 0.5) * 2.0  # -1..1
        if abs(ang) < 0.55:
            s = abs(ang) / 0.55
            x = ang * h * 0.175
            z = z_min + h * (0.635 + 0.185 * s ** 1.3)
            y = -h * (0.105 - 0.050 * s)
        else:
            s = (abs(ang) - 0.55) / 0.45
            sign = 1.0 if ang > 0 else -1.0
            x = sign * h * (0.105 + 0.015 * math.sin(s * math.pi))
            z = z_min + h * (0.82 - 0.44 * s)
            y = h * (0.045 + 0.045 * s)
        width = h * 0.095
        row = []
        for wi in range(n_w):
            wf = (wi / (n_w - 1) - 0.5) * 2.0
            wave = 0.006 * math.sin(u * math.pi * 6.0 + wf * 2.0)
            row.append(Vector((x + wf * width * 0.35, y + wf * width * 0.55 + wave, z + wf * 0.018)))
        rings.append(row)
    return build_lofted_tube(name, rings, mat, closed_u=False, thickness=0.003)


def apply_indian_skin_and_features(basemesh, is_female: bool):
    """Equip real CC0 MPFB2 skin, brown eyes, eyebrows, eyelashes, teeth, tongue & hair."""
    from bl_ext.user_default.mpfb.services.humanservice import HumanService

    skin_rel = "young_asian_female/young_asian_female.mhmat" if is_female else "middleage_asian_male/middleage_asian_male.mhmat"
    skin_path = USER_MPFB_DATA / "skins" / skin_rel
    if skin_path.exists():
        try:
            HumanService.set_character_skin(str(skin_path), basemesh, skin_type="ENHANCED_SSS")
        except Exception:
            HumanService.set_character_skin(str(skin_path), basemesh, skin_type="DEFAULT")
    # Gently warm skin material slightly toward natural Indian wheatish/bronze tone
    for mat in basemesh.data.materials:
        if mat and mat.use_nodes:
            bsdf = next((n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
            if bsdf and not bsdf.inputs["Base Color"].is_linked:
                bsdf.inputs["Base Color"].default_value = (0.48, 0.28, 0.17, 1.0) if is_female else (0.42, 0.24, 0.15, 1.0)

    def darken_hair(mat):
        if not mat or not mat.use_nodes:
            return
        nt = mat.node_tree
        b = next((n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"), None)
        if not b:
            return
        b.inputs["Roughness"].default_value = 0.42
        if b.inputs["Base Color"].is_linked:
            src = b.inputs["Base Color"].links[0].from_socket
            hsv = nt.nodes.new("ShaderNodeHueSaturation")
            hsv.inputs["Value"].default_value = 0.22
            hsv.inputs["Saturation"].default_value = 0.55
            nt.links.new(src, hsv.inputs["Color"])
            nt.links.new(hsv.outputs["Color"], b.inputs["Base Color"])
        else:
            b.inputs["Base Color"].default_value = (0.03, 0.022, 0.018, 1.0)

    def try_equip(rel_path: str, asset_type: str, mat_override: str | None = None):
        p = USER_MPFB_DATA / rel_path
        if p.exists():
            try:
                obj = HumanService.add_mhclo_asset(str(p), basemesh, asset_type=asset_type, subdiv_levels=0, material_type="MAKESKIN")
                if obj and mat_override == "dark_hair" and obj.data.materials:
                    for m in obj.data.materials:
                        darken_hair(m)
                return obj
            except Exception as e:
                print(f"[WARN] equip {rel_path}: {e}")
        return None

    equipped = []
    equipped.append(try_equip("eyes/high-poly/high-poly.mhclo", "Eyes"))
    equipped.append(try_equip("eyebrows/eyebrow004/eyebrow004.mhclo" if is_female else "eyebrows/eyebrow009/eyebrow009.mhclo", "Eyebrows", "dark_hair"))
    equipped.append(try_equip("eyelashes/eyelashes01/eyelashes01.mhclo", "Eyelashes", "dark_hair"))
    equipped.append(try_equip("teeth/teeth_base/teeth_base.mhclo", "Teeth"))
    equipped.append(try_equip("tongue/tongue01/tongue01.mhclo", "Tongue"))
    hair_rel = "hair/ponytail01/ponytail01.mhclo" if is_female else "hair/short02/short02.mhclo"
    equipped.append(try_equip(hair_rel, "Hair", "dark_hair"))
    equipped.append(try_equip("clothes/shoes04/shoes04.mhclo" if is_female else "clothes/shoes02/shoes02.mhclo", "Clothes"))
    return [o for o in equipped if o is not None]


def load_expression_shapekeys(basemesh) -> list[str]:
    """Load all 34 real MPFB2 facial expression units as shape keys on basemesh."""
    from bl_ext.user_default.mpfb.services.targetservice import TargetService

    expr_dir = SYS_MPFB_DATA / "targets" / "expression" / "units" / "asian"
    if not expr_dir.exists():
        return []
    loaded = []
    for tf in sorted(expr_dir.glob("*.target.gz")):
        name = tf.name.replace(".target.gz", "")
        try:
            TargetService.load_target(basemesh, str(tf), weight=0.0, name=name)
            loaded.append(name)
        except Exception as e:
            print(f"[WARN] expression {name}: {e}")
    return loaded


def create_mpfb_character(is_female: bool, age: float = 0.48, height: float = 0.58):
    from bl_ext.user_default.mpfb.services.humanservice import HumanService
    from bl_ext.user_default.mpfb.services.targetservice import TargetService
    from bl_ext.user_default.mpfb.entities.objectproperties import HumanObjectProperties

    basemesh = HumanService.create_human()
    HumanObjectProperties.set_value("gender", 0.0 if is_female else 1.0, entity_reference=basemesh)
    HumanObjectProperties.set_value("age", age, entity_reference=basemesh)
    HumanObjectProperties.set_value("weight", 0.48 if is_female else 0.54, entity_reference=basemesh)
    HumanObjectProperties.set_value("muscle", 0.36 if is_female else 0.50, entity_reference=basemesh)
    HumanObjectProperties.set_value("height", height, entity_reference=basemesh)
    HumanObjectProperties.set_value("proportions", 0.52, entity_reference=basemesh)
    TargetService.reapply_macro_details(basemesh)

    # 1. Equip CC0 skin, eyes, brows, lashes, hair, teeth, tongue, shoes FIRST (1x macro height!)
    accessories = apply_indian_skin_and_features(basemesh, is_female=is_female)

    # 2. Add Mixamo-compatible armature FIRST (still 1x macro height, zero double-apply!)
    rig_obj = HumanService.add_builtin_rig(basemesh, "mixamo")

    # 3. Load all 34 real MPFB2 facial expression shape keys BEFORE delete_helpers()!
    expr_keys = load_expression_shapekeys(basemesh)

    # 4. Strip HelperGeometry & JointCubes (with $md-* still present so heights stay 100% locked!)
    bpy.ops.object.select_all(action="DESELECT")
    basemesh.select_set(True)
    bpy.context.view_layer.objects.active = basemesh
    try:
        bpy.ops.mpfb.delete_helpers()
    except Exception:
        pass
    for mod in list(basemesh.modifiers):
        if mod.type == "MASK":
            basemesh.modifiers.remove(mod)

    # 5. NOW surgically bake ONLY the $md-* macro deltas into Basis + every expression key,
    #    then delete ALL $md-* keys -> ZERO leaked macros, ZERO double-apply, 100% locked accessories!
    if basemesh.data.shape_keys:
        import numpy as np
        kb = basemesh.data.shape_keys.key_blocks
        # Ensure all non-macro expression keys are 0 during macro delta capture
        for k in kb:
            if k.name != "Basis" and not k.name.startswith("$md"):
                k.value = 0.0
        n = len(basemesh.data.vertices)
        basis = np.empty(n * 3, dtype=np.float32)
        kb["Basis"].data.foreach_get("co", basis)
        deps = bpy.context.evaluated_depsgraph_get()
        ev = np.empty(n * 3, dtype=np.float32)
        basemesh.evaluated_get(deps).data.vertices.foreach_get("co", ev)
        md_delta = ev - basis
        kb["Basis"].data.foreach_set("co", basis + md_delta)
        for k in list(kb):
            if k.name == "Basis":
                continue
            if k.name.startswith("$md"):
                basemesh.shape_key_remove(k)
            else:
                arr = np.empty(n * 3, dtype=np.float32)
                k.data.foreach_get("co", arr)
                k.data.foreach_set("co", arr + md_delta)

    bpy.ops.object.shade_smooth()
    return basemesh, rig_obj, accessories, expr_keys


def setup_studio_render(out_path: str, cam_loc, look_at, res_x=640, res_y=860, samples=24):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = False
    scene.render.resolution_x = res_x
    scene.render.resolution_y = res_y
    scene.view_settings.view_transform = "AgX"

    # Studio backdrop & 3-point warm lighting
    for o in list(bpy.data.objects):
        if o.type in ("LIGHT", "CAMERA"):
            bpy.data.objects.remove(o, do_unlink=True)
    world = bpy.data.worlds.new("StudioWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.14, 0.13, 0.12, 1.0)
        bg.inputs["Strength"].default_value = 0.7

    def add_area(name, loc, energy, size, color):
        bpy.ops.object.light_add(type="AREA", location=loc)
        l = bpy.context.active_object
        l.name = name
        l.data.energy = energy
        l.data.size = size
        l.data.color = color
        d = Vector(look_at) - l.location
        l.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()

    add_area("Key", (2.1, -2.6, 2.3), 190, 1.6, (1.0, 0.94, 0.86))
    add_area("Fill", (-2.4, -2.0, 1.5), 75, 2.2, (0.82, 0.90, 1.0))
    add_area("Rim", (0.2, 2.4, 2.2), 140, 1.5, (1.0, 0.88, 0.72))

    # Ground disc
    bpy.ops.mesh.primitive_circle_add(vertices=48, radius=3.5, fill_type="NGON", location=(0, 0, 0))
    fl = bpy.context.active_object
    fl.data.materials.append(make_fabric_mat("Floor", (0.18, 0.17, 0.16), roughness=0.88, sheen=0.0))

    bpy.ops.object.camera_add(location=cam_loc)
    cam = bpy.context.active_object
    cam.data.lens = 50
    cam.rotation_euler = (Vector(look_at) - cam.location).to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam
    scene.render.filepath = out_path
    bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(fl, do_unlink=True)


def set_expression(basemesh, values: dict[str, float]):
    if not basemesh.data.shape_keys:
        return
    kb = basemesh.data.shape_keys.key_blocks
    for k in kb:
        # Never zero out Basis or any residual MPFB2 macro-detail ($md-*) shape key!
        if k.name == "Basis" or k.name.startswith("$md"):
            continue
        k.value = 0.0
    for name, val in values.items():
        if name in kb:
            kb[name].value = float(val)


def export_selected(objs: list, out_path: Path, apply_mods=False):
    out_path.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        if o:
            o.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=str(out_path),
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=apply_mods,
        export_morph=True,
        export_skins=True,
    )


def build_scene_variant(variant: str, wardrobe_dir: Path, char_dir: Path, still_dir: Path) -> dict:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.preferences.addon_enable(module="bl_ext.user_default.mpfb")

    is_female = variant.startswith("female")
    basemesh, rig_obj, accessories, expr_keys = create_mpfb_character(
        is_female=is_female,
        age=0.38 if is_female else 0.56,
        height=0.65 if is_female else 0.58,
    )
    pts = body_world_verts(basemesh)
    z_min, z_max, h = measure_body_stats(pts)
    garments = []
    exported_wardrobe = []

    if variant == "male_kurta_dhoti":
        kurta = create_kurta(pts, rig_obj, base_rgb=(0.93, 0.87, 0.74), accent_rgb=(0.68, 0.34, 0.12), name="Kurta_Male")
        dhoti = create_dhoti(pts, base_rgb=(0.95, 0.92, 0.82), border_rgb=(0.68, 0.18, 0.08), name="Dhoti_Male")
        bind_garment_to_rig(kurta, basemesh, rig_obj)
        bind_garment_to_rig(dhoti, basemesh, rig_obj)
        garments = [kurta, dhoti]
        for g, fname in ((kurta, "kurta_male.glb"), (dhoti, "dhoti_male.glb")):
            gp = wardrobe_dir / fname
            export_selected([g], gp)
            exported_wardrobe.append({"id": fname.replace(".glb", ""), "file": str(gp), "bytes": gp.stat().st_size, "sha256": sha256_file(gp), "license": "CC0-1.0 (project-original Blender build)"})
        char_glb = char_dir / "mpfb_indian_male_kurta_dhoti.glb"
        export_selected([rig_obj, basemesh] + accessories + garments, char_glb)
        setup_studio_render(str(still_dir / "indian_male_kurta_dhoti_front.png"), (0.0, -3.15, h * 0.54), (0.0, 0.0, h * 0.50))
        setup_studio_render(str(still_dir / "indian_male_kurta_dhoti_3q.png"), (2.0, -2.5, h * 0.58), (0.0, 0.0, h * 0.50))
        # Test smile + talking expression + arm bend pose for rig compatibility check
        set_expression(basemesh, {"mouth-corner-puller": 0.85, "mouth-upward-retraction": 0.65, "mouth-open": 0.45, "eyebrows-left-inner-up": 0.5, "eyebrows-right-inner-up": 0.5})
        if "mixamorig:LeftArm" in rig_obj.pose.bones:
            rig_obj.pose.bones["mixamorig:LeftArm"].rotation_mode = "XYZ"
            rig_obj.pose.bones["mixamorig:LeftArm"].rotation_euler = (0.30, 0.0, -0.42)
        if "mixamorig:LeftForeArm" in rig_obj.pose.bones:
            rig_obj.pose.bones["mixamorig:LeftForeArm"].rotation_mode = "XYZ"
            rig_obj.pose.bones["mixamorig:LeftForeArm"].rotation_euler = (0.0, 0.0, -0.75)
        setup_studio_render(str(still_dir / "indian_male_expr_pose_closeup.png"), (0.35, -1.25, h * 0.88), (0.0, 0.0, h * 0.84), res_x=560, res_y=560, samples=28)

    elif variant == "male_kurta_pajama":
        kurta = create_kurta(pts, rig_obj, base_rgb=(0.16, 0.28, 0.46), accent_rgb=(0.82, 0.68, 0.34), name="Kurta_Navy")
        pajama = create_pajama(pts, base_rgb=(0.91, 0.88, 0.80), name="Pajama_Male")
        bind_garment_to_rig(kurta, basemesh, rig_obj)
        bind_garment_to_rig(pajama, basemesh, rig_obj)
        garments = [kurta, pajama]
        gp = wardrobe_dir / "pajama_male.glb"
        export_selected([pajama], gp)
        exported_wardrobe.append({"id": "pajama_male", "file": str(gp), "bytes": gp.stat().st_size, "sha256": sha256_file(gp), "license": "CC0-1.0 (project-original Blender build)"})
        char_glb = char_dir / "mpfb_indian_male_kurta_pajama.glb"
        export_selected([rig_obj, basemesh] + accessories + garments, char_glb)
        setup_studio_render(str(still_dir / "indian_male_kurta_pajama_front.png"), (0.0, -3.15, h * 0.54), (0.0, 0.0, h * 0.50))

    elif variant == "female_saree":
        saree = create_saree(pts, rig_obj, base_rgb=(0.66, 0.07, 0.16), zari_rgb=(0.88, 0.69, 0.22), name="Saree_Female")
        bind_garment_to_rig(saree, basemesh, rig_obj)
        garments = [saree]
        gp = wardrobe_dir / "saree_female.glb"
        export_selected([saree], gp)
        exported_wardrobe.append({"id": "saree_female", "file": str(gp), "bytes": gp.stat().st_size, "sha256": sha256_file(gp), "license": "CC0-1.0 (project-original Blender build)"})
        char_glb = char_dir / "mpfb_indian_female_saree.glb"
        export_selected([rig_obj, basemesh] + accessories + garments, char_glb)
        setup_studio_render(str(still_dir / "indian_female_saree_front.png"), (0.0, -2.95, h * 0.53), (0.0, 0.0, h * 0.49))
        setup_studio_render(str(still_dir / "indian_female_saree_3q.png"), (-1.85, -2.35, h * 0.56), (0.0, 0.0, h * 0.49))
        set_expression(basemesh, {"mouth-corner-puller": 0.90, "mouth-upward-retraction": 0.60, "eye-left-slit": 0.25, "eye-right-slit": 0.25, "eyebrows-left-up": 0.35, "eyebrows-right-up": 0.35})
        setup_studio_render(str(still_dir / "indian_female_expr_closeup.png"), (-0.28, -1.15, h * 0.88), (0.0, 0.0, h * 0.85), res_x=560, res_y=560, samples=28)

    elif variant == "female_salwar_dupatta":
        salwar = create_salwar_suit(pts, rig_obj, kameez_rgb=(0.08, 0.42, 0.40), salwar_rgb=(0.90, 0.72, 0.38), name="SalwarSuit_Female")
        dupatta = create_dupatta(pts, base_rgb=(0.92, 0.68, 0.22), border_rgb=(0.66, 0.09, 0.18), name="Dupatta_Female")
        bind_garment_to_rig(salwar, basemesh, rig_obj)
        bind_garment_to_rig(dupatta, basemesh, rig_obj)
        garments = [salwar, dupatta]
        for g, fname in ((salwar, "salwar_suit_female.glb"), (dupatta, "dupatta_female.glb")):
            gp = wardrobe_dir / fname
            export_selected([g], gp)
            exported_wardrobe.append({"id": fname.replace(".glb", ""), "file": str(gp), "bytes": gp.stat().st_size, "sha256": sha256_file(gp), "license": "CC0-1.0 (project-original Blender build)"})
        char_glb = char_dir / "mpfb_indian_female_salwar_dupatta.glb"
        export_selected([rig_obj, basemesh] + accessories + garments, char_glb)
        setup_studio_render(str(still_dir / "indian_female_salwar_dupatta_front.png"), (0.0, -2.95, h * 0.53), (0.0, 0.0, h * 0.49))

    return {
        "variant": variant,
        "heightM": round(h, 3),
        "bones": len(rig_obj.data.bones) if rig_obj else 0,
        "rigType": "mixamo",
        "expressionShapeKeys": len(expr_keys),
        "accessoriesCount": len(accessories),
        "characterGlb": str(char_glb),
        "characterBytes": char_glb.stat().st_size,
        "characterSha256": sha256_file(char_glb),
        "wardrobeExports": exported_wardrobe,
    }


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--variant", required=True, choices=["male_kurta_dhoti", "male_kurta_pajama", "female_saree", "female_salwar_dupatta"])
    ap.add_argument("--wardrobe-dir", default="assets/wardrobe/indian")
    ap.add_argument("--char-dir", default="assets/characters")
    ap.add_argument("--still-dir", default="projects/studio-v13-stills")
    args = ap.parse_args(argv)

    wdir = Path(args.wardrobe_dir)
    cdir = Path(args.char_dir)
    sdir = Path(args.still_dir)
    wdir.mkdir(parents=True, exist_ok=True)
    cdir.mkdir(parents=True, exist_ok=True)
    sdir.mkdir(parents=True, exist_ok=True)

    meta = build_scene_variant(args.variant, wdir, cdir, sdir)
    print("__V13_WARDROBE_META__" + json.dumps(meta))


if __name__ == "__main__":
    main()
