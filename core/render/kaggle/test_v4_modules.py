import importlib.util
import json
import sys
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent


def load_mod(name: str, filename: str):
    spec = importlib.util.spec_from_file_location(name, HERE / filename)
    mod = importlib.util.module_from_spec(spec)
    assert spec and spec.loader
    sys.modules[name] = mod
    spec.loader.exec_module(mod)
    return mod


icd = load_mod("nvidia_icd_bootstrap", "nvidia-icd-bootstrap.py")
cap = load_mod("capture_pipeline", "capture-pipeline.py")
pool = load_mod("adaptive_pool", "adaptive-pool.py")


class TestV4NvidiaBootstrap(unittest.TestCase):
    def test_write_icd_descriptors_in_tempdir(self):
        with tempfile.TemporaryDirectory() as td:
            p = Path(td)
            res = icd.write_nvidia_icd_descriptors(
                vk_paths=(str(p / "etc/nvidia_icd.json"), str(p / "share/nvidia_icd.json")),
                egl_path=str(p / "egl/10_nvidia.json"),
                glx_lib="/fake/libGLX_nvidia.so.0",
                egl_lib="/fake/libEGL_nvidia.so.0",
                verify_symbols=False,
            )
            self.assertTrue(res["ok"])
            self.assertEqual(len(res["written"]), 3)
            vk = json.loads((p / "etc/nvidia_icd.json").read_text())
            self.assertEqual(vk["ICD"]["library_path"], "/fake/libGLX_nvidia.so.0")
            egl = json.loads((p / "egl/10_nvidia.json").read_text())
            self.assertEqual(egl["ICD"]["library_path"], "/fake/libEGL_nvidia.so.0")

    def test_parse_nvidia_smi_and_mesa_list(self):
        smi = (
            "0, Tesla T4, 00000000:00:04.0, GPU-aaaa, 580.178.04, 15360, 263, 22\n"
            "1, Tesla T4, 00000000:00:05.0, GPU-bbbb, 580.178.04, 15360, 1, 0\n"
        )
        gpus = icd.parse_nvidia_smi_gpus(smi)
        self.assertEqual(len(gpus), 2)
        self.assertEqual(gpus[1]["pci_bus_id"], "00000000:00:05.0")

        ml = (
            '  GPU 0: 10de:1eb8 "Tesla T4" discrete GPU 0000:00:04.0\n'
            '  GPU 1: 10de:1eb8 "Tesla T4" discrete GPU 0000:00:05.0\n'
        )
        parsed = icd.parse_mesa_device_select_list(ml)
        self.assertEqual(len(parsed), 2)
        self.assertEqual(parsed[1]["pci_bus_id"], "0000:00:05.0")

    def test_isolation_env_strategies_and_hardware_gate(self):
        gpus = [
            {"index": 0, "pci_bus_id": "00000000:00:04.0", "uuid": "GPU-0000"},
            {"index": 1, "pci_bus_id": "00000000:00:05.0", "uuid": "GPU-1111"},
        ]
        env1, _ = icd.build_gpu_isolation_env(1, gpus, base_env={}, strategy="pci_mesa_select")
        self.assertEqual(env1["MESA_VK_DEVICE_SELECT"], "pci-0000:00:05.0")
        self.assertEqual(env1["VK_INSTANCE_LAYERS"], "VK_LAYER_MESA_device_select")

        self.assertFalse(icd.is_hardware_webgl({"ok": True, "vendor": "Google", "renderer": "SwiftShader", "isSoftware": True}))
        self.assertTrue(icd.is_hardware_webgl({"ok": True, "vendor": "Google Inc. (NVIDIA)", "renderer": "ANGLE (NVIDIA Tesla T4)", "isSoftware": False}))

    def test_verify_dual_gpu_isolation_honest(self):
        # Earlier 120f shared-GPU telemetry must return FALSE!
        shared = [[{"index": 0, "mem_used_mb": 6, "util_pct": 1}, {"index": 1, "mem_used_mb": 513, "util_pct": 13}]]
        self.assertFalse(icd.verify_dual_gpu_isolation(shared)["bothGpusVerified"])

        # True simultaneous dual-GPU telemetry returns TRUE
        both = [[{"index": 0, "mem_used_mb": 260, "util_pct": 18}, {"index": 1, "mem_used_mb": 255, "util_pct": 19}]]
        self.assertTrue(icd.verify_dual_gpu_isolation(both, pmon_gpu_ids=[0, 1])["bothGpusVerified"])


class TestV4CapturePipeline(unittest.TestCase):
    def test_async_frame_writer_and_ffmpeg_probe(self):
        with tempfile.TemporaryDirectory() as td:
            wr = cap.AsyncFrameWriter(max_workers=2)
            for i in range(10):
                wr.submit(Path(td) / f"f_{i:05d}.jpg", b"JPEG" + bytes([i]) * 20)
            errs = wr.finish()
            self.assertEqual(errs, [])
            self.assertEqual(len(list(Path(td).glob("f_*.jpg"))), 10)
        nv = cap.probe_ffmpeg_nvenc()
        self.assertIn("h264_nvenc", nv)


class TestV4AdaptivePool(unittest.TestCase):
    def test_matrix_filtering_and_optimal_selection(self):
        plan_single = pool.filter_feasible_matrix(available_gpus=2, dual_gpu_isolated=False, host_ram_gb=16.0)
        by_key = {(x["gpus"], x["workers"]): x for x in plan_single}
        self.assertTrue(by_key[(1, 2)]["run"])
        self.assertFalse(by_key[(2, 2)]["run"])

        plan_dual = pool.filter_feasible_matrix(available_gpus=2, dual_gpu_isolated=True, host_ram_gb=16.0)
        by_key2 = {(x["gpus"], x["workers"]): x for x in plan_dual}
        self.assertTrue(by_key2[(2, 4)]["run"])

        best = pool.select_optimal_worker_config([
            {"ok": True, "gpus": 1, "workers": 2, "steadyFps": 25.9, "fpsWithStartup": 14.1, "peakRamPct": 40, "peakVramPct": 5},
            {"ok": True, "gpus": 2, "workers": 4, "steadyFps": 44.0, "fpsWithStartup": 28.0, "peakRamPct": 55, "peakVramPct": 10, "bothGpusVerified": True},
            {"ok": True, "gpus": 2, "workers": 8, "steadyFps": 60.0, "fpsWithStartup": 30.0, "peakRamPct": 95, "peakVramPct": 15},
        ])
        self.assertEqual(best["workers"], 4)
        self.assertTrue(best["dualGpuVerified"])

    def test_checkpoint_resume_and_failed_chunk_retry(self):
        with tempfile.TemporaryDirectory() as td:
            ckpt = Path(td) / "ckpt.json"
            # Pre-seed chunk 0 as already completed (resume simulation)
            ckpt.write_text(json.dumps({
                "totalFrames": 20,
                "completed": {"chunk_0000_0_10": {"id": "chunk_0000_0_10", "start": 0, "end": 10, "frames": 10}},
                "failed": {},
            }))
            attempts = {}

            def fake_worker(wid, gpu, ch, out_dir):
                key = ch["id"]
                attempts[key] = attempts.get(key, 0) + 1
                if key == "chunk_0001_10_20" and attempts[key] == 1:
                    raise RuntimeError("transient worker crash")
                for f in range(ch["start"], ch["end"]):
                    (out_dir / f"f_{f:05d}.jpg").write_bytes(b"ok")
                return {"frames": ch["end"] - ch["start"], "renderSec": 0.05, "captureSec": 0.1}

            res = pool.run_adaptive_pool(20, 10, 2, [0, 1], fake_worker, td, checkpoint_path=ckpt, max_retries=2)
            self.assertTrue(res["ok"])
            self.assertEqual(res["completedFrames"], 20)
            self.assertEqual(res["retries"], 1)
            self.assertNotIn("chunk_0000_0_10", attempts)  # resumed without re-rendering!
            self.assertEqual(len(list(Path(td).glob("f_0001*.jpg"))), 10)


if __name__ == "__main__":
    unittest.main()
