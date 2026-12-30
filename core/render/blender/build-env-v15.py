#!/usr/bin/env python3
"""
explainer-video · core/render/blender/build-env-v15.py
Upgrades V14's simple blockouts into REAL, CC0 HDRI-lit, PBR-textured, real-prop
Cycles AgX static preview stills (ZERO video!):
  1. village  -> env_village_courtyard_v15.png
  2. interior -> env_modern_interior_v15.png
  3. studio   -> env_product_studio_v15.png
Uses ONLY locally cached CC0-1.0 Poly Haven HDRIs/textures/models & Sculta GLBs.
"""
from __future__ import annotations

import argparse
import math
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector

PH = Path("assets/cache/polyhaven")
SCULTA = Path("assets/cache/sculta")


def setup_hdri(hdr_rel: str, strength: float = 0.85, rot_z_deg: float = 0.0):
    w = bpy.data.worlds.new("World")
    bpy.context.scene.world = w
    w.use_nodes = True
    nt = w.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    bg.inputs["Strength"].default_value = strength
    hdr_path = PH / "hdris" / hdr_rel
    if hdr_path.exists():
        env = nt.nodes.new("ShaderNodeTexEnvironment")
        env.image = bpy.data.images.load(str(hdr_path.resolve()), check_existing=True)
        tc = nt.nodes.new("ShaderNodeTexCoord")
        mp = nt.nodes.new("ShaderNodeMapping")
        mp.inputs["Rotation"].default_value = (0.0, 0.0, math.radians(rot_z_deg))
        nt.links.new(tc.outputs["Generated"], mp.inputs["Vector"])
        nt.links.new(mp.outputs["Vector"], env.inputs["Vector"])
        nt.links.new(env.outputs["Color"], bg.inputs["Color"])
    else:
        bg.inputs["Color"].default_value = (0.65, 0.55, 0.45, 1.0)
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])


def make_pbr_tex(name: str, diff_path: Path | None, rough_path: Path | None = None, nor_path: Path | None = None, metal_path: Path | None = None, scale: float = 2.0, tint=None, base_rgb=(0.5, 0.4, 0.3), roughness=0.75, metallic=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (scale, scale, scale)
    nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])

    def load_img(p: Path, non_color: bool = False):
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.projection = "BOX"
        tex.projection_blend = 0.25
        tex.image = bpy.data.images.load(str(p.resolve()), check_existing=True)
        if non_color:
            tex.image.colorspace_settings.name = "Non-Color"
        nt.links.new(mp.outputs["Vector"], tex.inputs["Vector"])
        return tex

    if diff_path and diff_path.exists():
        td = load_img(diff_path, False)
        if tint:
            mix = nt.nodes.new("ShaderNodeMix")
            mix.data_type = "RGBA"
            mix.blend_type = "MULTIPLY"
            mix.inputs["Factor"].default_value = 0.65
            mix.inputs["B"].default_value = (*tint, 1.0)
            nt.links.new(td.outputs["Color"], mix.inputs["A"])
            nt.links.new(mix.outputs["Result"], bsdf.inputs["Base Color"])
        else:
            nt.links.new(td.outputs["Color"], bsdf.inputs["Base Color"])
    else:
        bsdf.inputs["Base Color"].default_value = (*base_rgb, 1.0)

    if rough_path and rough_path.exists():
        nt.links.new(load_img(rough_path, True).outputs["Color"], bsdf.inputs["Roughness"])
    if metal_path and metal_path.exists():
        nt.links.new(load_img(metal_path, True).outputs["Color"], bsdf.inputs["Metallic"])
    if nor_path and nor_path.exists():
        tn = load_img(nor_path, True)
        nm = nt.nodes.new("ShaderNodeNormalMap")
        nm.inputs["Strength"].default_value = 0.85
        nt.links.new(tn.outputs["Color"], nm.inputs["Color"])
        nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])

    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return m


def import_gltf(path: Path, loc=(0, 0, 0), rot=(0, 0, 0), target_max_dim: float | None = None):
    if not path.exists():
        return None
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(path.resolve()))
    added = [o for o in bpy.data.objects if o not in before]
    if not added:
        return None
    bpy.ops.object.select_all(action="DESELECT")
    roots = [o for o in added if o.parent is None]
    parent = bpy.data.objects.new(path.stem, None)
    bpy.context.collection.objects.link(parent)
    for r in roots:
        r.parent = parent
    bpy.context.view_layer.update()
    if target_max_dim:
        pts = [o.matrix_world @ Vector(c) for o in added if o.type == "MESH" for c in o.bound_box]
        if pts:
            dx = max(p.x for p in pts) - min(p.x for p in pts)
            dy = max(p.y for p in pts) - min(p.y for p in pts)
            dz = max(p.z for p in pts) - min(p.z for p in pts)
            mx = max(dx, dy, dz, 0.001)
            s = target_max_dim / mx
            parent.scale = (s, s, s)
            bpy.context.view_layer.update()
            pts2 = [o.matrix_world @ Vector(c) for o in added if o.type == "MESH" for c in o.bound_box]
            z0 = min(p.z for p in pts2)
            parent.location = (loc[0], loc[1], loc[2] - z0)
    else:
        parent.location = loc
    parent.rotation_euler = rot
    return parent


def make_lathe_pot(name: str, loc, mat, height=0.42, belly_r=0.22):
    bm = bmesh.new()
    profile = [(0.0, 0.0), (0.09, 0.0), (0.16, 0.08), (belly_r, 0.21), (belly_r * 0.90, 0.30), (0.10, 0.37), (0.125, height), (0.11, height), (0.085, 0.36)]
    n_seg = 32
    rings = []
    for r, z in profile:
        if r == 0.0:
            rings.append([bm.verts.new((0, 0, z))] * n_seg)
        else:
            rings.append([bm.verts.new((math.cos(i * 2 * math.pi / n_seg) * r, math.sin(i * 2 * math.pi / n_seg) * r, z)) for i in range(n_seg)])
    for ri in range(len(rings) - 1):
        for si in range(n_seg):
            sn = (si + 1) % n_seg
            vs = [rings[ri][si], rings[ri][sn], rings[ri + 1][sn], rings[ri + 1][si]]
            uniq = list(dict.fromkeys(vs))
            if len(uniq) >= 3:
                try:
                    bm.faces.new(uniq).smooth = True
                except ValueError:
                    pass
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.data.materials.append(mat)
    bpy.context.collection.objects.link(obj)
    return obj


def add_cam(loc, target, lens=35, fstop=4.0):
    bpy.ops.object.camera_add(location=loc)
    c = bpy.context.active_object
    c.data.lens = lens
    c.data.dof.use_dof = True
    c.data.dof.focus_distance = (Vector(target) - Vector(loc)).length
    c.data.dof.aperture_fstop = fstop
    c.rotation_euler = (Vector(target) - c.location).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.camera = c


def render_still(out_path: str, res_x=960, res_y=540, samples=32):
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"
    sc.cycles.samples = samples
    sc.cycles.use_denoising = False
    sc.cycles.max_bounces = 6
    sc.render.resolution_x = res_x
    sc.render.resolution_y = res_y
    sc.view_settings.view_transform = "AgX"
    sc.render.filepath = out_path
    bpy.ops.render.render(write_still=True)


def build_village(out_path: str):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    setup_hdri("bloem_field_sunrise/1k/bloem_field_sunrise_1k.hdr", strength=1.1, rot_z_deg=35)
    t_wall = PH / "textures/beige_wall_001/1k"
    t_wood = PH / "textures/dark_wood/1k"
    t_earth = PH / "textures/asphalt_02/1k"

    m_plaster = make_pbr_tex("Plaster", t_wall / "beige_wall_001_diff_1k.jpg", t_wall / "beige_wall_001_rough_1k.jpg", t_wall / "beige_wall_001_nor_gl_1k.jpg", scale=0.8, tint=(0.95, 0.78, 0.62))
    m_wood = make_pbr_tex("DarkWood", t_wood / "dark_wood_diff_1k.jpg", t_wood / "dark_wood_rough_1k.jpg", t_wood / "dark_wood_nor_gl_1k.jpg", scale=1.4)
    m_ground = make_pbr_tex("Earth", t_earth / "asphalt_02_Diffuse_1k.jpg", t_earth / "asphalt_02_Rough_1k.jpg", t_earth / "asphalt_02_nor_gl_1k.png", scale=0.5, tint=(0.86, 0.62, 0.40), roughness=0.95)
    m_tile = make_pbr_tex("Terracotta", None, base_rgb=(0.56, 0.22, 0.12), roughness=0.80)
    m_clay = make_pbr_tex("ClayPot", None, base_rgb=(0.64, 0.28, 0.15), roughness=0.68)
    m_stone = make_pbr_tex("Stone", t_wall / "beige_wall_001_diff_1k.jpg", t_wall / "beige_wall_001_rough_1k.jpg", t_wall / "beige_wall_001_nor_gl_1k.jpg", scale=2.0, tint=(0.55, 0.50, 0.44))
    m_rope = make_pbr_tex("Rope", None, base_rgb=(0.66, 0.50, 0.30), roughness=0.92)
    m_leaf = make_pbr_tex("Leaf", None, base_rgb=(0.14, 0.28, 0.10), roughness=0.72)

    # Packed-earth courtyard + stepping stones
    bpy.ops.mesh.primitive_plane_add(size=28, location=(0, 0, 0))
    bpy.context.active_object.data.materials.append(m_ground)
    for i, (sx, sy) in enumerate(((0.0, 0.6), (0.12, -0.2), (-0.15, -1.0), (0.1, -1.8))):
        bpy.ops.mesh.primitive_cube_add(size=1, location=(sx, sy, 0.02))
        st = bpy.context.active_object; st.scale = (0.75, 0.52, 0.04); st.rotation_euler = (0, 0, math.radians((i - 1.5) * 7))
        bpy.ops.object.modifier_add(type="BEVEL"); st.modifiers["Bevel"].width = 0.03
        st.data.materials.append(m_stone)

    # Main textured plaster house wall + recessed wainscot base
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 4.2, 1.7))
    hwall = bpy.context.active_object; hwall.scale = (8.2, 3.0, 3.4); hwall.data.materials.append(m_plaster)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 2.66, 0.32))
    plinth = bpy.context.active_object; plinth.scale = (8.26, 0.18, 0.64); plinth.data.materials.append(m_stone)
    # Courtyard porch floor slab
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 2.0, 0.08))
    pf = bpy.context.active_object; pf.scale = (8.2, 1.6, 0.16); pf.data.materials.append(m_stone)

    # Carved dark-wood paneled door frame + double panels + lintel
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 2.62, 1.18))
    df = bpy.context.active_object; df.scale = (1.42, 0.18, 2.15); df.data.materials.append(m_wood)
    for dx in (-0.30, 0.30):
        bpy.ops.mesh.primitive_cube_add(size=1, location=(dx, 2.52, 1.16))
        dp = bpy.context.active_object; dp.scale = (0.52, 0.08, 1.98); dp.data.materials.append(m_wood)
    # Timber veranda beam & chamfered pillars with plinth bases
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 1.38, 2.62))
    beam = bpy.context.active_object; beam.scale = (8.1, 0.22, 0.20); beam.data.materials.append(m_wood)
    for x in (-3.2, -1.35, 1.35, 3.2):
        bpy.ops.mesh.primitive_cube_add(size=1, location=(x, 1.38, 0.28))
        bp = bpy.context.active_object; bp.scale = (0.28, 0.28, 0.30); bp.data.materials.append(m_stone)
        bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.095, depth=2.15, location=(x, 1.38, 1.48))
        col = bpy.context.active_object; col.data.materials.append(m_wood)
        bpy.ops.mesh.primitive_cube_add(size=1, location=(x, 1.38, 2.48))
        cap = bpy.context.active_object; cap.scale = (0.36, 0.20, 0.14); cap.data.materials.append(m_wood)

    # Real barrel-tile terracotta roof rows (NOT a flat tilted box!)
    roof_pitch = math.radians(15)
    for col_i in range(-17, 18):
        tx = col_i * 0.24
        bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=0.115, depth=3.6, location=(tx, 2.65, 3.05), rotation=(math.radians(90) - roof_pitch, 0, 0))
        tile = bpy.context.active_object; tile.data.materials.append(m_tile); bpy.ops.object.shade_smooth()

    # Woven-rope Charpai cot with turned wooden rails & legs
    cx, cy = -1.75, -0.35
    for dx in (-0.92, 0.92):
        for dy in (-0.42, 0.42):
            bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=0.045, depth=0.46, location=(cx + dx, cy + dy, 0.23))
            bpy.context.active_object.data.materials.append(m_wood); bpy.ops.object.shade_smooth()
    for dy in (-0.42, 0.42):
        bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.036, depth=1.92, location=(cx, cy + dy, 0.44), rotation=(0, math.radians(90), 0))
        bpy.context.active_object.data.materials.append(m_wood)
    for dx in (-0.92, 0.92):
        bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.036, depth=0.92, location=(cx + dx, cy, 0.44), rotation=(math.radians(90), 0, 0))
        bpy.context.active_object.data.materials.append(m_wood)
    for ri in range(14):
        bpy.ops.mesh.primitive_cube_add(size=1, location=(cx - 0.80 + ri * 0.123, cy, 0.445))
        r = bpy.context.active_object; r.scale = (0.045, 0.82, 0.018); r.data.materials.append(m_rope)

    # Lathe-turned clay matka pots + REAL CC0 Poly Haven brass_pot_01 & ceramic_vase_01!
    make_lathe_pot("Matka_L", (1.95, 1.55, 0.16), m_clay, height=0.46, belly_r=0.23)
    make_lathe_pot("Matka_S", (2.42, 1.48, 0.16), m_clay, height=0.33, belly_r=0.17)
    import_gltf(PH / "models/brass_pot_01/brass_pot_01_1k.gltf", loc=(1.50, 1.32, 0.16), target_max_dim=0.30)
    import_gltf(PH / "models/ceramic_vase_01/ceramic_vase_01_1k.gltf", loc=(-2.75, 1.42, 0.16), target_max_dim=0.36)

    # Multi-limb neem tree framing right side
    bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=0.16, depth=3.6, location=(4.1, 0.6, 1.8), rotation=(0.06, -0.10, 0))
    bpy.context.active_object.data.materials.append(m_wood); bpy.ops.object.shade_smooth()
    for ox, oy, oz, r in ((3.6, 0.3, 3.6, 1.15), (4.5, 0.9, 3.9, 1.25), (3.2, 0.9, 4.1, 0.95), (4.1, 0.1, 4.3, 1.05)):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=r, location=(ox, oy, oz))
        lf = bpy.context.active_object; lf.scale = (1.1, 1.0, 0.68); lf.data.materials.append(m_leaf); bpy.ops.object.shade_smooth()

    # Warm golden-hour sun key
    bpy.ops.object.light_add(type="SUN", location=(0, 0, 10))
    sun = bpy.context.active_object; sun.rotation_euler = (math.radians(64), math.radians(12), math.radians(48))
    sun.data.energy = 3.6; sun.data.color = (1.0, 0.85, 0.66); sun.data.angle = math.radians(2.2)
    add_cam((2.9, -4.6, 1.55), (0.0, 1.8, 1.35), lens=32, fstop=5.6)
    render_still(out_path, samples=32)


def build_interior(out_path: str):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    setup_hdri("qwantani_sunrise_puresky/2k/qwantani_sunrise_puresky_2k.hdr", strength=0.65, rot_z_deg=20)
    t_wall = PH / "textures/beige_wall_001/1k"
    t_wood = PH / "textures/dark_wood/1k"
    m_wall = make_pbr_tex("Wall", t_wall / "beige_wall_001_diff_1k.jpg", t_wall / "beige_wall_001_rough_1k.jpg", t_wall / "beige_wall_001_nor_gl_1k.jpg", scale=0.9)
    m_floor = make_pbr_tex("WoodFloor", t_wood / "dark_wood_diff_1k.jpg", t_wood / "dark_wood_rough_1k.jpg", t_wood / "dark_wood_nor_gl_1k.jpg", scale=1.2)
    m_rug = make_pbr_tex("Rug", None, base_rgb=(0.56, 0.16, 0.14), roughness=0.92)
    m_gold = make_pbr_tex("Frame", None, base_rgb=(0.76, 0.58, 0.24), roughness=0.35, metallic=0.85)

    bpy.ops.mesh.primitive_plane_add(size=12, location=(0, 0, 0))
    bpy.context.active_object.data.materials.append(m_floor)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 2.8, 1.6))
    bw = bpy.context.active_object; bw.scale = (9.0, 0.2, 3.2); bw.data.materials.append(m_wall)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(-3.6, 0, 1.6))
    lw = bpy.context.active_object; lw.scale = (0.2, 7.0, 3.2); lw.data.materials.append(m_wall)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0.0, 0.6, 0.01))
    rug = bpy.context.active_object; rug.scale = (3.4, 2.4, 0.02); rug.data.materials.append(m_rug)
    # Framed wall art
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0.0, 2.66, 1.68))
    art = bpy.context.active_object; art.scale = (1.35, 0.05, 0.92); art.data.materials.append(m_gold)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0.0, 2.63, 1.68))
    art_in = bpy.context.active_object; art_in.scale = (1.20, 0.04, 0.78); art_in.data.materials.append(make_pbr_tex("Art", None, base_rgb=(0.14, 0.24, 0.34), roughness=0.72))

    # Real CC0 Poly Haven interior furniture & props!
    import_gltf(PH / "models/coffee_table_round_01/coffee_table_round_01_1k.gltf", loc=(0.0, 0.55, 0.0), target_max_dim=1.15)
    import_gltf(PH / "models/dining_chair_02/dining_chair_02_1k.gltf", loc=(-1.15, 1.05, 0.0), rot=(0, 0, math.radians(-35)), target_max_dim=0.92)
    import_gltf(PH / "models/dining_chair_02/dining_chair_02_1k.gltf", loc=(1.15, 1.05, 0.0), rot=(0, 0, math.radians(35)), target_max_dim=0.92)
    import_gltf(PH / "models/ceramic_vase_01/ceramic_vase_01_1k.gltf", loc=(-0.18, 0.58, 0.46), target_max_dim=0.34)
    import_gltf(PH / "models/brass_pot_01/brass_pot_01_1k.gltf", loc=(0.24, 0.48, 0.46), target_max_dim=0.22)
    import_gltf(PH / "models/alarm_clock_01/alarm_clock_01_1k.gltf", loc=(0.05, 0.72, 0.46), target_max_dim=0.14)

    bpy.ops.object.light_add(type="AREA", location=(3.2, -1.8, 2.2))
    key = bpy.context.active_object; key.data.energy = 260; key.data.size = 2.0; key.data.color = (1.0, 0.90, 0.76)
    key.rotation_euler = (Vector((0, 0.7, 0.7)) - key.location).to_track_quat("-Z", "Y").to_euler()
    add_cam((1.65, -2.55, 1.38), (0.0, 0.9, 0.72), lens=35, fstop=4.0)
    render_still(out_path, samples=32)


def build_studio(out_path: str):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    setup_hdri("blocky_photo_studio/1k/blocky_photo_studio_1k.hdr", strength=0.9, rot_z_deg=25)
    t_met = PH / "textures/metal_plate_02/1k"
    m_plinth = make_pbr_tex("MetalPlinth", t_met / "metal_plate_02_Diffuse_1k.jpg", t_met / "metal_plate_02_Rough_1k.jpg", t_met / "metal_plate_02_nor_gl_1k.png", t_met / "metal_plate_02_Metal_1k.jpg", scale=1.2)
    m_cyc = make_pbr_tex("Cyclorama", None, base_rgb=(0.07, 0.08, 0.10), roughness=0.45, metallic=0.05)

    bpy.ops.mesh.primitive_plane_add(size=22, location=(0, 0, 0))
    bpy.context.active_object.data.materials.append(m_cyc)
    bpy.ops.mesh.primitive_cylinder_add(vertices=72, radius=1.05, depth=0.30, location=(0, 0, 0.15))
    pl = bpy.context.active_object; bpy.ops.object.shade_smooth()
    bpy.ops.object.modifier_add(type="BEVEL"); pl.modifiers["Bevel"].width = 0.015; pl.modifiers["Bevel"].segments = 4
    pl.data.materials.append(m_plinth)

    # REAL Sculta mechanical gear-assembly GLB hero (ZERO faceted primitive sphere!)
    gear_glbs = sorted(SCULTA.glob("gear-assembly-*.glb"))
    if gear_glbs:
        import_gltf(gear_glbs[0], loc=(0, 0, 0.30), rot=(math.radians(90), 0, math.radians(24)), target_max_dim=1.25)

    for loc, e, col in (((2.6, -2.6, 2.6), 190, (1.0, 0.94, 0.86)), ((-2.8, -1.2, 1.8), 110, (0.48, 0.72, 1.0)), ((0.2, 2.8, 2.2), 180, (1.0, 0.70, 0.36))):
        bpy.ops.object.light_add(type="AREA", location=loc)
        l = bpy.context.active_object; l.data.energy = e; l.data.size = 1.6; l.data.color = col
        l.rotation_euler = (Vector((0, 0, 0.85)) - l.location).to_track_quat("-Z", "Y").to_euler()
    add_cam((2.2, -2.95, 1.38), (0, 0, 0.82), lens=50, fstop=4.0)
    render_still(out_path, samples=32)


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--env", required=True, choices=["village", "interior", "studio"])
    ap.add_argument("--out", required=True)
    args = ap.parse_args(argv)
    Path(args.out).parent.mkdir(parents=True, exist_ok=True)
    {"village": build_village, "interior": build_interior, "studio": build_studio}[args.env](args.out)
    print(f"RENDERED_V15={args.out}")


if __name__ == "__main__":
    main()
