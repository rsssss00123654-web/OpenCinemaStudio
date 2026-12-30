#!/usr/bin/env python3
"""
explainer-video · core/render/kaggle/adaptive-pool.py
V4 adaptive multi-GPU / multi-worker pool with:
  - Configurable matrix: (1,1), (1,2), (1,4), (2,2), (2,4), (2,8)
  - Resource guardrails (VRAM <= 80%, Host RAM <= 80%)
  - Checkpoint / resume manifest + failed chunk recovery
  - Deterministic global frame ordering (`f_00000.jpg .. f_{N-1}.jpg`)
  - Honest optimal worker selection (never mislabels single-GPU as dual-GPU!)
"""
from __future__ import annotations

import json
import queue
import threading
import time
from pathlib import Path
from typing import Callable, Optional

DEFAULT_BENCHMARK_MATRIX: tuple[tuple[int, int], ...] = (
    (1, 1),
    (1, 2),
    (1, 4),
    (2, 2),
    (2, 4),
    (2, 8),
)


def plan_chunks(total_frames: int, chunk_size: int = 60, completed_ids: Optional[set[str]] = None) -> list[dict]:
    done = completed_ids or set()
    chunks = []
    cid = 0
    for start in range(0, total_frames, max(1, chunk_size)):
        end = min(total_frames, start + max(1, chunk_size))
        key = f"chunk_{cid:04d}_{start}_{end}"
        if key not in done:
            chunks.append({"id": key, "start": start, "end": end})
        cid += 1
    return chunks


def filter_feasible_matrix(
    matrix: tuple[tuple[int, int], ...] = DEFAULT_BENCHMARK_MATRIX,
    available_gpus: int = 1,
    dual_gpu_isolated: bool = False,
    host_ram_gb: float = 16.0,
    vram_mb_per_gpu: int = 15360,
    est_ram_mb_per_worker: int = 1400,
    est_vram_mb_per_worker: int = 350,
) -> list[dict]:
    """Filters worker matrix against real RAM, VRAM, and verified GPU isolation."""
    plan = []
    max_host_ram_mb = host_ram_gb * 1024.0 * 0.80
    max_vram_per_gpu = vram_mb_per_gpu * 0.80
    for gpus, workers in matrix:
        if gpus > available_gpus:
            plan.append({"gpus": gpus, "workers": workers, "run": False, "skipReason": f"Only {available_gpus} GPU(s) available."})
            continue
        if gpus >= 2 and not dual_gpu_isolated:
            plan.append({"gpus": gpus, "workers": workers, "run": False, "skipReason": "Dual-GPU PCI isolation not yet verified."})
            continue
        workers_per_gpu = (workers + gpus - 1) // gpus
        est_ram = workers * est_ram_mb_per_worker
        est_vram = workers_per_gpu * est_vram_mb_per_worker
        if est_ram > max_host_ram_mb:
            plan.append({"gpus": gpus, "workers": workers, "run": False, "skipReason": f"Est host RAM {est_ram}MB exceeds 80% budget ({int(max_host_ram_mb)}MB)."})
            continue
        if est_vram > max_vram_per_gpu:
            plan.append({"gpus": gpus, "workers": workers, "run": False, "skipReason": f"Est VRAM {est_vram}MB/GPU exceeds 80% budget ({int(max_vram_per_gpu)}MB)."})
            continue
        plan.append({"gpus": gpus, "workers": workers, "workersPerGpu": workers_per_gpu, "run": True, "skipReason": None})
    return plan


def select_optimal_worker_config(results: list[dict], max_ram_pct: float = 80.0, max_vram_pct: float = 80.0) -> Optional[dict]:
    """Selects highest steady-state FPS configuration that stays within safety limits."""
    feasible = []
    for r in results:
        if not r.get("ok"):
            continue
        if r.get("failedChunks", 0) > 0:
            continue
        if r.get("peakRamPct", 0.0) > max_ram_pct:
            continue
        if r.get("peakVramPct", 0.0) > max_vram_pct:
            continue
        feasible.append(r)
    if not feasible:
        return None
    feasible.sort(key=lambda r: (r.get("steadyFps", 0.0), r.get("fpsWithStartup", 0.0)), reverse=True)
    best = feasible[0]
    return {
        "gpus": best["gpus"],
        "workers": best["workers"],
        "steadyFps": best.get("steadyFps"),
        "fpsWithStartup": best.get("fpsWithStartup"),
        "dualGpuVerified": bool(best.get("bothGpusVerified", False)),
        "captureMethod": best.get("captureMethod"),
    }


def run_adaptive_pool(
    total_frames: int,
    chunk_size: int,
    num_workers: int,
    gpu_assignments: list[int],
    worker_fn: Callable[[int, int, dict, Path], dict],
    out_dir: str | Path,
    checkpoint_path: Optional[str | Path] = None,
    max_retries: int = 2,
) -> dict:
    """
    Executes frame chunks across `num_workers` workers pinned to `gpu_assignments[worker_id % len]`.
    Persists checkpoint after every chunk and retries failed chunks up to `max_retries`.
    `worker_fn(worker_id, gpu_idx, chunk, out_dir) -> {'frames': int, 'renderSec': float, 'captureSec': float}`
    """
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    ckpt = Path(checkpoint_path) if checkpoint_path else out / "checkpoint.json"

    state = {"completed": {}, "failed": {}, "retries": 0, "workerStats": {}}
    if ckpt.exists():
        try:
            prev = json.loads(ckpt.read_text("utf-8"))
            state["completed"].update(prev.get("completed", {}))
        except Exception:
            pass

    q: queue.Queue = queue.Queue()
    for ch in plan_chunks(total_frames, chunk_size, set(state["completed"].keys())):
        q.put((ch, 0))

    lock = threading.Lock()

    def save_ckpt():
        ckpt.write_text(json.dumps({
            "totalFrames": total_frames,
            "completed": state["completed"],
            "failed": state["failed"],
            "retries": state["retries"],
        }, indent=2), encoding="utf-8")

    def loop(wid: int):
        gpu_idx = gpu_assignments[wid % len(gpu_assignments)]
        frames_done = 0
        ren_sec = 0.0
        cap_sec = 0.0
        while True:
            try:
                ch, attempt = q.get_nowait()
            except queue.Empty:
                break
            try:
                res = worker_fn(wid, gpu_idx, ch, out)
                with lock:
                    state["completed"][ch["id"]] = {**ch, "worker": wid, "gpu": gpu_idx, "attempt": attempt, **res}
                    save_ckpt()
                frames_done += int(res.get("frames", ch["end"] - ch["start"]))
                ren_sec += float(res.get("renderSec", 0.0))
                cap_sec += float(res.get("captureSec", 0.0))
            except Exception as exc:
                if attempt < max_retries:
                    with lock:
                        state["retries"] += 1
                    q.put((ch, attempt + 1))
                else:
                    with lock:
                        state["failed"][ch["id"]] = {"chunk": ch, "worker": wid, "gpu": gpu_idx, "error": str(exc)[:300]}
                        save_ckpt()
            finally:
                q.task_done()
        with lock:
            state["workerStats"][f"w{wid}_gpu{gpu_idx}"] = {
                "frames": frames_done, "renderSec": round(ren_sec, 3), "captureSec": round(cap_sec, 3),
            }

    t0 = time.perf_counter()
    threads = [threading.Thread(target=loop, args=(w,)) for w in range(max(1, num_workers))]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    elapsed = time.perf_counter() - t0

    completed_frames = sum(v.get("end", 0) - v.get("start", 0) for v in state["completed"].values())
    return {
        "ok": len(state["failed"]) == 0 and completed_frames == total_frames,
        "totalFrames": total_frames,
        "completedFrames": completed_frames,
        "failedChunks": len(state["failed"]),
        "retries": state["retries"],
        "elapsedSec": round(elapsed, 3),
        "effectiveFps": round(completed_frames / max(0.001, elapsed), 2),
        "workerStats": state["workerStats"],
        "checkpointPath": str(ckpt),
    }
