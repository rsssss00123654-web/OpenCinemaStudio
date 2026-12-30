#!/usr/bin/env python3
"""Offline unit tests for core/audio/gemini_tts.py (no API key or network needed)."""

import io
import json
import math
import os
import struct
import subprocess
import sys
import tempfile
import unittest
import wave
from types import SimpleNamespace
from unittest.mock import patch

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gemini_tts as gt


def make_test_wav(duration_sec: float = 1.2, sample_rate: int = 24000) -> bytes:
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        n = int(duration_sec * sample_rate)
        samples = [int(0.2 * 32767 * math.sin(2 * math.pi * 220 * i / sample_rate)) for i in range(n)]
        wf.writeframes(struct.pack(f"<{n}h", *samples))
    return buf.getvalue()


class FakeRateLimitError(RuntimeError):
    def __init__(self, msg: str, code: int = 429, details: dict | None = None, headers: dict | None = None):
        super().__init__(msg)
        self.code = code
        self.status = "RESOURCE_EXHAUSTED" if code == 429 else "INVALID_ARGUMENT"
        self.details = details
        self.response = SimpleNamespace(headers=headers or {})


class FakeModels:
    def __init__(self, audio_bytes: bytes, mime_type: str = "audio/wav", fail_queue: list[Exception] | None = None):
        self.audio_bytes = audio_bytes
        self.mime_type = mime_type
        self.fail_queue = list(fail_queue or [])
        self.calls = []

    def generate_content(self, *, model, contents, config):
        self.calls.append((model, contents, config))
        if self.fail_queue:
            raise self.fail_queue.pop(0)
        return SimpleNamespace(
            response_id="resp_test_123",
            model_version="gemini-3.8-flash-tts",
            candidates=[
                SimpleNamespace(
                    finish_reason="STOP",
                    content=SimpleNamespace(
                        parts=[
                            SimpleNamespace(
                                inline_data=SimpleNamespace(data=self.audio_bytes, mime_type=self.mime_type)
                            )
                        ]
                    ),
                )
            ],
            usage_metadata=SimpleNamespace(
                prompt_token_count=28,
                candidates_token_count=412,
                thoughts_token_count=0,
                cached_content_token_count=0,
                tool_use_prompt_token_count=0,
                total_token_count=440,
                service_tier=None,
                traffic_type=None,
                prompt_tokens_details=[SimpleNamespace(modality="TEXT", token_count=28)],
                candidates_tokens_details=[SimpleNamespace(modality="AUDIO", token_count=412)],
            ),
        )


class FakeClock:
    def __init__(self, start: float = 0.0):
        self.t = start
        self.sleeps: list[float] = []

    def now(self) -> float:
        return self.t

    def sleep(self, sec: float) -> None:
        self.sleeps.append(round(sec, 3))
        self.t += sec


class GeminiTTSTests(unittest.TestCase):
    def test_defaults_and_style_separation(self):
        cfg = gt.GeminiTTSConfig()
        self.assertEqual(cfg.model, "gemini-3.8-flash-tts")
        self.assertEqual(cfg.voice, "Fola")
        self.assertEqual(cfg.temperature, 1.0)
        self.assertEqual(cfg.api_version, "v1beta")
        self.assertEqual(cfg.max_rpm, 3)
        self.assertEqual(cfg.min_interval_sec, 22.0)

        preview = gt.serialize_request_preview(
            text="ये है OpenAI Codex.",
            style="Warm, confident documentary narration.",
            config=cfg,
        )
        part = preview["contents"]["parts"][0]
        self.assertEqual(part["text"], "ये है OpenAI Codex.")
        self.assertNotIn("Warm", part["text"])
        self.assertEqual(part["speechMetadata"]["style"], "Warm, confident documentary narration.")
        self.assertEqual(preview["config"]["responseModalities"], ["AUDIO"])
        self.assertEqual(preview["config"]["temperature"], 1.0)
        self.assertEqual(
            preview["config"]["speechConfig"]["voiceConfig"]["prebuiltVoiceConfig"]["voiceName"],
            "Fola",
        )
        self.assertNotIn("systemInstruction", preview["config"])
        self.assertEqual(preview["rate_limit"]["max_rpm"], 3)
        self.assertEqual(preview["rate_limit"]["min_interval_sec"], 22.0)

    def test_wav_not_double_wrapped_and_pcm_wrapped(self):
        wav_bytes = make_test_wav(0.5, 24000)
        out_wav, kind = gt.ensure_wav_bytes(wav_bytes, "audio/wav")
        self.assertEqual(kind, "wav")
        self.assertEqual(out_wav, wav_bytes)

        pcm_only = wav_bytes[44:]
        wrapped, kind2 = gt.ensure_wav_bytes(pcm_only, "audio/L16;codec=pcm;rate=24000")
        self.assertEqual(kind2, "pcm_wrapped_wav")
        self.assertTrue(gt.is_riff_wav(wrapped))
        self.assertEqual(gt.parse_pcm_rate("audio/L16;codec=pcm;rate=16000"), 16000)

    def test_key_file_loading_precedence_and_redaction(self):
        fake_file_key = ("AIz" + "aSyFILEKEYSECRET0000111122223333")
        fake_env_key = ("AIz" + "aSyENVKEYSECRET4444555566667777")
        with tempfile.TemporaryDirectory() as tmp:
            kf = os.path.join(tmp, "gemini.key")
            with open(kf, "w", encoding="utf-8") as f:
                f.write(f"# comment\n{fake_file_key}\n")

            # Loads from key file when env var is unset
            with patch.dict(os.environ, {}, clear=True):
                self.assertEqual(gt.get_api_key(key_file=kf), fake_file_key)

            # Env var takes precedence over key file
            with patch.dict(os.environ, {"GEMINI_API_KEY": fake_env_key}, clear=True):
                self.assertEqual(gt.get_api_key(key_file=kf), fake_env_key)

            # Missing both env and file raises clear error mentioning key path
            missing_kf = os.path.join(tmp, "missing.key")
            with patch.dict(os.environ, {}, clear=True):
                with self.assertRaises(gt.GeminiTTSError) as ctx:
                    gt.get_api_key(key_file=missing_kf)
                self.assertIn("GEMINI_API_KEY", str(ctx.exception))
                self.assertIn("missing.key", str(ctx.exception))

            # Redaction scrubs both key-file contents and AIza patterns
            scrubbed = gt.redact_secrets(f"Failed auth key={fake_file_key}", key_file=kf)
            self.assertNotIn(fake_file_key, scrubbed)
            self.assertIn("[REDACTED]", scrubbed)

    def test_rate_limiter_enforces_22s_interval_and_3_rpm(self):
        clock = FakeClock(0.0)
        lim = gt.RateLimiter(max_rpm=3, min_interval_sec=22.0, time_fn=clock.now, sleep_fn=clock.sleep)

        # Call 1 at t=0
        self.assertEqual(lim.wait_turn(), 0.0)
        # Call 2 immediately -> must sleep 22s (t=22)
        self.assertEqual(lim.wait_turn(), 22.0)
        # Call 3 immediately -> must sleep 22s (t=44)
        self.assertEqual(lim.wait_turn(), 22.0)
        # Call 4 immediately -> min_interval would be 22s (t=66), window also resets at t=60
        self.assertEqual(lim.wait_turn(), 22.0)
        self.assertEqual(clock.sleeps, [22.0, 22.0, 22.0])

        # Also test RPM window binds when min_interval is shorter
        clock2 = FakeClock(0.0)
        lim2 = gt.RateLimiter(max_rpm=3, min_interval_sec=5.0, time_fn=clock2.now, sleep_fn=clock2.sleep)
        self.assertEqual(lim2.wait_turn(), 0.0)   # t=0
        self.assertEqual(lim2.wait_turn(), 5.0)   # t=5
        self.assertEqual(lim2.wait_turn(), 5.0)   # t=10
        self.assertEqual(lim2.wait_turn(), 50.0)  # waits until t=60 for 3 RPM window!

    def test_retry_info_parsing_and_bounded_retries(self):
        # Google RPC RetryInfo dict
        e_rpc = FakeRateLimitError(
            "429 Too Many Requests",
            code=429,
            details={"error": {"details": [{"@type": "type.googleapis.com/google.rpc.RetryInfo", "retryDelay": "42s"}]}},
        )
        self.assertEqual(gt.parse_retry_after_seconds(e_rpc), 42.0)

        # Text fallback
        e_txt = FakeRateLimitError("RESOURCE_EXHAUSTED. Please retry in 31.5s.", code=429)
        self.assertEqual(gt.parse_retry_after_seconds(e_txt), 31.5)

        # Header fallback
        e_hdr = FakeRateLimitError("Too many requests", code=429, headers={"Retry-After": "28"})
        self.assertEqual(gt.parse_retry_after_seconds(e_hdr), 28.0)

        # Bounded retry succeeds on attempt 2 honoring RetryInfo delay
        wav_bytes = make_test_wav(0.5, 24000)
        clock = FakeClock(0.0)
        lim = gt.RateLimiter(max_rpm=3, min_interval_sec=22.0, time_fn=clock.now, sleep_fn=clock.sleep)
        fake_models = FakeModels(wav_bytes, fail_queue=[e_rpc])
        fake_client = SimpleNamespace(models=fake_models)
        res = gt.synthesize_speech(
            "नमस्ते",
            style="Warm.",
            config=gt.GeminiTTSConfig(max_retries=2),
            client=fake_client,
            rate_limiter=lim,
            sleep_fn=clock.sleep,
        )
        self.assertEqual(res["attempts"], 2)
        self.assertEqual(res["retry_waits_sec"], [42.0])
        self.assertEqual(len(fake_models.calls), 2)

        # Non-retryable HTTP 400 fails immediately (1 attempt)
        bad_models = FakeModels(wav_bytes, fail_queue=[FakeRateLimitError("INVALID_ARGUMENT", code=400)])
        with self.assertRaises(gt.GeminiTTSError) as ctx:
            gt.synthesize_speech(
                "bad",
                config=gt.GeminiTTSConfig(max_retries=3),
                client=SimpleNamespace(models=bad_models),
                rate_limiter=gt.RateLimiter(time_fn=FakeClock().now, sleep_fn=FakeClock().sleep),
                sleep_fn=FakeClock().sleep,
            )
        self.assertIn("after 1 attempt(s)", str(ctx.exception))
        self.assertEqual(len(bad_models.calls), 1)

        # Exhausting retries stops cleanly
        always_429 = FakeModels(wav_bytes, fail_queue=[e_txt, e_txt, e_txt])
        c3 = FakeClock(0.0)
        with self.assertRaises(gt.GeminiTTSError) as ctx2:
            gt.synthesize_speech(
                "rate limited",
                config=gt.GeminiTTSConfig(max_retries=2),
                client=SimpleNamespace(models=always_429),
                rate_limiter=gt.RateLimiter(time_fn=c3.now, sleep_fn=c3.sleep),
                sleep_fn=c3.sleep,
            )
        self.assertIn("after 3 attempt(s)", str(ctx2.exception))
        self.assertEqual(len(always_429.calls), 3)

    def test_export_bundle_raw_mastered_and_cache_reuse(self):
        wav_bytes = make_test_wav(1.5, 24000)
        fake_models = FakeModels(wav_bytes, "audio/wav")
        fake_client = SimpleNamespace(models=fake_models)
        with tempfile.TemporaryDirectory() as tmp:
            raw_wav = os.path.join(tmp, "raw.wav")
            raw_mp3 = os.path.join(tmp, "raw.mp3")
            mst_wav = os.path.join(tmp, "master.wav")
            mst_mp3 = os.path.join(tmp, "master.mp3")
            out_json = os.path.join(tmp, "captions.json")
            out_srt = os.path.join(tmp, "captions.srt")
            receipt = os.path.join(tmp, "receipt.json")

            payload = gt.export_audio_bundle(
                text="सोचो, आप सिर्फ बताओ कि क्या बनाना है।",
                style="Natural conversational Indian Hindi.",
                out_raw_wav=raw_wav,
                out_raw_mp3=raw_mp3,
                out_master_wav=mst_wav,
                out_master_mp3=mst_mp3,
                out_json=out_json,
                out_srt=out_srt,
                out_receipt=receipt,
                client=fake_client,
            )

            self.assertFalse(payload["cached"])
            self.assertEqual(payload["model"], "gemini-3.8-flash-tts")
            self.assertEqual(payload["voice"], "Fola")
            self.assertEqual(payload["usage"]["total_token_count"], 440)
            self.assertEqual(payload["container_handling"], "wav")
            self.assertEqual(payload["mastering"]["mode"], "two_pass_linear")
            self.assertEqual(payload["master_audio"]["sample_rate"], 48000)
            self.assertEqual(payload["master_audio"]["channels"], 2)
            for p in (raw_wav, raw_mp3, mst_wav, mst_mp3, out_json, receipt):
                self.assertTrue(os.path.exists(p) and os.path.getsize(p) > 500, f"Missing/empty: {p}")
            self.assertTrue(os.path.exists(out_srt) and os.path.getsize(out_srt) > 40, f"Missing/empty: {out_srt}")
            self.assertEqual(gt.strip_inline_tts_tags("A <short pause> B <breath>"), "A B")

            with open(raw_wav, "rb") as f:
                self.assertEqual(f.read(), wav_bytes)

            # Same request reuses cached audio with zero new API calls
            reused = gt.export_audio_bundle(
                text="सोचो, आप सिर्फ बताओ कि क्या बनाना है।",
                style="Natural conversational Indian Hindi.",
                out_raw_wav=raw_wav,
                out_receipt=receipt,
                client=fake_client,
            )
            self.assertTrue(reused["cached"])
            self.assertEqual(len(fake_models.calls), 1)

            # Different request refuses accidental overwrite without --overwrite
            with self.assertRaises(gt.GeminiTTSError):
                gt.export_audio_bundle(
                    text="different narration",
                    out_raw_wav=raw_wav,
                    out_receipt=receipt,
                    client=fake_client,
                )

            with open(receipt, "r", encoding="utf-8") as rf:
                raw_receipt = rf.read()
            self.assertNotIn("AIza", raw_receipt)
            self.assertEqual(json.loads(raw_receipt)["usage"]["candidates_token_count"], 412)

    def test_voice_first_timeline_and_interrupt_resume(self):
        wav_a = make_test_wav(1.2, 24000)
        wav_b = make_test_wav(1.8, 24000)
        wav_c = make_test_wav(1.0, 24000)
        calls = []

        def flaky_synth(*, text, style, config):
            calls.append(text)
            if len(calls) == 2:
                raise gt.GeminiTTSError("simulated interruption on line 2")
            return {"wav_bytes": wav_a, "usage": {"prompt_token_count": 10, "candidates_token_count": 50, "total_token_count": 60}}

        lines = [
            {"scene": 1, "text": "सोचो, आप सिर्फ बताओ क्या बनाना है।"},
            {"scene": 2, "text": "ये है OpenAI Codex, एक AI coding agent."},
            {"scene": 3, "text": "कंट्रोल हमेशा आपके हाथ में रहेगा।"},
        ]

        with tempfile.TemporaryDirectory() as tmp:
            cache_dir = os.path.join(tmp, "cache")
            out_wav = os.path.join(tmp, "voice.wav")
            out_tl = os.path.join(tmp, "timeline.json")
            out_json = os.path.join(tmp, "captions.json")
            out_srt = os.path.join(tmp, "captions.srt")

            # Run 1: crashes on line 2 after caching line 1
            with self.assertRaises(gt.GeminiTTSError):
                gt.build_voice_first_timeline(
                    lines,
                    out_wav=out_wav,
                    cache_dir=cache_dir,
                    out_timeline=out_tl,
                    out_json=out_json,
                    out_srt=out_srt,
                    synth_fn=flaky_synth,
                )
            self.assertEqual(len(calls), 2)

            # Run 2: resumes — line 1 is served from cache; only lines 2 & 3 call synth_fn
            resumed_calls = []

            def resumed_synth(*, text, style, config):
                resumed_calls.append(text)
                wav = wav_b if "Codex" in text else wav_c
                return {"wav_bytes": wav, "usage": {"prompt_token_count": 12, "candidates_token_count": 60, "total_token_count": 72}}

            res = gt.build_voice_first_timeline(
                lines,
                out_wav=out_wav,
                cache_dir=cache_dir,
                lead_in_sec=0.15,
                gap_sec=0.40,
                tail_pad_sec=0.50,
                out_timeline=out_tl,
                out_json=out_json,
                out_srt=out_srt,
                synth_fn=resumed_synth,
            )
            self.assertEqual(len(resumed_calls), 2)
            self.assertEqual(res["cache_hits"], 1)
            self.assertEqual(res["api_calls"], 2)
            self.assertFalse(res["speech_acceleration"])
            # All scenes keep atempo == 1.0 (zero speech acceleration)
            self.assertTrue(all(s["atempo"] == 1.0 for s in res["scenes"]))
            # Total duration ~= 0.15 + 1.2 + 0.40 + 1.8 + 0.40 + 1.0 + 0.50 = 5.45s
            self.assertAlmostEqual(res["duration"], 5.45, delta=0.08)
            self.assertTrue(os.path.exists(out_tl) and os.path.exists(out_srt) and os.path.exists(out_wav))
            # Usage counts only uncached calls (lines 2 & 3)
            self.assertEqual(res["usage"]["total_token_count"], 144)

    def test_cli_dry_run(self):
        proc = subprocess.run(
            [
                sys.executable,
                os.path.join(os.path.dirname(os.path.abspath(__file__)), "gemini_tts.py"),
                "--text", "Hello world.",
                "--style", "Warm narrator.",
                "--dry-run",
            ],
            capture_output=True,
            text=True,
            check=True,
        )
        data = json.loads(proc.stdout)
        self.assertTrue(data["ok"])
        self.assertTrue(data["dry_run"])
        self.assertEqual(data["request"]["api_version"], "v1beta")
        self.assertEqual(data["request"]["model"], "gemini-3.8-flash-tts")
        self.assertEqual(data["request"]["contents"]["parts"][0]["text"], "Hello world.")
        self.assertEqual(data["request"]["contents"]["parts"][0]["speechMetadata"]["style"], "Warm narrator.")
        self.assertEqual(data["request"]["rate_limit"]["max_rpm"], 3)
        self.assertEqual(data["request"]["rate_limit"]["min_interval_sec"], 22.0)


if __name__ == "__main__":
    unittest.main()
