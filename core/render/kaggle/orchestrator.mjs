#!/usr/bin/env node
/**
 * explainer-video · core/render/kaggle/orchestrator.mjs
 * V4 Production GPU Render Orchestrator (DRY-RUN BY DEFAULT).
 *
 * Modes:
 *   --mode dry-run   Packages project (secret-scanned), builds validated Kaggle V4 notebook
 *                    bundle + worker plan locally. NEVER submits a Kaggle job.
 *   --mode submit    Submits bundle ONLY when `--confirm-kaggle-submit` is explicitly passed.
 *   --mode status    Read-only `kaggle kernels status <slug>`.
 *   --mode collect   Downloads outputs, validates frame sequence, optionally muxes audio -> MP4.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { resolveGpuProfile, recommendWorkerPlan } from "../gpu-profiles.mjs";
import { packageRenderJob } from "./package-job.mjs";
import { downloadKernelOutput, getKernelStatus, pushKernel } from "./kaggle-client.mjs";
import { mergeFramesToMp4, validateFrameSequence } from "./merge-frames.mjs";

const THIS_DIR = path.dirname(fileURLToPath(import.meta.url));

export function buildV4NotebookSource({
  projectRelHtml,
  profileId = "gpu-cinematic",
  totalFrames = 120,
  fps = 30,
  width = 1080,
  height = 1920,
  benchmarkMatrix = true,
  encodeMode = "webcodecs_mp4",
  segmentFrames = 180,
} = {}) {
  const bootstrapSrc = fs.readFileSync(path.join(THIS_DIR, "nvidia-icd-bootstrap.py"), "utf8");
  const captureSrc = fs.readFileSync(path.join(THIS_DIR, "capture-pipeline.py"), "utf8");
  const poolSrc = fs.readFileSync(path.join(THIS_DIR, "adaptive-pool.py"), "utf8");

  const cfg = {
    projectRelHtml,
    profileId,
    totalFrames,
    fps,
    width,
    height,
    benchmarkMatrix,
    encodeMode,
    segmentFrames,
  };

  return `import functools, http.server, json, os, shutil, subprocess, sys, tarfile, threading, time
from pathlib import Path

OUT = Path("/kaggle/working")
OUT.mkdir(parents=True, exist_ok=True)
MODS = Path("/tmp/ev_v4_mods")
MODS.mkdir(parents=True, exist_ok=True)
sys.path.insert(0, str(MODS))

# Write modular V4 helpers (no NVIDIA/CUDA drivers modified!)
(MODS / "nvidia_icd_bootstrap.py").write_text(${JSON.stringify(bootstrapSrc)}, encoding="utf-8")
(MODS / "capture_pipeline.py").write_text(${JSON.stringify(captureSrc)}, encoding="utf-8")
(MODS / "adaptive_pool.py").write_text(${JSON.stringify(poolSrc)}, encoding="utf-8")

CFG = json.loads(${JSON.stringify(JSON.stringify(cfg))})

def run(cmd, timeout=240):
    p = subprocess.run(cmd, shell=True, capture_output=True, text=True, timeout=timeout)
    return {"rc": p.returncode, "stdout": p.stdout[-2500:], "stderr": p.stderr[-1500:]}

# 1. Minimal runtime packages (Noto Devanagari + Mesa Vulkan select layer + Playwright Chromium)
run(
    "apt-get -qq update && DEBIAN_FRONTEND=noninteractive apt-get -qq install -y --no-install-recommends "
    "xvfb vulkan-tools mesa-vulkan-drivers libvulkan1 libegl1 libgles2 libgbm1 libnss3 libatk1.0-0 "
    "libatk-bridge2.0-0 libcups2 libxcomposite1 libxdamage1 libxfixes3 libxrandr2 libasound2t64 "
    "libxi6 libxkbcommon0 libsm6 libxrender1 fonts-noto-core ffmpeg || true",
    timeout=300,
)
run(f"{sys.executable} -m pip -q install playwright pillow numpy psutil", timeout=240)
run(f"{sys.executable} -m playwright install chromium", timeout=300)

# 2. Run standalone V4 benchmark/render script (outside Jupyter asyncio loop)
RUNNER = r'''
import functools, http.server, importlib, json, os, shutil, subprocess, sys, tarfile, threading, time
from pathlib import Path
import psutil
from playwright.sync_api import sync_playwright

sys.path.insert(0, "/tmp/ev_v4_mods")
icd = importlib.import_module("nvidia_icd_bootstrap")
cap = importlib.import_module("capture_pipeline")
pool = importlib.import_module("adaptive_pool")

OUT = Path("/kaggle/working")
CFG = json.loads(Path("/tmp/ev_v4_cfg.json").read_text("utf-8"))
report = {
    "cfg": CFG,
    "icd_bootstrap": icd.write_nvidia_icd_descriptors(),
    "physical_gpus": icd.query_physical_gpus(),
    "package_discovery": {},
    "isolation_probe": {},
    "dual_gpu_verification": None,
    "capture_benchmark": None,
    "multi_scene_validation": None,
    "webcodecs_encode_test": None,
    "ffmpeg_nvenc_test": None,
    "checkpoint_recovery_test": None,
    "worker_matrix_results": [],
    "optimal_worker_config": None,
    "samples_saved": [],
}

# Dual-mode render package discovery: render_job.tar.gz OR auto-extracted render_job/
work = Path("/tmp/ev_work")
if work.exists(): shutil.rmtree(work)
work.mkdir(parents=True, exist_ok=True)
tar_hits = list(Path("/kaggle/input").rglob("render_job.tar.gz"))
dir_hits = [p for p in Path("/kaggle/input").rglob("render_job") if p.is_dir() and (p / CFG["projectRelHtml"]).exists()]
if tar_hits:
    with tarfile.open(tar_hits[0], "r:gz") as tf: tf.extractall(work)
    report["package_discovery"] = {"mode": f"tar:{tar_hits[0]}"}
elif dir_hits:
    shutil.copytree(dir_hits[0], work, dirs_exist_ok=True)
    report["package_discovery"] = {"mode": f"dir:{dir_hits[0]}"}
else:
    raise RuntimeError("Render package not found under /kaggle/input")

npm = shutil.which("npm")
if npm:
    subprocess.run([npm, "install", "--no-audit", "--no-fund", "--no-save", "three@0.170.0", "three-mesh-bvh@0.8.0", "three-bvh-csg@0.0.17"], cwd=str(work), check=False)

class QuietHTTP(http.server.ThreadingHTTPServer):
    allow_reuse_address = True
    def log_message(self, *args): pass

httpd = QuietHTTP(("127.0.0.1", 0), functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(work)))
port = httpd.server_address[1]
threading.Thread(target=httpd.serve_forever, daemon=True).start()
URL = f"http://127.0.0.1:{port}/{CFG['projectRelHtml']}?aspect=9:16&capture=1"

INIT_HOOK = """(() => {
  const orig = HTMLCanvasElement.prototype.getContext;
  window.__EV_GL__ = null;
  HTMLCanvasElement.prototype.getContext = function(t, a) {
    const c = orig.call(this, t, a);
    if (c && (t === 'webgl' || t === 'webgl2') && !window.__EV_GL__) {
      try {
        const d = c.getExtension('WEBGL_debug_renderer_info');
        const v = d ? c.getParameter(d.UNMASKED_VENDOR_WEBGL) : c.getParameter(c.VENDOR);
        const r = d ? c.getParameter(d.UNMASKED_RENDERER_WEBGL) : c.getParameter(c.RENDERER);
        window.__EV_GL__ = { ok: true, vendor: v, renderer: r, isSoftware: /swiftshader|llvmpipe|software|subzero/i.test(v + ' ' + r) };
      } catch (e) {}
    }
    return c;
  };
})();"""

def open_scene(p, env, extra_args):
    b = p.chromium.launch(headless=True, args=icd.CHROMIUM_VULKAN_ARGS + extra_args, env=env)
    pg = b.new_page(viewport={"width": CFG["width"], "height": CFG["height"]})
    pg.add_init_script(INIT_HOOK)
    pg.goto(URL, wait_until="domcontentloaded", timeout=90000)
    pg.wait_for_function("() => window.READY === true || typeof window.seekTo === 'function'", timeout=90000)
    gl = pg.evaluate("() => window.__EV_GL__")
    if not icd.is_hardware_webgl(gl):
        b.close()
        raise RuntimeError(f"Hardware WebGL acceptance gate rejected renderer: {gl}")
    return b, pg, gl

def seek(pg, sec):
    pg.evaluate("(t) => new Promise(r => Promise.resolve(window.seekTo(t)).then(() => requestAnimationFrame(() => r(true))))", sec)

def smi_enc_snap():
    try:
        r = subprocess.run(["nvidia-smi", "--query-gpu=index,pci.bus_id,memory.used,utilization.gpu,utilization.encoder", "--format=csv,noheader,nounits"], capture_output=True, text=True, timeout=10)
        rows = []
        for line in r.stdout.splitlines():
            ps = [x.strip() for x in line.split(",")]
            if len(ps) >= 5:
                rows.append({"idx": int(ps[0]), "bus": ps[1], "mem_mb": int(ps[2]), "util": int(ps[3]), "enc": int(ps[4])})
        return rows
    except Exception:
        return []

def save_report():
    (OUT / "v4_gpu_report.json").write_text(json.dumps(report, indent=2), encoding="utf-8")

# A. Capture pipeline benchmark + Multi-scene validation + Real WebCodecs VideoEncoder test
samples_dir = OUT / "samples"; samples_dir.mkdir(exist_ok=True)
env0, args0 = icd.build_gpu_isolation_env(0, report["physical_gpus"], strategy="single_gpu_auto")
SCENES = [("aircraft_exterior", 4.0), ("engine_cutaway", 20.5), ("compressor_closeup", 56.0), ("combustion_chamber", 67.5), ("turbine_assembly", 82.0), ("aircraft_takeoff", 98.5)]
encoded_src_frames = []
with sync_playwright() as p:
    b, pg, gl0 = open_scene(p, env0, args0)
    cdp = pg.context.new_cdp_session(pg)
    seek(pg, 56.0)
    report["capture_benchmark"] = cap.run_capture_benchmark(
        pg, cdp, lambda s: seek(pg, s), Path("/tmp/cap_bench"), [i / float(CFG["fps"]) for i in range(30)], quality=90
    )
    report["capture_benchmark"]["gl"] = gl0

    # Multi-scene pixel parity (Playwright vs CDP vs Canvas) + save representative frames
    from PIL import Image
    import numpy as np
    ms_rows = []
    for sname, ssec in SCENES:
        seek(pg, ssec)
        pw_b = cap.capture_frame_playwright(pg, None, "jpeg", 90)
        cdp_b = cap.capture_frame_cdp(cdp, "jpeg", 90)
        cv_b = cap.capture_canvas_data_url(pg, "image/jpeg", 0.9)
        (samples_dir / f"{sname}_cdp.jpg").write_bytes(cdp_b)
        report["samples_saved"].append(f"samples/{sname}_cdp.jpg")
        encoded_src_frames.append(cdp_b)
        import io
        a = np.asarray(Image.open(io.BytesIO(pw_b)).convert("RGB"), dtype=np.float32)
        bc = np.asarray(Image.open(io.BytesIO(cdp_b)).convert("RGB"), dtype=np.float32)
        bv = np.asarray(Image.open(io.BytesIO(cv_b)).convert("RGB"), dtype=np.float32)
        ms_rows.append({
            "scene": sname, "sec": ssec, "bytes": len(cdp_b),
            "mad_pw_vs_cdp": round(float(np.mean(np.abs(a - bc))), 3),
            "mad_pw_vs_canvas": round(float(np.mean(np.abs(a - bv))), 3),
        })
    report["multi_scene_validation"] = ms_rows

    # Real WebCodecs VideoEncoder test (30 real 1080x1920 frames!)
    report["webcodecs_encode_test"] = pg.evaluate("""async () => {
      if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') {
        return { ok: false, reason: 'VideoEncoder unavailable' };
      }
      const cfg = { codec: 'avc1.420028', width: 1080, height: 1920, bitrate: 8000000, framerate: 30 };
      const sup = await VideoEncoder.isConfigSupported(cfg);
      if (!sup.supported) return { ok: false, reason: 'avc1.420028 unsupported' };
      const cs = Array.from(document.querySelectorAll('canvas'));
      const c = cs[cs.length - 1];
      let chunks = 0, bytes = 0, err = null;
      const enc = new VideoEncoder({
        output: (ch) => { chunks++; bytes += ch.byteLength; },
        error: (e) => { err = String(e); },
      });
      enc.configure(cfg);
      const t0 = performance.now();
      for (let i = 0; i < 30; i++) {
        await new Promise(r => Promise.resolve(window.seekTo(50.0 + i / 30.0)).then(() => requestAnimationFrame(() => r(true))));
        const vf = new VideoFrame(c, { timestamp: Math.round(i * 1e6 / 30) });
        enc.encode(vf, { keyFrame: i === 0 });
        vf.close();
      }
      await enc.flush();
      const dt = performance.now() - t0;
      enc.close();
      return { ok: !err && chunks > 0, codec: 'avc1.420028', frames: 30, chunks, bytes, totalMs: +dt.toFixed(1), fps: +(30000 / Math.max(1, dt)).toFixed(2), error: err };
    }""")
    b.close()
save_report()

# B. Real FFmpeg h264_nvenc vs libx264 hardware verification (60 frames piped, zero disk round-trip!)
nv_test = {}
jpegs_60 = [encoded_src_frames[i % len(encoded_src_frames)] for i in range(60)]
for label, use_nv in (("h264_nvenc", True), ("libx264", False)):
    out_mp4 = OUT / f"encode_test_{label}.mp4"
    tel_e = []; stop_e = threading.Event()
    def eloop():
        while not stop_e.is_set():
            tel_e.append(smi_enc_snap()); stop_e.wait(0.15)
    threading.Thread(target=eloop, daemon=True).start()
    t0 = time.perf_counter()
    try:
        enc = cap.FfmpegPipeEncoder(out_mp4, fps=30, use_nvenc=use_nv, crf=20)
        for jb in jpegs_60:
            enc.write_jpeg(jb)
        cr = enc.close()
        dt = time.perf_counter() - t0
        stop_e.set()
        peak_enc = {str(g): max((s[g]["enc"] for s in tel_e if len(s) > g), default=0) for g in (0, 1)}
        peak_mem = {str(g): max((s[g]["mem_mb"] for s in tel_e if len(s) > g), default=0) for g in (0, 1)}
        sz = out_mp4.stat().st_size if out_mp4.exists() else 0
        nv_test[label] = {
            **cr, "frames": 60, "elapsedSec": round(dt, 3), "encodeFps": round(60.0 / max(0.001, dt), 2),
            "sizeBytes": sz, "peakEncUtilPct": peak_enc, "peakMemMB": peak_mem,
            "nvencHardwareConfirmed": (cr.get("codec") == "h264_nvenc" and cr.get("ok") and sz > 10000 and (max(peak_enc.values()) > 0 or max(peak_mem.values()) > 20)),
        }
        # Clean test MP4 to keep downloads compact
        if out_mp4.exists(): out_mp4.unlink()
    except Exception as e:
        stop_e.set()
        nv_test[label] = {"ok": False, "error": str(e)[:300]}
report["ffmpeg_nvenc_test"] = nv_test
save_report()

# C. Checkpoint recovery live verification (pre-seeded chunk + simulated transient failure + retry)
ckpt_test_dir = Path("/tmp/v4_ckpt_test"); ckpt_test_dir.mkdir(parents=True, exist_ok=True)
ckpt_file = ckpt_test_dir / "checkpoint.json"
ckpt_file.write_text(json.dumps({"totalFrames": 12, "completed": {"chunk_0000_0_6": {"id": "chunk_0000_0_6", "start": 0, "end": 6, "frames": 6}}, "failed": {}}))
_att = {"n": 0}
def _test_wfn(wid, g, ch, wd):
    _att["n"] += 1
    if _att["n"] == 1: raise RuntimeError("simulated transient chunk crash")
    return {"frames": ch["end"] - ch["start"], "renderSec": 0.01, "captureSec": 0.01}
report["checkpoint_recovery_test"] = pool.run_adaptive_pool(12, 6, 1, [0], _test_wfn, ckpt_test_dir, checkpoint_path=ckpt_file, max_retries=2)

# D. Test TRUE dual-GPU simultaneous isolation across strategies (PCI bus + pmon verified!)
def parse_pmon_gpus(txt):
    gids = []
    for line in txt.splitlines():
        line = line.strip()
        if not line or line.startswith("#"): continue
        parts = line.split()
        if len(parts) >= 2 and parts[0].isdigit() and parts[1].isdigit():
            gids.append(int(parts[0]))
    return gids

chosen_strategy = "single_gpu_auto"
if len(report["physical_gpus"]) >= 2:
    for strat in ("pci_mesa_select", "cuda_visible_vk_driver", "device_uuid"):
        tel = []; pmon_seen = []; stop = threading.Event()
        def tloop():
            while not stop.is_set():
                tel.append(icd.query_physical_gpus())
                try:
                    pm = subprocess.run(["nvidia-smi", "pmon", "-c", "1"], capture_output=True, text=True, timeout=5)
                    pmon_seen.extend(parse_pmon_gpus(pm.stdout))
                except Exception: pass
                stop.wait(0.3)
        threading.Thread(target=tloop, daemon=True).start()
        errs = []
        def iso_w(g):
            try:
                ev, ax = icd.build_gpu_isolation_env(g, report["physical_gpus"], strategy=strat)
                with sync_playwright() as p:
                    b, pg, _ = open_scene(p, ev, ax)
                    cdp = pg.context.new_cdp_session(pg)
                    for k in range(24):
                        seek(pg, 50.0 + k * 0.1)
                        cap.capture_frame_cdp(cdp, "jpeg", 80)
                    b.close()
            except Exception as e:
                errs.append(f"gpu{g}: {str(e)[:200]}")
        th0 = threading.Thread(target=iso_w, args=(0,))
        th1 = threading.Thread(target=iso_w, args=(1,))
        th0.start(); th1.start(); th0.join(); th1.join()
        stop.set()
        ver = icd.verify_dual_gpu_isolation(tel, pmon_gpu_ids=pmon_seen)
        report["isolation_probe"][strat] = {**ver, "errors": errs}
        if ver["bothGpusVerified"]:
            chosen_strategy = strat
            report["dual_gpu_verification"] = ver
            break
save_report()

# E. Complete Adaptive Worker Matrix: (1,1), (1,2), (1,4), (2,2), (2,4), (2,8)
dual_ok = report["dual_gpu_verification"] is not None
ram_gb = psutil.virtual_memory().total / (1024**3)
matrix_plan = pool.filter_feasible_matrix(available_gpus=len(report["physical_gpus"]), dual_gpu_isolated=dual_ok, host_ram_gb=ram_gb)
best_cap = report["capture_benchmark"].get("recommended", "cdp_capture_screenshot")
for item in matrix_plan:
    if not item["run"]:
        report["worker_matrix_results"].append({**item, "ok": False})
        continue
    gpus, workers = item["gpus"], item["workers"]
    assigns = [i % gpus for i in range(workers)]
    tel = []; cpu_samples = []; ram_samples = []; stop = threading.Event()
    psutil.cpu_percent(interval=None)
    def tloop():
        while not stop.is_set():
            tel.append(icd.query_physical_gpus())
            cpu_samples.append(psutil.cpu_percent(interval=None))
            ram_samples.append(psutil.virtual_memory().percent)
            stop.wait(0.35)
    threading.Thread(target=tloop, daemon=True).start()
    m_dir = Path(f"/tmp/matrix_{gpus}g_{workers}w")
    if m_dir.exists(): shutil.rmtree(m_dir)
    m_dir.mkdir(parents=True, exist_ok=True)
    frame_count = max(CFG["totalFrames"], workers * 16)
    chunk_sz = max(12, frame_count // workers)
    w_cold = []
    def wfn(wid, gpu_idx, chunk, wdir):
        ev, ax = icd.build_gpu_isolation_env(gpu_idx, report["physical_gpus"], strategy=chosen_strategy if dual_ok else "single_gpu_auto")
        t_r, t_c = 0.0, 0.0
        tc0 = time.perf_counter()
        with sync_playwright() as p:
            b, pg, _ = open_scene(p, ev, ax)
            w_cold.append(time.perf_counter() - tc0)
            cdp = pg.context.new_cdp_session(pg)
            wr = cap.AsyncFrameWriter(max_workers=2)
            for f in range(chunk["start"], chunk["end"]):
                tr = time.perf_counter(); seek(pg, 45.0 + f / float(CFG["fps"])); t_r += time.perf_counter() - tr
                tc = time.perf_counter()
                if best_cap == "canvas_data_url":
                    raw = cap.capture_canvas_data_url(pg, "image/jpeg", 0.9)
                    wr.submit(wdir / f"f_{f:05d}.jpg", raw)
                elif "cdp" in best_cap:
                    raw = cap.capture_frame_cdp(cdp, "jpeg", 90)
                    wr.submit(wdir / f"f_{f:05d}.jpg", raw)
                else:
                    cap.capture_frame_playwright(pg, wdir / f"f_{f:05d}.jpg", quality=90)
                t_c += time.perf_counter() - tc
            wr.finish(); b.close()
        return {"frames": chunk["end"] - chunk["start"], "renderSec": round(t_r, 3), "captureSec": round(t_c, 3)}
    res = pool.run_adaptive_pool(frame_count, chunk_sz, workers, assigns, wfn, m_dir)
    stop.set()
    ver = icd.verify_dual_gpu_isolation(tel) if gpus >= 2 else icd.verify_dual_gpu_isolation(tel)
    # Boundary continuity check on midpoint
    mid = chunk_sz
    cont = None
    try:
        from PIL import Image
        import numpy as np
        if (m_dir / f"f_{mid-1:05d}.jpg").exists() and (m_dir / f"f_{mid:05d}.jpg").exists():
            a = np.asarray(Image.open(m_dir / f"f_{mid-1:05d}.jpg").convert("RGB"), dtype=np.float32)
            b_im = np.asarray(Image.open(m_dir / f"f_{mid:05d}.jpg").convert("RGB"), dtype=np.float32)
            cont = round(float(np.mean(np.abs(a - b_im))), 3)
    except Exception: pass
    # Compute steady FPS excluding max worker startup overhead
    max_cold = max(w_cold) if w_cold else 0.0
    steady_sec = max(0.05, res["elapsedSec"] - max_cold)
    peak_vram_pct = round(100.0 * max(ver["peakMemMB"]["0"], ver["peakMemMB"]["1"]) / 15360.0, 1)
    tot_ren = sum(w["renderSec"] for w in res["workerStats"].values())
    tot_cap = sum(w["captureSec"] for w in res["workerStats"].values())
    report["worker_matrix_results"].append({
        **item, **res,
        "maxColdStartSec": round(max_cold, 2),
        "steadyFps": round(frame_count / steady_sec, 2),
        "fpsWithStartup": res["effectiveFps"],
        "avgRenderMs": round(1000.0 * tot_ren / max(1, frame_count), 2),
        "avgCaptureMs": round(1000.0 * tot_cap / max(1, frame_count), 2),
        "captureMethod": best_cap,
        "peakCpuPct": round(max(cpu_samples), 1) if cpu_samples else 0.0,
        "peakRamPct": round(max(ram_samples), 1) if ram_samples else 0.0,
        "peakMemMB": ver["peakMemMB"],
        "peakUtilPct": ver["peakUtilPct"],
        "peakVramPct": peak_vram_pct,
        "bothGpusVerified": ver.get("bothGpusVerified", False) if gpus >= 2 else False,
        "boundaryMad": cont,
    })
    save_report()

report["optimal_worker_config"] = pool.select_optimal_worker_config(report["worker_matrix_results"])
report["host_ram_gb"] = round(ram_gb, 1)
report["host_cpu_count"] = psutil.cpu_count(logical=True)
httpd.shutdown()
save_report()
print("V4_DONE", json.dumps(report["optimal_worker_config"]))
'''

Path("/tmp/ev_v4_cfg.json").write_text(json.dumps(CFG), encoding="utf-8")
Path("/tmp/ev_v4_runner.py").write_text(RUNNER, encoding="utf-8")
p = subprocess.run([sys.executable, "/tmp/ev_v4_runner.py"], capture_output=True, text=True, timeout=1200)
print(p.stdout[-8000:])
if p.stderr: print("STDERR:", p.stderr[-3000:])
print("EXIT:", p.returncode)
`;
}

export function prepareV4Bundle({
  projectDir,
  projectRelHtml,
  outDir,
  slug = `${process.env.KAGGLE_USERNAME || "YOUR_KAGGLE_USERNAME"}/ev-gpu-v4-production-bench`,
  datasetRef = `${process.env.KAGGLE_USERNAME || "YOUR_KAGGLE_USERNAME"}/ev-jet-engine-render-job`,
  profile = "gpu-cinematic",
  totalFrames = 120,
  fps = 30,
  extraIncludes = [],
} = {}) {
  const p = resolveGpuProfile(profile);
  const absOut = path.resolve(outDir);
  fs.mkdirSync(absOut, { recursive: true });
  const pkgDir = path.join(absOut, "package");
  const pkg = packageRenderJob({
    projectDir,
    outDir: pkgDir,
    extraIncludes,
    jobConfig: { profileId: p.id, totalFrames, fps, captureMode: p.captureMode },
  });
  const nbDir = path.join(absOut, "kernel");
  fs.mkdirSync(nbDir, { recursive: true });
  const nbName = slug.split("/")[1] || "ev-gpu-v4-production-bench";
  const nb = {
    cells: [{ cell_type: "code", execution_count: null, metadata: {}, outputs: [], source: buildV4NotebookSource({ projectRelHtml, profileId: p.id, totalFrames, fps }) }],
    metadata: {
      kernelspec: { display_name: "Python 3", language: "python", name: "python3" },
      language_info: { name: "python", version: "3.10.0" },
    },
    nbformat: 4,
    nbformat_minor: 4,
  };
  const meta = {
    id: slug,
    title: nbName,
    code_file: `${nbName}.ipynb`,
    language: "python",
    kernel_type: "notebook",
    is_private: true,
    enable_gpu: true,
    enable_tpu: false,
    enable_internet: true,
    keywords: [],
    dataset_sources: [datasetRef],
    kernel_sources: [],
    competition_sources: [],
    model_sources: [],
    machine_shape: "NvidiaTeslaT4",
  };
  fs.writeFileSync(path.join(nbDir, `${nbName}.ipynb`), JSON.stringify(nb, null, 2));
  fs.writeFileSync(path.join(nbDir, "kernel-metadata.json"), JSON.stringify(meta, null, 2));

  const workerPlanSingle = recommendWorkerPlan({ profile: p, gpus: 1, dualGpuIsolated: false });
  const workerPlanDual = recommendWorkerPlan({ profile: p, gpus: 2, dualGpuIsolated: true });
  return {
    ok: true,
    mode: "dry-run",
    profile: p,
    package: pkg,
    kernelDir: nbDir,
    notebookPath: path.join(nbDir, `${nbName}.ipynb`),
    metadataPath: path.join(nbDir, "kernel-metadata.json"),
    workerPlans: { singleGpuFallback: workerPlanSingle, dualGpuIfVerified: workerPlanDual },
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const get = (f, d = null) => { const i = args.indexOf(f); return i >= 0 && i + 1 < args.length ? args[i + 1] : d; };
  const has = (f) => args.includes(f);
  const mode = get("--mode", "dry-run");
  if (mode === "dry-run") {
    const project = get("--project", "projects/jet-engine-hindi");
    const html = get("--html", `${project.replace(/\/$/, "")}/index.html`);
    const out = get("--out", "projects/jet-engine-v3-benchmark/v4_dry_run");
    const profile = get("--profile", "gpu-cinematic");
    const extraRaw = get("--extra", "projects/asml-euv-hindi/screens.js");
    const frames = Number(get("--frames", 120));
    const res = prepareV4Bundle({
      projectDir: project,
      projectRelHtml: html,
      outDir: out,
      profile,
      totalFrames: frames,
      extraIncludes: extraRaw ? extraRaw.split(",").map((s) => s.trim()).filter(Boolean) : [],
    });
    console.log(JSON.stringify(res, null, 2));
  } else if (mode === "submit") {
    if (!has("--confirm-kaggle-submit")) {
      console.error("REFUSED: --mode submit requires explicit --confirm-kaggle-submit flag.");
      process.exit(2);
    }
    const dir = get("--kernel-dir");
    if (!dir) { console.error("Missing --kernel-dir"); process.exit(1); }
    console.log(pushKernel({ dir, accelerator: "NvidiaTeslaT4" }));
  } else if (mode === "status") {
    const slug = get("--slug");
    if (!slug) { console.error("Missing --slug"); process.exit(1); }
    console.log(getKernelStatus(slug));
  } else if (mode === "collect") {
    const slug = get("--slug");
    const out = get("--out");
    const expected = Number(get("--expected", 0));
    if (!slug || !out) { console.error("Missing --slug or --out"); process.exit(1); }
    console.log(downloadKernelOutput(slug, out));
    if (expected > 0) {
      const val = validateFrameSequence(path.join(out, "frames"), expected);
      console.log(JSON.stringify({ validation: val }, null, 2));
      const audio = get("--audio");
      const outMp4 = get("--out-mp4");
      if (val.ok && outMp4) {
        console.log(JSON.stringify(mergeFramesToMp4({ framesDir: path.join(out, "frames"), audioPath: audio, outMp4 }), null, 2));
      }
    }
  } else {
    console.error(`Unknown mode: ${mode}. Expected: dry-run | submit | status | collect`);
    process.exit(1);
  }
}
