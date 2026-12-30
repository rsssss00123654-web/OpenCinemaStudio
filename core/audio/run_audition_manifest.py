#!/usr/bin/env python3
"""
explainer-video · core/audio/run_audition_manifest.py
Executes a strictly budgeted ElevenLabs audition manifest (default cap: 277 chars),
exports separate raw MP3, mastered WAV/MP3, word-level alignments, and a secret-free receipt.
Caches every clip on disk so re-runs never consume duplicate credits.
"""
from __future__ import annotations

import argparse
import base64
import datetime as dt
import json
import os
import subprocess
import sys
import time
import urllib.parse
from pathlib import Path

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import elevenlabs_tts as el  # noqa: E402
import gemini_tts as shared  # noqa: E402


def probe_duration(path: str) -> float:
    out = subprocess.check_output([
        "ffprobe", "-v", "error", "-show_entries", "format=duration",
        "-of", "default=noprint_wrappers=1:nokey=1", path,
    ], text=True).strip()
    return round(float(out), 3) if out else 0.0


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--manifest", required=True)
    ap.add_argument("--out-dir", required=True)
    ap.add_argument("--max-chars", type=int, default=277)
    ap.add_argument("--output-format", default="mp3_44100_128")
    ap.add_argument("--min-interval", type=float, default=2.0)
    args = ap.parse_args()

    manifest = json.loads(Path(args.manifest).read_text(encoding="utf-8"))
    reqs = manifest.get("requests", [])
    total_chars = sum(len(el.strip_inline_v4_tags(r["payload"]["text"])) for r in reqs)
    total_raw_chars = sum(len(r["payload"]["text"]) for r in reqs)
    if total_chars > args.max_chars:
        raise SystemExit(f"ABORT: spoken chars ({total_chars}) exceed approved cap ({args.max_chars}).")

    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    secret = el.get_api_key()
    kf = el.resolve_key_file()

    receipt_clips = []
    actual_cost_total = 0
    last_call_ts = 0.0

    for item in reqs:
        cid = item["id"]
        vid = item["voice_id"]
        raw_mp3 = out_dir / f"{cid}.mp3"
        raw_wav = out_dir / f"{cid}_raw.wav"
        master_wav = out_dir / f"{cid}_master.wav"
        master_mp3 = out_dir / f"{cid}_master.mp3"
        align_json = out_dir / f"{cid}_alignment.json"
        payload = dict(item["payload"])

        if raw_mp3.exists() and raw_mp3.stat().st_size > 1000 and align_json.exists():
            print(f"[CACHE] {cid} already exists, skipping API call.")
            cached = json.loads(align_json.read_text(encoding="utf-8"))
            receipt_clips.append({
                "id": cid, "voice": item.get("voice_name"), "voice_id": vid,
                "emotion": item.get("emotion"), "cached": True,
                "duration_sec": probe_duration(str(raw_mp3)),
                "raw_mp3": str(raw_mp3), "master_mp3": str(master_mp3),
                "word_count": len(cached.get("words", [])),
                "character_cost": cached.get("character_cost", 0),
            })
            actual_cost_total += int(cached.get("character_cost", 0))
            continue

        elapsed = time.monotonic() - last_call_ts
        if last_call_ts > 0 and elapsed < args.min_interval:
            time.sleep(args.min_interval - elapsed)

        qs = urllib.parse.urlencode({"output_format": args.output_format})
        voice_enc = urllib.parse.quote(vid.strip(), safe="")
        url = f"{el.API_BASE}/text-to-speech/{voice_enc}/with-timestamps?{qs}"
        status, hdrs, body = el._http_request("POST", url, api_key=secret, body=payload, accept="application/json", timeout=90.0)
        last_call_ts = time.monotonic()

        if status != 200:
            err_msg = el.redact_secrets(body.decode("utf-8", errors="replace"), secret, kf)
            print(f"[ERROR] {cid} HTTP {status}: {err_msg}", file=sys.stderr)
            receipt_clips.append({
                "id": cid, "voice": item.get("voice_name"), "voice_id": vid,
                "emotion": item.get("emotion"), "status": status, "error": err_msg[:400],
            })
            continue

        parsed = json.loads(body.decode("utf-8"))
        audio_bytes = base64.b64decode(parsed["audio_base64"])
        raw_mp3.write_bytes(audio_bytes)
        el.decode_audio_to_wav(audio_bytes, args.output_format, str(raw_wav))
        shared.master_voice_audio(
            str(raw_wav), str(master_wav),
            target_lufs=-14.0, true_peak=-1.5, lra=11.0,
            highpass_hz=60.0, sample_rate=48000,
        )
        shared.export_mp3(str(master_wav), str(master_mp3), bitrate="192k")
        words = el.alignment_to_words(parsed.get("alignment") or parsed.get("normalized_alignment"))
        cc_hdr = hdrs.get("character-cost")
        char_cost = int(cc_hdr) if (cc_hdr and cc_hdr.isdigit()) else len(el.strip_inline_v4_tags(payload["text"]))
        actual_cost_total += char_cost
        dur = probe_duration(str(raw_mp3))

        align_data = {
            "id": cid,
            "voice_name": item.get("voice_name"),
            "voice_id": vid,
            "emotion": item.get("emotion"),
            "model_id": payload.get("model_id"),
            "display_text": item.get("display_text"),
            "tagged_text": payload.get("text"),
            "subtitle_chunks": item.get("subtitle_chunks", []),
            "duration_sec": dur,
            "character_cost": char_cost,
            "request_id": hdrs.get("request-id"),
            "words": words,
        }
        align_json.write_text(json.dumps(align_data, ensure_ascii=False, indent=2), encoding="utf-8")
        print(f"[OK] {cid} ({item.get('voice_name')} / {item.get('emotion')}) dur={dur}s cost={char_cost} words={len(words)}")
        receipt_clips.append({
            "id": cid, "voice": item.get("voice_name"), "voice_id": vid,
            "emotion": item.get("emotion"), "cached": False,
            "duration_sec": dur, "raw_mp3": str(raw_mp3),
            "master_wav": str(master_wav), "master_mp3": str(master_mp3),
            "alignment_json": str(align_json), "word_count": len(words),
            "character_cost": char_cost, "request_id": hdrs.get("request-id"),
        })

    receipt = {
        "schemaVersion": "13.0.0",
        "executedAt": dt.datetime.now(dt.timezone.utc).isoformat(),
        "manifest": args.manifest,
        "modelId": manifest.get("modelId"),
        "languageCode": manifest.get("languageCode"),
        "approvedMaxChars": args.max_chars,
        "spokenCharsInManifest": total_chars,
        "rawCharsIncludingTags": total_raw_chars,
        "totalCharacterCostReported": actual_cost_total,
        "clipCount": len(receipt_clips),
        "okCount": sum(1 for c in receipt_clips if "raw_mp3" in c),
        "clips": receipt_clips,
        "requiresHumanListening": True,
    }
    receipt_path = out_dir / "audition_receipt.json"
    receipt_path.write_text(json.dumps(receipt, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"RECEIPT={receipt_path} OK={receipt['okCount']}/{receipt['clipCount']} COST={actual_cost_total}")
    return 0 if receipt["okCount"] == len(reqs) else 1


if __name__ == "__main__":
    raise SystemExit(main())
