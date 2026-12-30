#!/usr/bin/env python3
"""
explainer-video · core/render/kaggle/capture-pipeline.py
V4 high-throughput frame capture adapters & layer-preservation verifier.

Supported methods:
  A. playwright_screenshot  — Baseline Playwright page.screenshot() (preserves ALL layers)
  B. cdp_capture_screenshot — Direct CDP Page.captureScreenshot (low IPC overhead, preserves ALL layers)
  C. canvas_data_url        — Direct canvas.toDataURL() (only accepted when DOM overlays are absent or composited)
  D. webcodecs_video_encoder— Capability probe + VideoEncoder config check (avoids per-frame JPEG round-trip)
  E. ffmpeg_nvenc_pipe      — Async stdin pipe to FFmpeg libx264 / h264_nvenc (zero per-frame disk I/O)
  F. async_disk_writer      — Bounded background writer pool overlapping capture & disk encoding
"""
from __future__ import annotations

import base64
import queue
import shutil
import subprocess
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Callable, Optional

CAPTURE_CONTRACTS = {
    "playwright_screenshot": {"preserves_dom": True, "preserves_hindi": True, "preserves_postprocessing": True},
    "cdp_capture_screenshot": {"preserves_dom": True, "preserves_hindi": True, "preserves_postprocessing": True},
    "canvas_data_url": {"preserves_dom": False, "preserves_hindi": "only_if_composited", "preserves_postprocessing": True},
    "webcodecs_video_encoder": {"preserves_dom": False, "preserves_hindi": "only_if_composited", "preserves_postprocessing": True},
    "ffmpeg_nvenc_pipe": {"preserves_dom": True, "preserves_hindi": True, "preserves_postprocessing": True},
    "async_disk_writer": {"preserves_dom": True, "preserves_hindi": True, "preserves_postprocessing": True},
}


def probe_ffmpeg_nvenc() -> dict:
    ff = shutil.which("ffmpeg")
    if not ff:
        return {"available": False, "ffmpeg": None, "h264_nvenc": False, "libx264": False}
    try:
        r = subprocess.run([ff, "-hide_banner", "-encoders"], capture_output=True, text=True, timeout=10)
        txt = r.stdout
        has_nvenc = "h264_nvenc" in txt
        has_x264 = "libx264" in txt
        return {"available": True, "ffmpeg": ff, "h264_nvenc": has_nvenc, "libx264": has_x264}
    except Exception as exc:
        return {"available": False, "ffmpeg": ff, "h264_nvenc": False, "libx264": False, "error": str(exc)[:200]}


def probe_webcodecs_in_page(page) -> dict:
    """Checks in-browser WebCodecs VideoEncoder H.264/VP9 support cleanly."""
    try:
        return page.evaluate("""async () => {
          const out = { supported: typeof VideoEncoder !== 'undefined' && typeof VideoFrame !== 'undefined', configs: {} };
          if (!out.supported) return out;
          const candidates = [
            { key: 'h264_avc1', codec: 'avc1.420028', width: 1080, height: 1920, bitrate: 8000000, framerate: 30 },
            { key: 'vp9',       codec: 'vp09.00.41.08', width: 1080, height: 1920, bitrate: 8000000, framerate: 30 },
          ];
          for (const c of candidates) {
            try {
              const res = await VideoEncoder.isConfigSupported({
                codec: c.codec, width: c.width, height: c.height, bitrate: c.bitrate, framerate: c.framerate,
              });
              out.configs[c.key] = Boolean(res.supported);
            } catch (e) { out.configs[c.key] = false; }
          }
          return out;
        }""")
    except Exception as exc:
        return {"supported": False, "error": str(exc)[:200]}


def check_page_dom_overlays(page) -> dict:
    """Detects whether visible DOM text overlays exist outside <canvas> elements."""
    try:
        return page.evaluate("""() => {
          const canvases = document.querySelectorAll('canvas');
          const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
          const externalTexts = [];
          let n;
          while ((n = walker.nextNode())) {
            const t = (n.nodeValue || '').trim();
            if (!t) continue;
            const el = n.parentElement;
            if (!el) continue;
            const tag = el.tagName.toLowerCase();
            if (tag === 'script' || tag === 'style') continue;
            const cs = getComputedStyle(el);
            if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) continue;
            externalTexts.push(t.slice(0, 40));
          }
          return {
            canvasCount: canvases.length,
            hasExternalDomText: externalTexts.length > 0,
            externalSample: externalTexts.slice(0, 5),
            safeForCanvasOnlyCapture: externalTexts.length === 0,
          };
        }""")
    except Exception as exc:
        return {"hasExternalDomText": True, "safeForCanvasOnlyCapture": False, "error": str(exc)[:200]}


class AsyncFrameWriter:
    """Bounded thread pool overlapping frame capture with JPEG/PNG disk writes."""

    def __init__(self, max_workers: int = 2, max_queue: int = 32):
        self._q: queue.Queue = queue.Queue(maxsize=max_queue)
        self._errors: list[str] = []
        self._closed = False
        self._threads = [threading.Thread(target=self._loop, daemon=True) for _ in range(max(1, max_workers))]
        for t in self._threads:
            t.start()

    def _loop(self):
        while True:
            item = self._q.get()
            if item is None:
                self._q.task_done()
                break
            path, data = item
            try:
                Path(path).write_bytes(data)
            except Exception as exc:
                self._errors.append(f"{path}: {exc}")
            finally:
                self._q.task_done()

    def submit(self, out_path: str | Path, raw_bytes: bytes):
        self._q.put((str(out_path), raw_bytes))

    def finish(self) -> list[str]:
        if not self._closed:
            for _ in self._threads:
                self._q.put(None)
            for t in self._threads:
                t.join()
            self._closed = True
        return list(self._errors)


class FfmpegPipeEncoder:
    """Streams JPEG bytes directly into FFmpeg stdin (h264_nvenc or libx264)."""

    def __init__(self, out_mp4: str | Path, fps: int = 30, use_nvenc: bool = True, crf: int = 18):
        self.out_mp4 = str(out_mp4)
        self.fps = fps
        Path(out_mp4).parent.mkdir(parents=True, exist_ok=True)
        nv = probe_ffmpeg_nvenc()
        codec = "h264_nvenc" if (use_nvenc and nv.get("h264_nvenc")) else "libx264"
        self.codec = codec
        cmd = [
            "ffmpeg", "-y", "-v", "error",
            "-f", "image2pipe", "-vcodec", "mjpeg", "-framerate", str(fps), "-i", "-",
        ]
        if codec == "h264_nvenc":
            cmd += ["-c:v", "h264_nvenc", "-preset", "p4", "-cq", str(crf), "-pix_fmt", "yuv420p"]
        else:
            cmd += ["-c:v", "libx264", "-preset", "medium", "-crf", str(crf), "-pix_fmt", "yuv420p"]
        cmd += ["-movflags", "+faststart", self.out_mp4]
        self._proc = subprocess.Popen(cmd, stdin=subprocess.PIPE, stderr=subprocess.PIPE)

    def write_jpeg(self, raw_bytes: bytes):
        if self._proc.stdin is None:
            raise RuntimeError("FFmpeg stdin is closed")
        self._proc.stdin.write(raw_bytes)

    def close(self) -> dict:
        if self._proc.stdin:
            self._proc.stdin.close()
        stderr = self._proc.stderr.read().decode("utf-8", "ignore") if self._proc.stderr else ""
        rc = self._proc.wait(timeout=120)
        return {"ok": rc == 0, "rc": rc, "codec": self.codec, "stderr_tail": stderr[-400:]}


def capture_frame_playwright(page, out_path: Optional[str | Path] = None, fmt: str = "jpeg", quality: int = 90) -> bytes:
    kw = {"type": fmt}
    if fmt == "jpeg":
        kw["quality"] = quality
    if out_path:
        kw["path"] = str(out_path)
    return page.screenshot(**kw)


def capture_frame_cdp(cdp_session, fmt: str = "jpeg", quality: int = 90, optimize_for_speed: bool = True) -> bytes:
    params = {"format": fmt, "fromSurface": True}
    if fmt == "jpeg":
        params["quality"] = quality
        params["optimizeForSpeed"] = optimize_for_speed
    res = cdp_session.send("Page.captureScreenshot", params)
    return base64.b64decode(res["data"])


def capture_canvas_data_url(page, fmt: str = "image/jpeg", quality: float = 0.9) -> bytes:
    b64 = page.evaluate("""([fmt, q]) => {
      const canvases = Array.from(document.querySelectorAll('canvas'));
      const c = canvases[canvases.length - 1];
      if (!c) throw new Error('No canvas found');
      const url = c.toDataURL(fmt, q);
      return url.slice(url.indexOf(',') + 1);
    }""", [fmt, quality])
    return base64.b64decode(b64)


def run_capture_benchmark(
    page,
    cdp_session,
    seek_fn: Callable[[float], None],
    out_dir: str | Path,
    frame_times: list[float],
    quality: int = 90,
) -> dict:
    """
    Benchmarks Playwright screenshot vs CDP Page.captureScreenshot vs canvas.toDataURL
    vs Async CDP + writer pool, with explicit DOM overlay safety checking.
    """
    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    dom_check = check_page_dom_overlays(page)
    wc_probe = probe_webcodecs_in_page(page)
    nv_probe = probe_ffmpeg_nvenc()
    results = {
        "domCheck": dom_check,
        "webcodecs": wc_probe,
        "ffmpeg": nv_probe,
        "methods": {},
    }

    # A. Baseline Playwright screenshot
    pw_dir = out_dir / "pw"; pw_dir.mkdir(exist_ok=True)
    t_ren, t_cap = 0.0, 0.0
    t0 = time.perf_counter()
    for i, sec in enumerate(frame_times):
        tr = time.perf_counter(); seek_fn(sec); t_ren += time.perf_counter() - tr
        tc = time.perf_counter(); capture_frame_playwright(page, pw_dir / f"f_{i:05d}.jpg", quality=quality); t_cap += time.perf_counter() - tc
    dt = time.perf_counter() - t0
    results["methods"]["playwright_screenshot"] = {
        "frames": len(frame_times), "totalSec": round(dt, 3), "fps": round(len(frame_times) / max(0.001, dt), 2),
        "avgRenderMs": round(t_ren * 1000 / len(frame_times), 2), "avgCaptureMs": round(t_cap * 1000 / len(frame_times), 2),
        "accepted": True, **CAPTURE_CONTRACTS["playwright_screenshot"],
    }

    # B. Direct CDP Page.captureScreenshot + synchronous write
    cdp_dir = out_dir / "cdp"; cdp_dir.mkdir(exist_ok=True)
    t_ren, t_cap = 0.0, 0.0
    t0 = time.perf_counter()
    for i, sec in enumerate(frame_times):
        tr = time.perf_counter(); seek_fn(sec); t_ren += time.perf_counter() - tr
        tc = time.perf_counter(); raw = capture_frame_cdp(cdp_session, "jpeg", quality); (cdp_dir / f"f_{i:05d}.jpg").write_bytes(raw); t_cap += time.perf_counter() - tc
    dt = time.perf_counter() - t0
    results["methods"]["cdp_capture_screenshot"] = {
        "frames": len(frame_times), "totalSec": round(dt, 3), "fps": round(len(frame_times) / max(0.001, dt), 2),
        "avgRenderMs": round(t_ren * 1000 / len(frame_times), 2), "avgCaptureMs": round(t_cap * 1000 / len(frame_times), 2),
        "accepted": True, **CAPTURE_CONTRACTS["cdp_capture_screenshot"],
    }

    # C. Direct CDP + async background disk writer
    async_dir = out_dir / "cdp_async"; async_dir.mkdir(exist_ok=True)
    writer = AsyncFrameWriter(max_workers=2)
    t_ren, t_cap = 0.0, 0.0
    t0 = time.perf_counter()
    for i, sec in enumerate(frame_times):
        tr = time.perf_counter(); seek_fn(sec); t_ren += time.perf_counter() - tr
        tc = time.perf_counter(); raw = capture_frame_cdp(cdp_session, "jpeg", quality); writer.submit(async_dir / f"f_{i:05d}.jpg", raw); t_cap += time.perf_counter() - tc
    write_errs = writer.finish()
    dt = time.perf_counter() - t0
    results["methods"]["async_cdp_writer"] = {
        "frames": len(frame_times), "totalSec": round(dt, 3), "fps": round(len(frame_times) / max(0.001, dt), 2),
        "avgRenderMs": round(t_ren * 1000 / len(frame_times), 2), "avgCaptureMs": round(t_cap * 1000 / len(frame_times), 2),
        "writeErrors": write_errs, "accepted": len(write_errs) == 0, **CAPTURE_CONTRACTS["async_disk_writer"],
    }

    # D. Canvas toDataURL (accepted ONLY when zero external DOM overlays!)
    if dom_check.get("safeForCanvasOnlyCapture"):
        cv_dir = out_dir / "canvas"; cv_dir.mkdir(exist_ok=True)
        t_ren, t_cap = 0.0, 0.0
        t0 = time.perf_counter()
        for i, sec in enumerate(frame_times):
            tr = time.perf_counter(); seek_fn(sec); t_ren += time.perf_counter() - tr
            tc = time.perf_counter(); raw = capture_canvas_data_url(page, "image/jpeg", quality / 100.0); (cv_dir / f"f_{i:05d}.jpg").write_bytes(raw); t_cap += time.perf_counter() - tc
        dt = time.perf_counter() - t0
        results["methods"]["canvas_data_url"] = {
            "frames": len(frame_times), "totalSec": round(dt, 3), "fps": round(len(frame_times) / max(0.001, dt), 2),
            "avgRenderMs": round(t_ren * 1000 / len(frame_times), 2), "avgCaptureMs": round(t_cap * 1000 / len(frame_times), 2),
            "accepted": True, **CAPTURE_CONTRACTS["canvas_data_url"],
        }
    else:
        results["methods"]["canvas_data_url"] = {
            "accepted": False,
            "rejectedReason": "External DOM overlays detected outside <canvas>; canvas-only capture would drop layers.",
            **CAPTURE_CONTRACTS["canvas_data_url"],
        }

    # Choose fastest accepted method
    accepted = [(k, v) for k, v in results["methods"].items() if v.get("accepted") and "fps" in v]
    accepted.sort(key=lambda kv: kv[1]["fps"], reverse=True)
    results["recommended"] = accepted[0][0] if accepted else "playwright_screenshot"
    return results
