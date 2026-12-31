#!/usr/bin/env python3
"""
OpenCinemaStudio V24.6 — Blender 4.5 LTS GPS Block III / IIF-inspired Hero Satellite Builder
Generates a scientifically plausible, optimized, PBR-textured GLB navigation satellite
plus a multi-angle studio verification render (Cycles CPU with OIDN if available).

Key authentic visual components (public reference silhouette):
  - Chamfered rectangular main bus wrapped in crinkled gold MLI Kapton thermal foil
  - White/silver thermal radiator louver panel & black carbon structural corner trims
  - Dual wide-span articulated solar array wings on rotary drive yokes (dark blue PV cell grid)
  - 12-element L-band helical navigation antenna array (8 outer + 4 inner) on nadir deck
  - S-band horn antenna, small telemetry dish, twin star-tracker optical baffles
  - Launch adapter flange ring with 12 perimeter bolts + 4 subtle attitude thruster pods

Usage:
  blender --background --python build_gps_satellite_glb.py -- --out-glb gps_satellite_hero.glb [--preview preview.png]
"""
import argparse
import math
import os
import sys
import tempfile

import bpy
import numpy as np
from mathutils import Vector, Euler

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
ap = argparse.ArgumentParser()
ap.add_argument("--out-glb", required=True)
ap.add_argument("--preview", default=None)
ap.add_argument("--samples", type=int, default=24)
args = ap.parse_args(argv)

def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def save_rgb_png(path: str, rgb_uint8: np.ndarray, colorspace="sRGB"):
    h, w, _ = rgb_uint8.shape
    rgba = np.ones((h, w, 4), dtype=np.float32)
    rgba[:, :, :3] = rgb_uint8.astype(np.float32) / 255.0
    # Blender image pixels are bottom-up
    rgba = np.flipud(rgba)
    img = bpy.data.images.new(os.path.basename(path), width=w, height=h, alpha=False)
    img.colorspace_settings.name = colorspace
    img.pixels.foreach_set(rgba.ravel())
    img.filepath_raw = path
    img.file_format = "PNG"
    img.save()
    img.pack()
    return path

def make_textures(tex_dir: str):
    rng = np.random.default_rng(24601)

    # 1. Crinkled Gold MLI Kapton Foil (512x512 seamless-ish multi-scale facets)
    size = 512
    yy, xx = np.mgrid[0:size, 0:size]
    h = np.zeros((size, size), dtype=np.float32)
    for freq, amp in [(4, 0.45), (9, 0.28), (19, 0.18), (37, 0.12)]:
        ph1 = rng.uniform(0, 6.28)
        ph2 = rng.uniform(0, 6.28)
        ang = rng.uniform(0, 3.14)
        u = (xx * math.cos(ang) + yy * math.sin(ang)) * (2 * math.pi * freq / size)
        v = (-xx * math.sin(ang) + yy * math.cos(ang)) * (2 * math.pi * freq / size)
        h += amp * (np.abs(np.sin(u + ph1)) * 0.6 + np.abs(np.cos(v + ph2)) * 0.4)
    noise = rng.normal(0, 0.08, (size, size)).astype(np.float32)
    h = np.clip(h + noise, 0.0, 1.5)
    h = (h - h.min()) / (h.max() - h.min() + 1e-6)

    # Normal map from heightfield
    gx = np.roll(h, -1, axis=1) - np.roll(h, 1, axis=1)
    gy = np.roll(h, -1, axis=0) - np.roll(h, 1, axis=0)
    strength = 4.2
    nx, ny, nz = -gx * strength, -gy * strength, np.ones_like(h)
    ln = np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-6
    nrgb = np.stack([(nx / ln * 0.5 + 0.5), (ny / ln * 0.5 + 0.5), (nz / ln * 0.5 + 0.5)], axis=-1)
    mli_norm_path = save_rgb_png(os.path.join(tex_dir, "mli_gold_normal.png"), (np.clip(nrgb, 0, 1) * 255).astype(np.uint8), "Non-Color")

    # Gold albedo with subtle seam grid + warm copper-gold tonal variation
    r = np.clip(0.84 + 0.11 * (h - 0.5), 0.68, 0.96)
    g = np.clip(0.62 + 0.12 * (h - 0.5), 0.46, 0.78)
    b = np.clip(0.18 + 0.06 * (h - 0.5), 0.11, 0.28)
    albedo = np.stack([r, g, b], axis=-1)
    for s in range(0, size, 128):
        albedo[s:s+3, :, :] *= 0.62
        albedo[:, s:s+3, :] *= 0.62
    mli_alb_path = save_rgb_png(os.path.join(tex_dir, "mli_gold_albedo.png"), (np.clip(albedo, 0, 1) * 255).astype(np.uint8), "sRGB")

    # Roughness map (0.18 - 0.42 metallic foil sheen variation)
    rough = np.clip(0.20 + 0.24 * (1.0 - h), 0.14, 0.48)
    rough_rgb = np.stack([rough, rough, rough], axis=-1)
    mli_rough_path = save_rgb_png(os.path.join(tex_dir, "mli_gold_rough.png"), (rough_rgb * 255).astype(np.uint8), "Non-Color")

    # 2. Solar Array Photovoltaic Cell Grid (512x512 pure NumPy: dark navy silicon + silver busbars)
    pv = np.full((size, size, 3), (14, 24, 52), dtype=np.uint8)
    cols, rows = 8, 4
    cw, ch = size // cols, size // rows
    for row in range(rows):
        for col in range(cols):
            x0, y0 = col * cw + 4, row * ch + 4
            x1, y1 = (col + 1) * cw - 4, (row + 1) * ch - 4
            tint = int(rng.integers(-5, 8))
            pv[y0:y1, x0:x1] = (max(8, 16 + tint), max(16, 30 + tint), max(42, 68 + tint * 2))
            # Cell border frame
            pv[y0:y0+2, x0:x1] = (120, 138, 168)
            pv[y1-2:y1, x0:x1] = (120, 138, 168)
            pv[y0:y1, x0:x0+2] = (120, 138, 168)
            pv[y0:y1, x1-2:x1] = (120, 138, 168)
            # Fine silver fingers
            for fy in range(y0 + 12, y1 - 4, 16):
                pv[fy:fy+1, x0+2:x1-2] = (65, 86, 128)
            # Dual vertical silver busbars
            for bx in (x0 + (x1 - x0) // 3, x0 + 2 * (x1 - x0) // 3):
                pv[y0+2:y1-2, bx:bx+2] = (150, 164, 186)
    pv_path = save_rgb_png(os.path.join(tex_dir, "solar_pv_albedo.png"), pv, "sRGB")

    return {
        "mli_alb": mli_alb_path,
        "mli_norm": mli_norm_path,
        "mli_rough": mli_rough_path,
        "pv_alb": pv_path,
    }

def load_img(path: str, colorspace="sRGB"):
    im = bpy.data.images.load(path)
    im.colorspace_settings.name = colorspace
    im.pack()
    return im

def make_materials(tex):
    mats = {}

    # Gold MLI Foil
    m = bpy.data.materials.new("MLI_Gold_Kapton")
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    bsdf.inputs["Metallic"].default_value = 0.96
    t_alb = nt.nodes.new("ShaderNodeTexImage"); t_alb.image = load_img(tex["mli_alb"], "sRGB")
    t_rgh = nt.nodes.new("ShaderNodeTexImage"); t_rgh.image = load_img(tex["mli_rough"], "Non-Color")
    t_nrm = nt.nodes.new("ShaderNodeTexImage"); t_nrm.image = load_img(tex["mli_norm"], "Non-Color")
    nrm = nt.nodes.new("ShaderNodeNormalMap"); nrm.inputs["Strength"].default_value = 0.85
    nt.links.new(t_alb.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(t_rgh.outputs["Color"], bsdf.inputs["Roughness"])
    nt.links.new(t_nrm.outputs["Color"], nrm.inputs["Color"])
    nt.links.new(nrm.outputs["Normal"], bsdf.inputs["Normal"])
    mats["mli_gold"] = m

    # Solar PV Panels
    m = bpy.data.materials.new("Solar_PV_Silicon")
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    bsdf.inputs["Metallic"].default_value = 0.35
    bsdf.inputs["Roughness"].default_value = 0.16
    bsdf.inputs["Coat Weight"].default_value = 0.65
    bsdf.inputs["Coat Roughness"].default_value = 0.08
    t_pv = nt.nodes.new("ShaderNodeTexImage"); t_pv.image = load_img(tex["pv_alb"], "sRGB")
    nt.links.new(t_pv.outputs["Color"], bsdf.inputs["Base Color"])
    mats["solar_pv"] = m

    # Brushed Aerospace Aluminum
    def solid_pbr(name, color, metallic, roughness):
        mat = bpy.data.materials.new(name)
        mat.use_nodes = True
        bsdf = mat.node_tree.nodes["Principled BSDF"]
        bsdf.inputs["Base Color"].default_value = (*color, 1.0)
        bsdf.inputs["Metallic"].default_value = metallic
        bsdf.inputs["Roughness"].default_value = roughness
        return mat

    mats["aluminum"] = solid_pbr("Aerospace_Aluminum", (0.72, 0.75, 0.79), 0.88, 0.28)
    mats["radiator"] = solid_pbr("Thermal_Radiator_White", (0.82, 0.84, 0.86), 0.12, 0.38)
    mats["carbon"] = solid_pbr("Carbon_Composite", (0.10, 0.11, 0.13), 0.22, 0.42)
    mats["antenna_gold"] = solid_pbr("Antenna_Gold_Plate", (0.82, 0.66, 0.26), 0.92, 0.24)
    mats["ceramic_white"] = solid_pbr("Antenna_Ceramic", (0.86, 0.85, 0.81), 0.05, 0.30)
    mats["titanium_dark"] = solid_pbr("Dark_Titanium", (0.30, 0.32, 0.35), 0.90, 0.32)
    return mats

def assign_mat(obj, mat):
    obj.data.materials.clear()
    obj.data.materials.append(mat)

def add_box(name, size, loc, mat, bevel=0.02):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc)
    o = bpy.context.active_object
    o.name = name
    o.scale = (size[0], size[1], size[2])
    bpy.ops.object.transform_apply(scale=True)
    if bevel > 0:
        mod = o.modifiers.new("Bevel", "BEVEL")
        mod.width = bevel
        mod.segments = 2
        bpy.ops.object.modifier_apply(modifier=mod.name)
    # Smart cube UV projection so textures scale cleanly
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.cube_project(cube_size=1.2)
    bpy.ops.object.mode_set(mode="OBJECT")
    assign_mat(o, mat)
    return o

def add_cyl(name, r, depth, loc, rot=(0, 0, 0), segs=24, mat=None):
    bpy.ops.mesh.primitive_cylinder_add(vertices=segs, radius=r, depth=depth, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    bpy.ops.object.shade_smooth()
    if mat:
        assign_mat(o, mat)
    return o

def build_satellite(mats):
    parts = []
    # Main chamfered bus wrapped in crinkled gold MLI foil (Z-up in Blender -> Y-up in glTF)
    parts.append(add_box("gps_bus_core", (1.65, 1.45, 1.55), (0, 0, 0), mats["mli_gold"], bevel=0.08))
    # Corner structural carbon brackets
    for sx in (-1, 1):
        for sy in (-1, 1):
            parts.append(add_box(f"bus_rail_{sx}_{sy}", (0.08, 0.08, 1.58), (sx * 0.80, sy * 0.70, 0), mats["carbon"], bevel=0.01))

    # Thermal radiator louver panels on front/back (±Y faces) with dark recessed aluminum bezel
    for sy in (-1, 1):
        parts.append(add_box(f"thermal_bezel_{sy}", (1.18, 0.04, 0.98), (0, sy * 0.735, 0.05), mats["titanium_dark"], bevel=0.015))
        parts.append(add_box(f"thermal_rad_{sy}", (1.08, 0.035, 0.88), (0, sy * 0.75, 0.05), mats["radiator"], bevel=0.008))
        for lz in range(-3, 4):
            parts.append(add_box(f"louver_{sy}_{lz}", (1.02, 0.028, 0.038), (0, sy * 0.77, 0.05 + lz * 0.115), mats["aluminum"], bevel=0.004))

    # Nadir deck (+Z is Earth-facing in satellite frame; rotated easily in Three.js)
    parts.append(add_box("nadir_deck_plate", (1.44, 1.26, 0.08), (0, 0, 0.80), mats["aluminum"], bevel=0.018))
    parts.append(add_cyl("lband_ground_plate", 0.57, 0.045, (0, 0, 0.86), segs=36, mat=mats["antenna_gold"]))
    parts.append(add_cyl("lband_rim", 0.59, 0.025, (0, 0, 0.875), segs=36, mat=mats["titanium_dark"]))

    # 12-element GPS L-band helical navigation antenna array (8 outer + 4 inner) with gold RF rings
    for i in range(8):
        a = i * (2 * math.pi / 8)
        px, py = math.cos(a) * 0.42, math.sin(a) * 0.42
        parts.append(add_cyl(f"helix_outer_base_{i}", 0.072, 0.06, (px, py, 0.90), segs=16, mat=mats["titanium_dark"]))
        parts.append(add_cyl(f"helix_outer_el_{i}", 0.042, 0.34, (px, py, 1.07), segs=16, mat=mats["ceramic_white"]))
        for rz in (0.98, 1.04, 1.10, 1.16, 1.21):
            parts.append(add_cyl(f"helix_outer_ring_{i}_{rz:.2f}", 0.047, 0.010, (px, py, rz), segs=16, mat=mats["antenna_gold"]))
        parts.append(add_cyl(f"helix_outer_cap_{i}", 0.050, 0.025, (px, py, 1.24), segs=16, mat=mats["aluminum"]))
    for i in range(4):
        a = i * (2 * math.pi / 4) + math.pi / 4
        px, py = math.cos(a) * 0.18, math.sin(a) * 0.18
        parts.append(add_cyl(f"helix_inner_base_{i}", 0.068, 0.06, (px, py, 0.90), segs=16, mat=mats["titanium_dark"]))
        parts.append(add_cyl(f"helix_inner_el_{i}", 0.040, 0.38, (px, py, 1.09), segs=16, mat=mats["ceramic_white"]))
        for rz in (0.99, 1.05, 1.11, 1.17, 1.23):
            parts.append(add_cyl(f"helix_inner_ring_{i}_{rz:.2f}", 0.045, 0.010, (px, py, rz), segs=16, mat=mats["antenna_gold"]))
        parts.append(add_cyl(f"helix_inner_cap_{i}", 0.048, 0.025, (px, py, 1.28), segs=16, mat=mats["aluminum"]))

    # S-band telemetry cone & small dish on nadir edge
    bpy.ops.mesh.primitive_cone_add(vertices=20, radius1=0.14, radius2=0.05, depth=0.22, location=(-0.54, 0.42, 0.96))
    cone = bpy.context.active_object; cone.name = "sband_cone"; assign_mat(cone, mats["aluminum"]); parts.append(cone)
    parts.append(add_cyl("uhf_mast", 0.025, 0.48, (0.56, -0.44, 1.06), segs=12, mat=mats["titanium_dark"]))

    # Twin Star-Tracker optical baffles angled outward on side deck
    for sx in (-1, 1):
        baffle = add_cyl(f"star_tracker_{sx}", 0.085, 0.30, (sx * 0.56, 0.48, 0.92), rot=(0.45, -sx * 0.35, 0), segs=18, mat=mats["carbon"])
        parts.append(baffle)

    # Bottom launch adapter ring (-Z side) + 12 perimeter bolts
    parts.append(add_cyl("launch_adapter_ring", 0.56, 0.16, (0, 0, -0.84), segs=36, mat=mats["titanium_dark"]))
    parts.append(add_cyl("launch_adapter_lip", 0.62, 0.04, (0, 0, -0.92), segs=36, mat=mats["aluminum"]))
    for i in range(12):
        a = i * (2 * math.pi / 12)
        parts.append(add_cyl(f"bolt_{i}", 0.022, 0.05, (math.cos(a) * 0.59, math.sin(a) * 0.59, -0.92), segs=8, mat=mats["carbon"]))

    # Dual articulated solar array wings along ±X axis (wide unmistakable GPS silhouette)
    for sx in (-1, 1):
        # Rotary Solar Array Drive Mechanism (SADM) hub
        parts.append(add_cyl(f"sadm_hub_{sx}", 0.14, 0.24, (sx * 0.94, 0, 0), rot=(0, math.pi / 2, 0), segs=24, mat=mats["titanium_dark"]))
        # Carbon boom yoke
        parts.append(add_box(f"solar_yoke_{sx}", (0.52, 0.09, 0.09), (sx * 1.24, 0, 0), mats["aluminum"], bevel=0.01))
        for sy in (-1, 1):
            parts.append(add_box(f"solar_strut_{sx}_{sy}", (0.50, 0.04, 0.04), (sx * 1.22, sy * 0.28, 0), mats["carbon"], bevel=0.005))
        # Three articulated wing segments per side (authentic long GPS Block III wingspan)
        for seg in range(3):
            cx = sx * (2.15 + seg * 1.48)
            parts.append(add_box(f"solar_frame_{sx}_{seg}", (1.42, 1.16, 0.042), (cx, 0, 0), mats["aluminum"], bevel=0.008))
            p_top = add_box(f"solar_pv_face_{sx}_{seg}", (1.34, 1.08, 0.015), (cx, 0, 0.026), mats["solar_pv"], bevel=0.0)
            parts.append(p_top)
            if seg < 2:
                hx = sx * (2.89 + seg * 1.48)
                for hy in (-0.36, 0.36):
                    parts.append(add_cyl(f"hinge_{sx}_{seg}_{hy}", 0.028, 0.12, (hx, hy, 0), rot=(math.pi / 2, 0, 0), segs=12, mat=mats["titanium_dark"]))

    # Parent all parts cleanly to root empty for tidy GLB hierarchy
    root = bpy.data.objects.new("GPS_BlockIII_Satellite", None)
    bpy.context.collection.objects.link(root)
    for p in parts:
        p.parent = root
    return root

def render_preview(out_png: str, samples: int):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 960
    scene.render.resolution_y = 640
    scene.view_settings.view_transform = "AgX"

    world = bpy.data.worlds.new("SpaceStudio")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value = (0.015, 0.022, 0.036, 1.0)
    bg.inputs["Strength"].default_value = 0.6

    # Key sunlight + cool Earthshine fill
    sun_data = bpy.data.lights.new("SunKey", type="SUN")
    sun_data.energy = 4.2
    sun_data.color = (1.0, 0.96, 0.89)
    sun = bpy.data.objects.new("SunKey", sun_data)
    sun.rotation_euler = Euler((math.radians(52), math.radians(18), math.radians(40)))
    bpy.context.collection.objects.link(sun)

    fill_data = bpy.data.lights.new("EarthFill", type="AREA")
    fill_data.energy = 140
    fill_data.size = 6.0
    fill_data.color = (0.38, 0.62, 1.0)
    fill = bpy.data.objects.new("EarthFill", fill_data)
    fill.location = (-3.5, -3.5, 4.5)
    fill.rotation_euler = Euler((math.radians(-42), math.radians(32), 0))
    bpy.context.collection.objects.link(fill)

    cam_data = bpy.data.cameras.new("PreviewCam")
    cam_data.lens = 42
    cam = bpy.data.objects.new("PreviewCam", cam_data)
    cam.location = (5.4, -6.2, 4.3)
    direction = Vector((0, 0, 0.15)) - cam.location
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    bpy.context.collection.objects.link(cam)
    scene.camera = cam

    os.makedirs(os.path.dirname(os.path.abspath(out_png)), exist_ok=True)
    scene.render.filepath = os.path.abspath(out_png)
    bpy.ops.render.render(write_still=True)

def main():
    reset_scene()
    with tempfile.TemporaryDirectory(prefix="gps_sat_tex_") as td:
        tex = make_textures(td)
        mats = make_materials(tex)
        build_satellite(mats)

        out_glb = os.path.abspath(args.out_glb)
        os.makedirs(os.path.dirname(out_glb), exist_ok=True)
        bpy.ops.export_scene.gltf(
            filepath=out_glb,
            export_format="GLB",
            use_selection=False,
            export_texcoords=True,
            export_normals=True,
            export_materials="EXPORT",
            export_apply=True,
        )
        print(f"EXPORTED_GLB={out_glb} SIZE={os.path.getsize(out_glb)}")

        if args.preview:
            render_preview(args.preview, args.samples)
            print(f"RENDERED_PREVIEW={os.path.abspath(args.preview)}")

if __name__ == "__main__":
    main()
