#!/usr/bin/env python3
"""
explainer-video · core/render/kaggle/dual-gpu-runner.py
Reusable Dual-GPU dynamic frame-chunk scheduler for Kaggle T4 x2 sessions.
- Worker 0 pinned to GPU 0, Worker 1 pinned to GPU 1 (explicit env + optional EGL/Vulkan config).
- Checkpoint/resume JSON manifest saved after every chunk.
- Independent worker logs + per-GPU nvidia-smi telemetry.
- Zero external dependencies beyond Python stdlib.
"""
from __future__ import annotations

import json
import os
import queue
import subprocess
import threading
import time
from pathlib import Path
from typing import Callable, Optional


def sample_nvidia_smi() -> list[dict]:
    try:
        p = subprocess.run(
            ["nvidia-smi", "--query-gpu=index,name,pci.bus_id,memory.used,memory.total,utilization.gpu", "--format=csv,noheader,nounits"],
            capture_output=True, text=True, timeout=10,
        )
        rows = []
        for line in p.stdout.splitlines():
            parts = [x.strip() for x in line.split(",")]
            if len(parts) >= 6:
                rows.append({
                    "index": int(parts[0]),
                    "name": parts[1],
                    "bus_id": parts[2],
                    "mem_used_mb": int(parts[3]),
                    "mem_total_mb": int(parts[4]),
                    "util_pct": int(parts[5]),
                })
        return rows
    except Exception as exc:
        return [{"error": str(exc)}]


def build_chunks(total_frames: int, chunk_size: int = 60, completed_chunks: Optional[set[str]] = None) -> list[dict]:
    completed = completed_chunks or set()
    chunks = []
    cid = 0
    for start in range(0, total_frames, chunk_size):
        end = min(total_frames, start + chunk_size)
        key = f"chunk_{cid:04d}_{start}_{end}"
        if key not in completed:
            chunks.append({"id": key, "start": start, "end": end})
        cid += 1
    return chunks


def run_dual_gpu_chunks(
    total_frames: int,
    chunk_size: int,
    worker_fn: Callable[[int, dict, Path, dict], dict],
    out_dir: Path,
    gpu_indices: tuple[int, ...] = (0, 1),
    checkpoint_path: Optional[Path] = None,
    max_retries: int = 2,
) -> dict:
    """
    Dispatches frame chunks dynamically to independent GPU workers.
    `worker_fn(gpu_idx, chunk, worker_out_dir, env_overrides) -> {'frames': int, 'sec': float}`
    """
    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    ckpt_file = Path(checkpoint_path) if checkpoint_path else out_dir / "checkpoint.json"

    state = {"completed": {}, "failed": {}, "telemetry": [], "gpu_usage_counts": {str(g): 0 for g in gpu_indices}}
    if ckpt_file.exists():
        try:
            prev = json.loads(ckpt_file.read_text("utf-8"))
            state["completed"].update(prev.get("completed", {}))
        except Exception:
            pass

    q: queue.Queue = queue.Queue()
    for ch in build_chunks(total_frames, chunk_size, set(state["completed"].keys())):
        q.put((ch, 0))

    lock = threading.Lock()
    stop_tel = threading.Event()

    def telemetry_loop():
        while not stop_tel.is_set():
            snap = {"ts": round(time.time(), 2), "gpus": sample_nvidia_smi()}
            with lock:
                state["telemetry"].append(snap)
            stop_tel.wait(2.0)

    def save_ckpt():
        ckpt_file.write_text(json.dumps({
            "completed": state["completed"],
            "failed": state["failed"],
            "gpu_usage_counts": state["gpu_usage_counts"],
        }, indent=2), encoding="utf-8")

    def worker_loop(gpu_idx: int):
        w_dir = out_dir / f"gpu_{gpu_idx}"
        w_dir.mkdir(parents=True, exist_ok=True)
        env_overrides = {
            "CUDA_VISIBLE_DEVICES": str(gpu_idx),
            "EV_GPU_INDEX": str(gpu_idx),
        }
        while True:
            try:
                ch, attempt = q.get_nowait()
            except queue.Empty:
                break
            try:
                res = worker_fn(gpu_idx, ch, w_dir, env_overrides)
                with lock:
                    state["completed"][ch["id"]] = {**ch, "gpu": gpu_idx, "attempt": attempt, **res}
                    state["gpu_usage_counts"][str(gpu_idx)] = state["gpu_usage_counts"].get(str(gpu_idx), 0) + 1
                    save_ckpt()
            except Exception as exc:
                if attempt < max_retries:
                    q.put((ch, attempt + 1))
                else:
                    with lock:
                        state["failed"][ch["id"]] = {"chunk": ch, "gpu": gpu_idx, "error": str(exc)}
                        save_ckpt()
            finally:
                q.task_done()

    t0 = time.perf_counter()
    tel_thread = threading.Thread(target=telemetry_loop, daemon=True)
    tel_thread.start()
    threads = [threading.Thread(target=worker_loop, args=(g,)) for g in gpu_indices]
    for th in threads:
        th.start()
    for th in threads:
        th.join()
    stop_tel.set()
    elapsed = round(time.perf_counter() - t0, 2)

    state["elapsed_sec"] = elapsed
    state["ok"] = len(state["failed"]) == 0
    state["total_frames"] = total_frames
    state["completed_frames"] = sum(v.get("end", 0) - v.get("start", 0) for v in state["completed"].values())
    (out_dir / "dual_gpu_run_report.json").write_text(json.dumps(state, indent=2), encoding="utf-8")
    return state
