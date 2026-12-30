/**
 * explainer-video · core/render/blender/blender-client.mjs
 * Discovers the isolated portable Blender 4.5 LTS runtime first (falling back to PATH),
 * probes Python/NumPy/glTF/Rigify/MPFB2/Cycles/Eevee capabilities without altering system Python.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";

export function resolveBlenderBinary(explicitPath = null) {
  const candidates = [
    explicitPath,
    process.env.BLENDER_LTS_BIN,
    path.join(os.homedir(), ".local/tools/blender-lts"),
    path.join(os.homedir(), ".local/tools/blender-4.5.18-linux-x64/blender"),
    "blender",
  ].filter(Boolean);

  for (const c of candidates) {
    if (c === "blender") {
      try {
        const out = execFileSync("which", ["blender"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
        if (out) return out;
      } catch { /* ignore */ }
    } else if (fs.existsSync(c)) {
      return c;
    }
  }
  return null;
}

export function probeBlenderCapabilities(explicitPath = null) {
  const binary = resolveBlenderBinary(explicitPath);
  if (!binary) {
    return { ok: false, installed: false, binary: null, reason: "blender_not_found" };
  }
  const pyExpr = [
    "import bpy, sys, json, addon_utils",
    "try:\n import numpy\n np_ver = numpy.__version__\nexcept Exception as e:\n np_ver = None",
    "info = {",
    " 'blender': bpy.app.version_string,",
    " 'python': sys.version.split()[0],",
    " 'python_exe': sys.executable,",
    " 'numpy': np_ver,",
    " 'gltf': list(addon_utils.check('io_scene_gltf2')),",
    " 'fbx_import': hasattr(bpy.ops.import_scene, 'fbx'),",
    " 'bvh_import': hasattr(bpy.ops.import_anim, 'bvh'),",
    " 'rigify': list(addon_utils.check('rigify')),",
    " 'mpfb': list(addon_utils.check('bl_ext.user_default.mpfb')),",
    " 'engines': [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items],",
    "}",
    "gpu = {'CUDA': [], 'OPTIX': [], 'HIP': [], 'ONEAPI': []}",
    "try:",
    " prefs = bpy.context.preferences.addons['cycles'].preferences",
    " for t in gpu.keys():",
    "  try:\n   prefs.compute_device_type = t; prefs.get_devices(); gpu[t] = [d.name for d in prefs.devices if d.type == t]\n  except Exception: pass",
    "except Exception: pass",
    "info['cycles_gpu'] = gpu",
    "info['has_cuda'] = len(gpu['CUDA']) > 0",
    "info['has_optix'] = len(gpu['OPTIX']) > 0",
    "print('__BL_PROBE__' + json.dumps(info))",
  ].join("\n");

  try {
    const out = execFileSync(binary, ["--background", "--python-expr", pyExpr], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      timeout: 30000,
    });
    const line = out.split(/\r?\n/).find((l) => l.includes("__BL_PROBE__"));
    if (!line) return { ok: false, installed: true, binary, reason: "probe_parse_failed" };
    const data = JSON.parse(line.slice(line.indexOf("__BL_PROBE__") + 12));
    return { ok: true, installed: true, binary, ...data };
  } catch (err) {
    return { ok: false, installed: true, binary, reason: String(err.message || err) };
  }
}

export function runBlenderPython(scriptPath, args = [], { binary = null, timeoutMs = 120000 } = {}) {
  const bin = resolveBlenderBinary(binary);
  if (!bin) throw new Error("No Blender binary available");
  const fullArgs = ["--background", "--python", scriptPath, "--", ...args.map(String)];
  const out = execFileSync(bin, fullArgs, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    timeout: timeoutMs,
  });
  return { ok: true, binary: bin, stdout: out };
}
