#!/usr/bin/env python3
"""
explainer-video · core/render/blender/build-env-previews-v14.py
Renders static Blender Cycles AgX preview stills (NO video!) for representative
V14 environments (indian_village_courtyard, product_studio) using original
CC0 procedural architecture & warm cinematic lighting.
"""
import argparse, math, sys
from pathlib import Path
import bpy
from mathutils import Vector


def mat(name, color, roughness=0.8, metallic=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get("Principled BSDF")
    if b:
        b.inputs["Base Color"].default_value = (*color, 1.0)
        b.inputs["Roughness"].default_value = roughness
        b.inputs["Metallic"].default_value = metallic
    return m


def add_cam(loc, target, lens=35):
    bpy.ops.object.camera_add(location=loc)
    c = bpy.context.active_object
    c.data.lens = lens
    c.rotation_euler = (Vector(target) - c.location).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.camera = c


def add_sun(rot, energy=3.5, color=(1.0, 0.88, 0.72)):
    bpy.ops.object.light_add(type="SUN", location=(0, 0, 10))
    l = bpy.context.active_object
    l.rotation_euler = rot
    l.data.energy = energy
    l.data.color = color
    l.data.angle = math.radians(3.0)


def render_still(out_path, res_x=960, res_y=540, samples=24):
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"
    sc.cycles.samples = samples
    sc.cycles.use_denoising = False
    sc.render.resolution_x = res_x
    sc.render.resolution_y = res_y
    sc.view_settings.view_transform = "AgX"
    sc.render.filepath = out_path
    bpy.ops.render.render(write_still=True)


def build_village(out_path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    w = bpy.data.worlds.new("GoldenHour")
    bpy.context.scene.world = w
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs["Color"].default_value = (0.85, 0.62, 0.42, 1.0)
    w.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.65
    add_sun((math.radians(66), math.radians(15), math.radians(40)), 4.2)

    m_earth = mat("Earth", (0.42, 0.30, 0.19), 0.94)
    m_mud = mat("MudWall", (0.64, 0.49, 0.34), 0.92)
    m_tile = mat("Terracotta", (0.58, 0.24, 0.14), 0.85)
    m_wood = mat("Wood", (0.28, 0.17, 0.09), 0.82)
    m_clay = mat("ClayPot", (0.62, 0.29, 0.16), 0.72)

    bpy.ops.mesh.primitive_plane_add(size=24, location=(0, 0, 0))
    bpy.context.active_object.data.materials.append(m_earth)
    # Mud courtyard wall + house facade
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 4.2, 1.6))
    house = bpy.context.active_object; house.scale = (7.2, 3.2, 3.2); house.data.materials.append(m_mud)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 3.8, 3.45))
    roof = bpy.context.active_object; roof.scale = (7.8, 4.2, 0.35); roof.rotation_euler = (math.radians(12), 0, 0); roof.data.materials.append(m_tile)
    # Veranda wooden door & pillars
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 2.58, 1.05))
    door = bpy.context.active_object; door.scale = (1.15, 0.14, 2.1); door.data.materials.append(m_wood)
    for x in (-2.6, -1.2, 1.2, 2.6):
        bpy.ops.mesh.primitive_cylinder_add(radius=0.09, depth=2.6, location=(x, 1.65, 1.3))
        bpy.context.active_object.data.materials.append(m_wood)
    # Charpai cot frame
    bpy.ops.mesh.primitive_cube_add(size=1, location=(-1.5, -0.4, 0.45))
    bed = bpy.context.active_object; bed.scale = (1.9, 0.95, 0.08); bed.data.materials.append(m_wood)
    for dx in (-0.85, 0.85):
        for dy in (-0.4, 0.4):
            bpy.ops.mesh.primitive_cylinder_add(radius=0.04, depth=0.45, location=(-1.5 + dx, -0.4 + dy, 0.225))
            bpy.context.active_object.data.materials.append(m_wood)
    # Clay matka pots
    for x, y, r in ((2.1, 1.4, 0.28), (2.55, 1.15, 0.20)):
        bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=(x, y, r))
        bpy.context.active_object.data.materials.append(m_clay)
    add_cam((3.8, -4.8, 1.85), (0.0, 2.2, 1.3), lens=32)
    render_still(out_path)


def build_studio(out_path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    w = bpy.data.worlds.new("DarkStudio")
    bpy.context.scene.world = w
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs["Color"].default_value = (0.03, 0.035, 0.045, 1.0)
    w.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.5
    bpy.ops.mesh.primitive_plane_add(size=20, location=(0, 0, 0))
    bpy.context.active_object.data.materials.append(mat("Floor", (0.08, 0.09, 0.11), 0.35, 0.1))
    bpy.ops.mesh.primitive_cylinder_add(radius=1.1, depth=0.28, location=(0, 0, 0.14), vertices=64)
    bpy.context.active_object.data.materials.append(mat("Plinth", (0.14, 0.15, 0.18), 0.28, 0.3))
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.52, segments=48, ring_count=32, location=(0, 0, 0.80))
    bpy.context.active_object.data.materials.append(mat("HeroBrushed", (0.78, 0.80, 0.84), 0.22, 0.96))
    for loc, e, col in (((2.6, -2.5, 2.8), 220, (1.0, 0.95, 0.88)), ((-2.8, -1.2, 1.8), 110, (0.45, 0.70, 1.0)), ((0.2, 3.0, 2.4), 180, (1.0, 0.72, 0.38))):
        bpy.ops.object.light_add(type="AREA", location=loc)
        l = bpy.context.active_object
        l.data.energy = e; l.data.size = 1.6; l.data.color = col
        l.rotation_euler = (Vector((0, 0, 0.7)) - l.location).to_track_quat("-Z", "Y").to_euler()
    add_cam((2.4, -3.2, 1.45), (0, 0, 0.65), lens=50)
    render_still(out_path)


if __name__ == "__main__":
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--env", required=True, choices=["village", "studio"])
    ap.add_argument("--out", required=True)
    args = ap.parse_args(argv)
    Path(args.out).parent.mkdir(parents=True, exist_ok=True)
    if args.env == "village":
        build_village(args.out)
    else:
        build_studio(args.out)
    print(f"RENDERED={args.out}")
