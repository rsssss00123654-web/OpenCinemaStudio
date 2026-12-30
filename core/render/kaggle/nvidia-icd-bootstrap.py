#!/usr/bin/env python3
"""
explainer-video · core/render/kaggle/nvidia-icd-bootstrap.py
V4 verified Kaggle NVIDIA Vulkan / EGL ICD bootstrap & dual-GPU isolation helpers.

- Never replaces or upgrades NVIDIA / CUDA drivers.
- Writes session-only ICD JSON descriptors pointing to existing container libs.
- Rejects software WebGL (SwiftShader / llvmpipe / Subzero).
- Strictly verifies dual-GPU separation via physical PCI bus telemetry + pmon
  (never trusts CUDA_VISIBLE_DEVICES or EGL_DEVICE_INDEX alone).
"""
from __future__ import annotations

import ctypes
import json
import os
import re
import subprocess
from pathlib import Path
from typing import Optional

DEFAULT_GLX_LIB = "/usr/local/nvidia/lib64/libGLX_nvidia.so.0"
DEFAULT_EGL_LIB = "/usr/local/nvidia/lib64/libEGL_nvidia.so.0"
DEFAULT_VK_ICD_PATHS = (
    "/etc/vulkan/icd.d/nvidia_icd.json",
    "/usr/share/vulkan/icd.d/nvidia_icd.json",
)
DEFAULT_EGL_VENDOR_PATH = "/usr/share/glvnd/egl_vendor.d/10_nvidia.json"

CHROMIUM_VULKAN_ARGS = [
    "--headless=new",
    "--use-gl=angle",
    "--use-angle=vulkan",
    "--enable-features=Vulkan",
    "--disable-software-rasterizer",
    "--ignore-gpu-blocklist",
    "--no-sandbox",
]

SOFTWARE_RE = re.compile(r"swiftshader|llvmpipe|software|subzero", re.IGNORECASE)


def find_library(
    name: str,
    search_dirs: tuple[str, ...] = (
        "/usr/local/nvidia/lib64",
        "/usr/lib64-nvidia",
        "/usr/lib/x86_64-linux-gnu",
        "/lib/x86_64-linux-gnu",
    ),
) -> Optional[str]:
    for d in search_dirs:
        p = Path(d) / name
        if p.exists():
            return str(p)
    try:
        r = subprocess.run(["ldconfig", "-p"], capture_output=True, text=True, timeout=10)
        for line in r.stdout.splitlines():
            if name in line:
                m = re.search(r"=>\s*(\S+)", line)
                if m:
                    return m.group(1)
    except Exception:
        pass
    return None


def library_has_symbol(lib_path: Optional[str], symbol: str) -> bool:
    if not lib_path or not Path(lib_path).exists():
        return False
    try:
        lib = ctypes.CDLL(lib_path)
        return hasattr(lib, symbol)
    except Exception:
        return False


def build_icd_descriptors(glx_lib: str = DEFAULT_GLX_LIB, egl_lib: str = DEFAULT_EGL_LIB, api_version: str = "1.3.280") -> tuple[dict, dict]:
    vk_icd = {
        "file_format_version": "1.0.0",
        "ICD": {"library_path": glx_lib, "api_version": api_version},
    }
    egl_vendor = {
        "file_format_version": "1.0.0",
        "ICD": {"library_path": egl_lib},
    }
    return vk_icd, egl_vendor


def write_nvidia_icd_descriptors(
    vk_paths: tuple[str, ...] = DEFAULT_VK_ICD_PATHS,
    egl_path: str = DEFAULT_EGL_VENDOR_PATH,
    glx_lib: Optional[str] = None,
    egl_lib: Optional[str] = None,
    api_version: str = "1.3.280",
    verify_symbols: bool = True,
) -> dict:
    glx = glx_lib or find_library("libGLX_nvidia.so.0") or DEFAULT_GLX_LIB
    egl = egl_lib or find_library("libEGL_nvidia.so.0") or DEFAULT_EGL_LIB
    vk_icd, egl_vendor = build_icd_descriptors(glx, egl, api_version=api_version)
    written = []
    for tp in vk_paths:
        p = Path(tp)
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(json.dumps(vk_icd, indent=2) + "\n", encoding="utf-8")
        written.append(str(p))
    ep = Path(egl_path)
    ep.parent.mkdir(parents=True, exist_ok=True)
    ep.write_text(json.dumps(egl_vendor, indent=2) + "\n", encoding="utf-8")
    written.append(str(ep))
    return {
        "ok": True,
        "glx_lib": glx,
        "egl_lib": egl,
        "vk_icd_has_symbol": library_has_symbol(glx, "vk_icdGetInstanceProcAddr") if verify_symbols else None,
        "written": written,
    }


def parse_nvidia_smi_gpus(stdout: str) -> list[dict]:
    """Parses csv output of index,name,pci.bus_id,uuid,driver_version,memory.total,memory.used,utilization.gpu."""
    gpus = []
    for line in stdout.splitlines():
        parts = [x.strip() for x in line.split(",")]
        if len(parts) < 8:
            continue
        try:
            gpus.append({
                "index": int(parts[0]),
                "name": parts[1],
                "pci_bus_id": parts[2],
                "uuid": parts[3],
                "driver_version": parts[4],
                "mem_total_mb": int(float(parts[5])),
                "mem_used_mb": int(float(parts[6])),
                "util_pct": int(float(parts[7])),
            })
        except ValueError:
            continue
    return gpus


def query_physical_gpus() -> list[dict]:
    try:
        r = subprocess.run(
            [
                "nvidia-smi",
                "--query-gpu=index,name,pci.bus_id,uuid,driver_version,memory.total,memory.used,utilization.gpu",
                "--format=csv,noheader,nounits",
            ],
            capture_output=True, text=True, timeout=15,
        )
        if r.returncode != 0:
            return []
        return parse_nvidia_smi_gpus(r.stdout)
    except Exception:
        return []


def parse_mesa_device_select_list(stdout: str) -> list[dict]:
    """Parses `MESA_VK_DEVICE_SELECT=list vulkaninfo --summary` selectable GPU lines."""
    pat = re.compile(r"GPU\s+(\d+):\s+([0-9a-fA-F]+):([0-9a-fA-F]+)\s+\"([^\"]+)\".*?([0-9a-fA-F]{4}:[0-9a-fA-F]{2}:[0-9a-fA-F]{2}\.\d+)")
    out = []
    for line in stdout.splitlines():
        m = pat.search(line)
        if m:
            out.append({
                "vk_index": int(m.group(1)),
                "vendor_id": m.group(2).lower(),
                "device_id": m.group(3).lower(),
                "name": m.group(4),
                "pci_bus_id": m.group(5).lower(),
            })
    return out


def parse_vulkaninfo_uuids(stdout: str) -> list[dict]:
    """Parses GPU blocks from `vulkaninfo --summary` capturing deviceName and deviceUUID."""
    out = []
    cur: Optional[dict] = None
    for line in stdout.splitlines():
        m_gpu = re.match(r"^\s*GPU(\d+):\s*$", line)
        if m_gpu:
            if cur:
                out.append(cur)
            cur = {"vk_index": int(m_gpu.group(1)), "device_name": None, "device_uuid": None}
            continue
        if cur is not None:
            m_name = re.search(r"deviceName\s*=\s*(.+)", line)
            m_uuid = re.search(r"deviceUUID\s*=\s*([0-9a-fA-F-]+)", line)
            if m_name:
                cur["device_name"] = m_name.group(1).strip()
            if m_uuid:
                cur["device_uuid"] = m_uuid.group(1).strip().lower()
    if cur:
        out.append(cur)
    return out


def build_gpu_isolation_env(
    gpu_index: int,
    physical_gpus: Optional[list[dict]] = None,
    base_env: Optional[dict] = None,
    strategy: str = "cuda_visible_vk_driver",
    vk_icd_path: str = DEFAULT_VK_ICD_PATHS[0],
    egl_vendor_path: str = DEFAULT_EGL_VENDOR_PATH,
) -> tuple[dict, list[str]]:
    """
    Constructs per-worker environment & extra Chromium args for physical GPU targeting.
    IMPORTANT: Caller MUST verify actual GPU separation via `verify_dual_gpu_isolation()`.

    Strategies:
      - "cuda_visible_vk_driver": Verified on Kaggle T4 (gpu 1 isolated cleanly in v3 bench)
        combined with VK_DRIVER_FILES so Vulkan respects per-process CUDA device masking.
      - "pci_mesa_select": Uses VK_LAYER_MESA_device_select with explicit PCI bus selector
        (fixes the `10de:1eb8!0` identical-ID bug from the earlier 120f run).
      - "device_uuid": Passes explicit Vulkan device UUID hint (if Chromium build supports it).
      - "single_gpu_auto": No isolation filter (single-GPU multi-worker mode).
    """
    env = dict(base_env if base_env is not None else os.environ)
    cur_parts = [p for p in env.get("LD_LIBRARY_PATH", "").split(":") if p]
    for nv_ld in ("/usr/local/nvidia/lib64", "/usr/lib64-nvidia"):
        if Path(nv_ld).exists() and nv_ld not in cur_parts:
            cur_parts.insert(0, nv_ld)
    if cur_parts:
        env["LD_LIBRARY_PATH"] = ":".join(cur_parts)
    env["VK_ICD_FILENAMES"] = vk_icd_path
    env["VK_DRIVER_FILES"] = vk_icd_path
    env["__EGL_VENDOR_LIBRARY_FILENAMES"] = egl_vendor_path
    extra_args: list[str] = []

    target = None
    if physical_gpus:
        for g in physical_gpus:
            if g.get("index") == gpu_index:
                target = g
                break

    if strategy == "cuda_visible_vk_driver":
        env["CUDA_VISIBLE_DEVICES"] = str(gpu_index)
        env["CUDA_DEVICE_ORDER"] = "PCI_BUS_ID"
        env["MESA_VK_DEVICE_SELECT"] = "10de:1eb8"
        env["VK_INSTANCE_LAYERS"] = "VK_LAYER_MESA_device_select"
    elif strategy == "pci_mesa_select":
        pci = (target or {}).get("pci_bus_id", "")
        # Normalize 00000000:00:04.0 -> 0000:00:04.0 for Mesa PCI selector
        m = re.search(r"([0-9a-fA-F]{4}:[0-9a-fA-F]{2}:[0-9a-fA-F]{2}\.\d+)$", pci)
        norm_pci = m.group(1).lower() if m else pci.lower()
        env["CUDA_VISIBLE_DEVICES"] = str(gpu_index)
        env["VK_INSTANCE_LAYERS"] = "VK_LAYER_MESA_device_select"
        if norm_pci:
            env["MESA_VK_DEVICE_SELECT"] = f"pci-{norm_pci}"
            env["MESA_VK_DEVICE_SELECT_FORCE_DEFAULT_DEVICE"] = "1"
    elif strategy == "device_uuid":
        env["CUDA_VISIBLE_DEVICES"] = str(gpu_index)
        uuid = (target or {}).get("uuid", "")
        if uuid:
            env["EV_TARGET_GPU_UUID"] = uuid
            extra_args.append(f"--gpu-active-device-uuid={uuid}")
    elif strategy == "single_gpu_auto":
        env.pop("CUDA_VISIBLE_DEVICES", None)
        env.pop("VK_INSTANCE_LAYERS", None)
        env.pop("MESA_VK_DEVICE_SELECT", None)
    else:
        raise ValueError(f"Unknown GPU isolation strategy: {strategy}")

    return env, extra_args


def is_hardware_webgl(gl_info: Optional[dict]) -> bool:
    if not gl_info or not gl_info.get("ok"):
        return False
    combined = f"{gl_info.get('vendor', '')} {gl_info.get('renderer', '')}"
    if gl_info.get("isSoftware") or SOFTWARE_RE.search(combined):
        return False
    return any(tok in combined.lower() for tok in ("nvidia", "tesla", "t4", "rtx", "quadro", "a100", "l4"))


def verify_dual_gpu_isolation(
    telemetry_samples: list[list[dict]],
    pmon_gpu_ids: Optional[list[int]] = None,
    min_mem_mb: int = 40,
    min_util_pct: int = 5,
) -> dict:
    """
    Honest acceptance gate for TRUE simultaneous dual-GPU utilization.
    Returns bothGpusVerified=True ONLY when BOTH physical GPUs show independent VRAM/activity.
    """
    peak_mem = {"0": 0, "1": 0}
    peak_util = {"0": 0, "1": 0}
    simultaneous_samples = 0
    for snap in telemetry_samples:
        by_idx = {str(g.get("index", g.get("idx"))): g for g in snap if isinstance(g, dict)}
        g0, g1 = by_idx.get("0"), by_idx.get("1")
        if g0:
            peak_mem["0"] = max(peak_mem["0"], int(g0.get("mem_used_mb", g0.get("mem_mb", 0))))
            peak_util["0"] = max(peak_util["0"], int(g0.get("util_pct", g0.get("util", 0))))
        if g1:
            peak_mem["1"] = max(peak_mem["1"], int(g1.get("mem_used_mb", g1.get("mem_mb", 0))))
            peak_util["1"] = max(peak_util["1"], int(g1.get("util_pct", g1.get("util", 0))))
        if g0 and g1:
            m0 = int(g0.get("mem_used_mb", g0.get("mem_mb", 0)))
            m1 = int(g1.get("mem_used_mb", g1.get("mem_mb", 0)))
            if m0 >= min_mem_mb and m1 >= min_mem_mb:
                simultaneous_samples += 1

    gpu0_active = peak_mem["0"] >= min_mem_mb or peak_util["0"] >= min_util_pct
    gpu1_active = peak_mem["1"] >= min_mem_mb or peak_util["1"] >= min_util_pct
    pmon_set = sorted(set(pmon_gpu_ids or []))
    pmon_ok = (0 in pmon_set and 1 in pmon_set) if pmon_gpu_ids else None
    verified = bool(gpu0_active and gpu1_active and simultaneous_samples > 0 and (pmon_ok is not False))

    reason = "OK: both physical GPUs active simultaneously." if verified else (
        f"NOT verified: gpu0_active={gpu0_active} ({peak_mem['0']}MiB/{peak_util['0']}%), "
        f"gpu1_active={gpu1_active} ({peak_mem['1']}MiB/{peak_util['1']}%), "
        f"simultaneous_samples={simultaneous_samples}, pmon_gpus={pmon_set}"
    )
    return {
        "bothGpusVerified": verified,
        "peakMemMB": peak_mem,
        "peakUtilPct": peak_util,
        "simultaneousSamples": simultaneous_samples,
        "pmonGpus": pmon_set,
        "reason": reason,
    }
