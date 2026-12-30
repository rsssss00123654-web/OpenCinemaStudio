#!/usr/bin/env python3
"""Offline unit tests for core/audio/elevenlabs_tts.py (zero network, zero real keys)."""

import base64
import io
import json
import math
import os
import struct
import sys
import tempfile
import unittest
import wave
from unittest.mock import patch

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import elevenlabs_tts as el


def make_wav_bytes(duration: float = 1.0, rate: int = 24000) -> bytes:
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(rate)
        n = int(duration * rate)
        wf.writeframes(struct.pack(f"<{n}h", *[int(0.18 * 32767 * math.sin(2 * math.pi * 240 * i / rate)) for i in range(n)]))
    return buf.getvalue()


class ElevenLabsTTSTests(unittest.TestCase):
    def test_key_file_loading_and_redaction(self):
        fake_key = ("sk_" + "test_0123456789abcdef0123456789")
        with tempfile.TemporaryDirectory() as tmp:
            kf = os.path.join(tmp, "elevenlabs.key")
            with open(kf, "w", encoding="utf-8") as f:
                f.write(fake_key + "\n")
            with patch.dict(os.environ, {}, clear=True):
                self.assertEqual(el.get_api_key(key_file=kf), fake_key)
            scrubbed = el.redact_secrets(f"xi-api-key: {fake_key}", key_file=kf)
            self.assertNotIn(fake_key, scrubbed)
            self.assertIn("[REDACTED]", scrubbed)

    def test_alignment_to_words_strips_v4_tags(self):
        chars = list("[calm] Hello नमस्ते")
        starts = [round(i * 0.05, 3) for i in range(len(chars))]
        ends = [round((i + 1) * 0.05, 3) for i in range(len(chars))]
        words = el.alignment_to_words({"characters": chars, "character_start_times_seconds": starts, "character_end_times_seconds": ends})
        self.assertEqual([w["text"] for w in words], ["Hello", "नमस्ते"])

    def test_rate_limit_retry_and_bundle_cache(self):
        wav = make_wav_bytes(1.1)
        calls = []

        def fake_http(method, url, *, api_key, body=None, accept="application/json", timeout=90.0):
            calls.append((method, url))
            if "/user/subscription" in url:
                return 200, {}, json.dumps({"tier": "free", "status": "active", "character_count": 100, "character_limit": 10000}).encode()
            if len([c for c in calls if "/text-to-speech/" in c[1]]) == 1:
                return 429, {"retry-after": "12"}, b'{"detail":"rate limited"}'
            payload = {
                "audio_base64": base64.b64encode(wav).decode(),
                "alignment": {
                    "characters": list("नमस्ते AI"),
                    "character_start_times_seconds": [0.0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8],
                    "character_end_times_seconds": [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9],
                },
            }
            return 200, {"character-cost": "9", "request-id": "req_123"}, json.dumps(payload).encode()

        sleeps = []
        cfg = el.ElevenLabsConfig(model_id="eleven_v4", voice_id="voice_test", language_code="hi", min_interval_sec=0.0, max_retries=2)
        with tempfile.TemporaryDirectory() as tmp:
            res = el.export_audio_bundle(
                "नमस्ते AI",
                config=cfg,
                out_raw_mp3=os.path.join(tmp, "raw.mp3"),
                out_raw_wav=os.path.join(tmp, "raw.wav"),
                out_master_wav=os.path.join(tmp, "master.wav"),
                out_master_mp3=os.path.join(tmp, "master.mp3"),
                out_json=os.path.join(tmp, "captions.json"),
                out_srt=os.path.join(tmp, "captions.srt"),
                out_receipt=os.path.join(tmp, "receipt.json"),
                api_key=("sk_" + "dummy_key_0000000000000000"),
                http_fn=fake_http,
                sleep_fn=sleeps.append,
            )
            self.assertFalse(res["cached"])
            self.assertEqual(res["attempts"], 2)
            self.assertEqual(sleeps, [12.0])
            self.assertEqual(res["usage"]["remaining_credits"], 9900)
            self.assertEqual(res["model_id"], "eleven_v4")
            self.assertGreaterEqual(len(res["cues"]), 1)

            # Reuse cached audio -> zero new TTS calls
            tts_before = len([c for c in calls if "/text-to-speech/" in c[1]])
            res2 = el.export_audio_bundle(
                "नमस्ते AI",
                config=cfg,
                out_raw_mp3=os.path.join(tmp, "raw.mp3"),
                out_receipt=os.path.join(tmp, "receipt.json"),
                api_key=("sk_" + "dummy_key_0000000000000000"),
                http_fn=fake_http,
                sleep_fn=sleeps.append,
            )
            self.assertTrue(res2["cached"])
            self.assertEqual(len([c for c in calls if "/text-to-speech/" in c[1]]), tts_before)

    def test_voice_first_timeline_no_acceleration(self):
        wav = make_wav_bytes(0.8)
        cfg = el.ElevenLabsConfig(model_id="eleven_v4", voice_id="voice_test")
        calls = []

        def stub_synth(*, text, config):
            calls.append(text)
            return {"audio_bytes": wav, "words": [], "character_cost": len(text)}

        with tempfile.TemporaryDirectory() as tmp:
            res = el.build_voice_first_timeline(
                [{"scene": 1, "text": "पहली लाइन।"}, {"scene": 2, "text": "दूसरी लाइन।"}],
                out_wav=os.path.join(tmp, "voice.wav"),
                config=cfg,
                cache_dir=os.path.join(tmp, "cache"),
                lead_in_sec=0.1,
                gap_sec=0.3,
                tail_pad_sec=0.4,
                out_timeline=os.path.join(tmp, "timeline.json"),
                out_srt=os.path.join(tmp, "captions.srt"),
                synth_fn=stub_synth,
            )
            self.assertEqual(len(calls), 2)
            self.assertFalse(res["speech_acceleration"])
            self.assertTrue(all(s["atempo"] == 1.0 for s in res["scenes"]))
            self.assertAlmostEqual(res["duration"], 0.1 + 0.8 + 0.3 + 0.8 + 0.4, delta=0.08)


if __name__ == "__main__":
    unittest.main()
