"""
explainer-video · core/render/blender/render-profiles.py
Shared Cycles (CPU / CUDA / OptiX) and Eevee Next render profile configurator.
Always verifies actual hardware selection and never claims GPU merely if CUDA exists.
"""
import bpy


PROFILES = {
    "blender-eevee": {
        "engine": "BLENDER_EEVEE_NEXT",
        "samples": 16,
        "denoising": False,
        "exposure": 0.0,
    },
    "blender-cycles": {
        "engine": "CYCLES",
        "samples": 32,
        "denoising": False,
        "exposure": 0.0,
    },
    "blender-cycles-preview": {
        "engine": "CYCLES",
        "samples": 12,
        "denoising": False,
        "exposure": 0.0,
    },
    "hybrid-cinematic": {
        "engine": "CYCLES",
        "samples": 48,
        "denoising": True,
        "exposure": 0.0,
    },
}


def configure_render_profile(scene, profile_name="blender-cycles", width=540, height=960, transparent=False):
    cfg = PROFILES.get(profile_name, PROFILES["blender-cycles"])
    scene.render.resolution_x = int(width)
    scene.render.resolution_y = int(height)
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = bool(transparent)
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA" if transparent else "RGB"
    scene.view_settings.view_transform = "AgX" if "AgX" in [i.identifier for i in bpy.types.ColorManagedViewSettings.bl_rna.properties["view_transform"].enum_items] else "Filmic"
    scene.view_settings.exposure = float(cfg["exposure"])

    actual_device = "CPU"
    engine = cfg["engine"]
    if engine == "BLENDER_EEVEE_NEXT":
        scene.render.engine = "BLENDER_EEVEE_NEXT"
        scene.eevee.taa_render_samples = int(cfg["samples"])
        actual_device = "EEVEE_OPENGL_OR_EGL"
    else:
        scene.render.engine = "CYCLES"
        scene.cycles.samples = int(cfg["samples"])
        scene.cycles.use_adaptive_sampling = True
        scene.cycles.use_denoising = bool(cfg["denoising"])
        prefs = bpy.context.preferences.addons["cycles"].preferences
        chosen_gpu = None
        for dev_type in ("OPTIX", "CUDA"):
            try:
                prefs.compute_device_type = dev_type
                prefs.get_devices()
                devs = [d for d in prefs.devices if d.type == dev_type]
                if devs:
                    for d in prefs.devices:
                        d.use = (d.type == dev_type)
                    chosen_gpu = f"{dev_type}:{devs[0].name}"
                    break
            except Exception:
                continue
        if chosen_gpu:
            scene.cycles.device = "GPU"
            actual_device = chosen_gpu
        else:
            scene.cycles.device = "CPU"
            actual_device = "CPU"
            # Avoid OOM/error if OpenImageDenoise isn't compiled on minimal builds
            if cfg["denoising"]:
                try:
                    scene.cycles.denoiser = "OPENIMAGEDENOISE"
                except Exception:
                    scene.cycles.use_denoising = False

    return {"profile": profile_name, "engine": scene.render.engine, "actualDevice": actual_device, "samples": cfg["samples"]}
