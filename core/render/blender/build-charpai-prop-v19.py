#!/usr/bin/env python3
"""
explainer-video · core/render/blender/build-charpai-prop-v19.py
Builds a detailed, original, reusable North Indian wooden & woven jute-rope charpai (खाट)
in Blender 5.0.1, exports assets/props/v19/charpai.glb, and renders beauty (RGBA),
alpha, depth, and soft contact-shadow passes matched approximately to 04_indian_village.png.
NOTE: Perspective matching is approximate camera placement, NOT photogrammetric 3D reconstruction.
"""
import math, os, sys
from pathlib import Path
# Make existing user-site numpy visible to system Blender 5.0.1 without installing anything
for _p in [Path.home() / ".local/lib/python3.14/site-packages", Path.home() / ".local/lib/python3.13/site-packages"]:
    if _p.exists() and str(_p) not in sys.path:
        sys.path.append(str(_p))
import bpy
from mathutils import Vector

OUT_DIR = Path(sys.argv[sys.argv.index("--") + 1]) if "--" in sys.argv else Path("projects/studio-v19-stills/prop-passes")
GLB_PATH = Path("assets/props/v19/charpai.glb")
OUT_DIR.mkdir(parents=True, exist_ok=True)
GLB_PATH.parent.mkdir(parents=True, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.samples = 48
scene.cycles.use_denoising = False  # safe CPU default without OIDN assumption
scene.render.resolution_x = 1216
scene.render.resolution_y = 832
scene.render.film_transparent = True
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGBA"

# 1. Procedural weathered teak/sheesham wood material
mat_wood = bpy.data.materials.new("CharpaiWood")
mat_wood.use_nodes = True
wn = mat_wood.node_tree.nodes
wl = mat_wood.node_tree.links
bsdf_w = wn["Principled BSDF"]
tex_coord_w = wn.new("ShaderNodeTexCoord")
mapping_w = wn.new("ShaderNodeMapping")
mapping_w.inputs["Scale"].default_value = (12.0, 2.0, 2.0)
noise_w = wn.new("ShaderNodeTexNoise")
noise_w.inputs["Scale"].default_value = 9.0
noise_w.inputs["Detail"].default_value = 8.0
noise_w.inputs["Roughness"].default_value = 0.65
ramp_w = wn.new("ShaderNodeValToRGB")
ramp_w.color_ramp.elements[0].position = 0.25
ramp_w.color_ramp.elements[0].color = (0.09, 0.045, 0.022, 1.0)
ramp_w.color_ramp.elements[1].position = 0.78
ramp_w.color_ramp.elements[1].color = (0.24, 0.125, 0.058, 1.0)
bump_w = wn.new("ShaderNodeBump")
bump_w.inputs["Strength"].default_value = 0.22
wl.new(tex_coord_w.outputs["Object"], mapping_w.inputs["Vector"])
wl.new(mapping_w.outputs["Vector"], noise_w.inputs["Vector"])
wl.new(noise_w.outputs["Fac"], ramp_w.inputs["Fac"])
wl.new(ramp_w.outputs["Color"], bsdf_w.inputs["Base Color"])
wl.new(noise_w.outputs["Fac"], bump_w.inputs["Height"])
wl.new(bump_w.outputs["Normal"], bsdf_w.inputs["Normal"])
bsdf_w.inputs["Roughness"].default_value = 0.72

# 2. Procedural golden-brown woven jute rope (baan) material
mat_rope = bpy.data.materials.new("CharpaiJuteRope")
mat_rope.use_nodes = True
rn = mat_rope.node_tree.nodes
rl = mat_rope.node_tree.links
bsdf_r = rn["Principled BSDF"]
tc_r = rn.new("ShaderNodeTexCoord")
noise_r = rn.new("ShaderNodeTexNoise")
noise_r.inputs["Scale"].default_value = 38.0
noise_r.inputs["Detail"].default_value = 10.0
ramp_r = rn.new("ShaderNodeValToRGB")
ramp_r.color_ramp.elements[0].color = (0.31, 0.21, 0.10, 1.0)
ramp_r.color_ramp.elements[1].color = (0.58, 0.43, 0.23, 1.0)
bump_r = rn.new("ShaderNodeBump")
bump_r.inputs["Strength"].default_value = 0.45
rl.new(tc_r.outputs["Object"], noise_r.inputs["Vector"])
wl_r = rl
wl_r.new(noise_r.outputs["Fac"], ramp_r.inputs["Fac"])
wl_r.new(ramp_r.outputs["Color"], bsdf_r.inputs["Base Color"])
wl_r.new(noise_r.outputs["Fac"], bump_r.inputs["Height"])
wl_r.new(bump_r.outputs["Normal"], bsdf_r.inputs["Normal"])
bsdf_r.inputs["Roughness"].default_value = 0.90

# Dimensions (meters — real Indian single charpai!)
L, W, H = 1.85, 0.92, 0.44
rail_r = 0.036
leg_r = 0.038

parts = []
def add_obj(obj, name, mat):
    obj.name = name
    if len(obj.data.materials) == 0:
        obj.data.materials.append(mat)
    else:
        obj.data.materials[0] = mat
    parts.append(obj)

# 4 turned legs (paya) with subtle decorative lathe bulges resting at z=0.0
for idx, (sx, sy) in enumerate([(-1, -1), (1, -1), (1, 1), (-1, 1)]):
    lx, ly = sx * (L / 2 - 0.05), sy * (W / 2 - 0.05)
    bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=leg_r, depth=H + 0.05, location=(lx, ly, (H + 0.05) / 2))
    leg = bpy.context.active_object
    # Decorative lower & upper turned collar rings
    add_obj(leg, f"Charpai_Leg_{idx}", mat_wood)
    for cz, cr in [(0.11, 0.048), (0.31, 0.047), (H + 0.04, 0.049)]:
        bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, radius=cr, location=(lx, ly, cz))
        sph = bpy.context.active_object
        sph.scale = (1.0, 1.0, 0.62)
        add_obj(sph, f"Charpai_Collar_{idx}_{int(cz*100)}", mat_wood)

# 2 long rails + 2 short end rails (pati / sarua)
for sy in (-1, 1):
    bpy.ops.mesh.primitive_cylinder_add(vertices=18, radius=rail_r, depth=L, location=(0, sy * (W / 2 - 0.05), H), rotation=(0, math.pi / 2, 0))
    add_obj(bpy.context.active_object, f"Charpai_LongRail_{'R' if sy>0 else 'L'}", mat_wood)
for sx in (-1, 1):
    bpy.ops.mesh.primitive_cylinder_add(vertices=18, radius=rail_r * 0.96, depth=W, location=(sx * (L / 2 - 0.05), 0, H - 0.015), rotation=(math.pi / 2, 0, 0))
    add_obj(bpy.context.active_object, f"Charpai_EndRail_{'F' if sx>0 else 'B'}", mat_wood)

# Woven jute-rope webbing (baan) — authentic over-under criss-cross mesh!
rope_r = 0.0085
n_long = 14
n_cross = 28
# Lengthwise straps (along X)
for i in range(n_long):
    y = -(W / 2 - 0.095) + i * ((W - 0.19) / (n_long - 1))
    bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=rope_r, depth=L - 0.10, location=(0, y, H + 0.012), rotation=(0, math.pi / 2, 0))
    add_obj(bpy.context.active_object, f"Charpai_RopeX_{i}", mat_rope)
# Crosswise straps (along Y, slightly elevated alternating for authentic woven rhythm)
for j in range(n_cross):
    x = -(L / 2 - 0.10) + j * ((L - 0.20) / (n_cross - 1))
    dz = 0.006 if j % 2 == 0 else -0.002
    bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=rope_r, depth=W - 0.08, location=(x, 0, H + 0.015 + dz), rotation=(math.pi / 2, 0, 0))
    add_obj(bpy.context.active_object, f"Charpai_RopeY_{j}", mat_rope)
# Traditional woven rope wrap bands where cords tie around side rails
for j in range(n_cross):
    x = -(L / 2 - 0.10) + j * ((L - 0.20) / (n_cross - 1))
    for sy in (-1, 1):
        bpy.ops.mesh.primitive_torus_add(major_radius=rail_r + 0.004, minor_radius=0.006, major_segments=12, minor_segments=6,
                                         location=(x, sy * (W / 2 - 0.05), H), rotation=(0, math.pi / 2, 0))
        add_obj(bpy.context.active_object, f"Charpai_Wrap_{j}_{'R' if sy>0 else 'L'}", mat_rope)

# Export reusable GLB + .blend BEFORE adding lights/camera/shadow catcher!
bpy.ops.object.select_all(action="DESELECT")
for p in parts:
    p.select_set(True)
try:
    bpy.ops.export_scene.gltf(filepath=str(GLB_PATH), use_selection=True, export_format="GLB")
    print(f"[GLB OK] {GLB_PATH} size={GLB_PATH.stat().st_size} bytes")
except Exception as _e:
    blend_p = GLB_PATH.with_suffix(".blend")
    bpy.ops.wm.save_as_mainfile(filepath=str(blend_p))
    print(f"[GLB SKIPPED ({_e})] saved {blend_p}")

# Camera approximately matched to 04_indian_village.png courtyard horizon & floor plane
cam_data = bpy.data.cameras.new("Cam")
cam_data.lens = 26.0
cam_obj = bpy.data.objects.new("Cam", cam_data)
scene.collection.objects.link(cam_obj)
cam_obj.location = Vector((-0.65, -3.55, 1.38))
target = Vector((0.42, 0.25, 0.34))
direction = target - cam_obj.location
cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
scene.camera = cam_obj

# Rotate charpai gently into courtyard diagonal perspective
pivot = bpy.data.objects.new("CharpaiRoot", None)
scene.collection.objects.link(pivot)
for p in parts:
    p.parent = pivot
pivot.rotation_euler = (0, 0, math.radians(-24))
pivot.location = (0.05, 0.0, 0.0)

# Warm golden morning sun from upper-left matching 04_indian_village.png!
sun_d = bpy.data.lights.new("Sun", type="SUN")
sun_d.energy = 4.2
sun_d.color = (1.0, 0.87, 0.68)
sun_d.angle = math.radians(6.5)
sun_o = bpy.data.objects.new("Sun", sun_d)
scene.collection.objects.link(sun_o)
sun_o.rotation_euler = (math.radians(52), math.radians(16), math.radians(-42))

# Warm bounce world lighting (terracotta walls bounce warm fill!)
world = bpy.data.worlds.new("CourtyardWorld")
world.use_nodes = True
bg = world.node_tree.nodes["Background"]
bg.inputs["Color"].default_value = (0.76, 0.56, 0.38, 1.0)
bg.inputs["Strength"].default_value = 0.85
scene.world = world

# Ground-plane shadow catcher at z=0.0
bpy.ops.mesh.primitive_plane_add(size=12.0, location=(0, 0, 0.0))
ground = bpy.context.active_object
ground.name = "ShadowCatcher"
ground.is_shadow_catcher = True

# Pass 1: Beauty RGBA (charpai + soft realistic shadow on transparent ground!)
scene.render.filepath = str(OUT_DIR / "charpai_beauty_shadow_rgba.png")
bpy.ops.render.render(write_still=True)

# Pass 2: Pure prop alpha (hide shadow catcher)
ground.hide_render = True
scene.render.filepath = str(OUT_DIR / "charpai_beauty_only_rgba.png")
bpy.ops.render.render(write_still=True)

# Pass 3: Depth map (simple emission distance shader for prop)
mat_d = bpy.data.materials.new("DepthMat")
mat_d.use_nodes = True
dn = mat_d.node_tree.nodes
dl = mat_d.node_tree.links
dn.clear()
out_n = dn.new("ShaderNodeOutputMaterial")
em = dn.new("ShaderNodeEmission")
geom = dn.new("ShaderNodeCameraData")
mr = dn.new("ShaderNodeMapRange")
mr.inputs["From Min"].default_value = 2.0
mr.inputs["From Max"].default_value = 6.5
mr.inputs["To Min"].default_value = 1.0
mr.inputs["To Max"].default_value = 0.0
dl.new(geom.outputs["View Z Depth"], mr.inputs["Value"])
dl.new(mr.outputs["Result"], em.inputs["Color"])
dl.new(em.outputs["Emission"], out_n.inputs["Surface"])
for p in parts:
    p.data.materials[0] = mat_d
scene.render.filepath = str(OUT_DIR / "charpai_depth.png")
bpy.ops.render.render(write_still=True)
print("[CHARPAI PASSES DONE]", OUT_DIR)
