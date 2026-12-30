"""
explainer-video · core/render/blender/scene-builder.py
Deterministic Blender 4.5 LTS scene assembler for V10 Test E lighting comparisons
and optional hybrid hero shots (GLB import, studio lighting, AgX color management).
"""
import argparse, json, os, sys
from pathlib import Path
import bpy

SCRIPT_DIR = Path(__file__).resolve().parent
import importlib.util
_rp_spec = importlib.util.spec_from_file_location("render_profiles", SCRIPT_DIR / "render-profiles.py")
_rp_mod = importlib.util.module_from_spec(_rp_spec)
_rp_spec.loader.exec_module(_rp_mod)
configure_render_profile = _rp_mod.configure_render_profile


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    return bpy.context.scene


def add_light(scene, name, ltype, loc, rot=(0, 0, 0), energy=100.0, color=(1, 1, 1), size=1.5):
    ld = bpy.data.lights.new(name=name, type=ltype)
    ld.energy = energy
    ld.color = color
    if ltype == "AREA":
        ld.size = size
    obj = bpy.data.objects.new(name=name, object_data=ld)
    obj.location = loc
    obj.rotation_euler = rot
    scene.collection.objects.link(obj)
    return obj


def build_from_spec(spec):
    scene = reset_scene()
    world = bpy.data.worlds.new("V10World")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg_col = spec.get("background", [0.06, 0.07, 0.11, 1.0])
        bg.inputs[0].default_value = tuple(bg_col)
        bg.inputs[1].default_value = float(spec.get("bgStrength", 0.6))

    # Optional studio backdrop floor
    if spec.get("floor", True):
        bpy.ops.mesh.primitive_plane_add(size=14, location=(0, 0, 0))
        fl = bpy.context.active_object
        mat = bpy.data.materials.new("FloorMat")
        mat.use_nodes = True
        bsdf = mat.node_tree.nodes.get("Principled BSDF")
        if bsdf:
            bsdf.inputs["Base Color"].default_value = tuple(spec.get("floorColor", [0.16, 0.12, 0.10, 1.0]))
            bsdf.inputs["Roughness"].default_value = float(spec.get("floorRoughness", 0.45))
        fl.data.materials.append(mat)

    # Import GLB/GLTF models
    for m in spec.get("models", []):
        path = m["path"]
        bpy.ops.import_scene.gltf(filepath=path)
        imported = [o for o in bpy.context.selected_objects]
        root_objs = [o for o in imported if o.parent is None]
        for r in root_objs:
            if "scale" in m:
                s = m["scale"]
                r.scale = (s, s, s) if isinstance(s, (int, float)) else tuple(s)
            if "location" in m:
                r.location = tuple(m["location"])
            if "rotation" in m:
                r.rotation_euler = tuple(m["rotation"])

    # Lighting rig
    for li in spec.get("lights", [
        {"name": "Key", "type": "AREA", "location": [2.4, -2.6, 2.8], "rotation": [1.05, 0.0, 0.72], "energy": 260, "color": [1.0, 0.91, 0.78], "size": 1.8},
        {"name": "Fill", "type": "AREA", "location": [-2.6, -2.0, 2.0], "rotation": [1.18, 0.0, -0.82], "energy": 95, "color": [0.70, 0.84, 1.0], "size": 2.4},
        {"name": "Rim", "type": "AREA", "location": [0.2, 2.6, 2.6], "rotation": [-0.95, 0.0, 0.0], "energy": 180, "color": [1.0, 0.78, 0.56], "size": 1.6},
    ]):
        add_light(scene, li["name"], li.get("type", "AREA"), tuple(li["location"]), tuple(li.get("rotation", (0, 0, 0))), li.get("energy", 120), tuple(li.get("color", (1, 1, 1))), li.get("size", 1.5))

    # Camera
    cam_spec = spec.get("camera", {"location": [0.0, -3.1, 1.48], "target": [0.0, 0.0, 1.08], "lens": 45})
    cd = bpy.data.cameras.new("Cam")
    cd.lens = float(cam_spec.get("lens", 45))
    cam = bpy.data.objects.new("Cam", cd)
    scene.collection.objects.link(cam)
    cam.location = tuple(cam_spec["location"])
    from mathutils import Vector
    direction = Vector(cam_spec["target"]) - cam.location
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam
    return scene


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--spec", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--profile", default="blender-cycles")
    ap.add_argument("--frames", default="1")
    ap.add_argument("--transparent", action="store_true")
    args = ap.parse_args(argv)

    spec = json.loads(Path(args.spec).read_text())
    scene = build_from_spec(spec)
    meta = configure_render_profile(
        scene,
        profile_name=args.profile,
        width=spec.get("width", 540),
        height=spec.get("height", 960),
        transparent=args.transparent,
    )
    os.makedirs(args.out, exist_ok=True)
    frames = [int(x) for x in args.frames.split(",") if x.strip()]
    for f in frames:
        scene.frame_set(f)
        scene.render.filepath = str(Path(args.out) / f"frame_{f:04d}.png")
        bpy.ops.render.render(write_still=True)
    print("__BL_RENDER_META__" + json.dumps(meta))


if __name__ == "__main__":
    main()
