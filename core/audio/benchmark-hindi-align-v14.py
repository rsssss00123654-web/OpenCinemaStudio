#!/usr/bin/env python3
"""
explainer-video · core/audio/benchmark-hindi-align-v14.py
Runs real WhisperX Wav2Vec2-large-xlsr-hindi CTC forced alignment across all four
HUMAN_LISTENING_APPROVED ElevenLabs audition clips (zero API calls, zero video),
compares timestamps against ElevenLabs alignment + V13 character/bilabial closure rules,
and writes reports/v14_hindi_alignment_report.json.
"""
from __future__ import annotations

import json
import os
import time
from pathlib import Path

import whisperx

BILABIAL_CHARS = set("पफबभम")
LABIODENTAL_CHARS = set("व")
OPEN_VOWELS = set("अआा")
ROUND_VOWELS = set("उऊुूओऔोौ")


def chars_to_visemes(char_items: list[dict]) -> list[dict]:
    cues = []
    for c in char_items:
        ch = c.get("char", "")
        if "start" not in c or "end" not in c:
            continue
        if ch in BILABIAL_CHARS:
            vis, closure = "MBP_CLOSED", 1.0
        elif ch in LABIODENTAL_CHARS:
            vis, closure = "FV", 0.5
        elif ch in OPEN_VOWELS:
            vis, closure = "AA", 0.0
        elif ch in ROUND_VOWELS:
            vis, closure = "OO", 0.1
        else:
            vis, closure = "MID", 0.15
        cues.append({
            "char": ch,
            "start": round(float(c["start"]), 3),
            "end": round(float(c["end"]), 3),
            "viseme": vis,
            "lipClosure": closure,
        })
    return cues


def main() -> int:
    model_dir = os.path.abspath(".cache/models/wav2vec2-large-xlsr-hindi")
    t0 = time.monotonic()
    align_model, metadata = whisperx.load_align_model(language_code="hi", device="cpu", model_name=model_dir)
    load_sec = round(time.monotonic() - t0, 2)
    vocab_size = len(json.loads(Path(model_dir, "vocab.json").read_text(encoding="utf-8")))

    receipt = json.loads(Path("projects/studio-v13-audition/out/audition_receipt.json").read_text(encoding="utf-8"))
    results = []
    for clip in receipt["clips"]:
        el_data = json.loads(Path(clip["alignment_json"]).read_text(encoding="utf-8"))
        audio = whisperx.load_audio(clip["master_wav"])
        dur = round(len(audio) / 16000.0, 3)
        ts = time.monotonic()
        aligned = whisperx.align(
            [{"start": 0.0, "end": dur, "text": el_data["display_text"]}],
            align_model, metadata, audio, "cpu", return_char_alignments=True,
        )
        elapsed = round(time.monotonic() - ts, 2)
        wx_words = [
            {
                "text": w.get("word", ""),
                "start": round(float(w["start"]), 3),
                "end": round(float(w["end"]), 3),
                "score": round(float(w.get("score", 0.0)), 3),
            }
            for w in aligned.get("word_segments", [])
            if "start" in w and "end" in w
        ]
        all_chars = []
        for seg in aligned.get("segments", []):
            all_chars.extend(seg.get("chars", []))
        visemes = chars_to_visemes(all_chars)
        bilabials = [v for v in visemes if v["viseme"] == "MBP_CLOSED"]

        el_words = el_data.get("words", [])
        n_cmp = min(len(wx_words), len(el_words))
        diffs_ms = [round(abs(wx_words[i]["start"] - el_words[i]["start"]) * 1000.0, 1) for i in range(n_cmp)]
        mean_diff = round(sum(diffs_ms) / len(diffs_ms), 1) if diffs_ms else None
        max_diff = max(diffs_ms) if diffs_ms else None

        row = {
            "id": clip["id"],
            "voice": clip["voice"],
            "durationSec": dur,
            "whisperxRuntimeSec": elapsed,
            "rtf": round(elapsed / max(dur, 0.01), 3),
            "displayText": el_data["display_text"],
            "elevenlabsWordCount": len(el_words),
            "whisperxWordCount": len(wx_words),
            "alignedCharCount": len(visemes),
            "bilabialClosureCount": len(bilabials),
            "meanStartDiffMs": mean_diff,
            "maxStartDiffMs": max_diff,
            "elevenlabsWords": el_words,
            "whisperxWords": wx_words,
            "sampleBilabialClosures": bilabials[:6],
        }
        results.append(row)
        print(
            f"[ALIGN OK] {clip['id']}: dur={dur}s cpu={elapsed}s RTF={row['rtf']} "
            f"el={len(el_words)}w wx={len(wx_words)}w chars={len(visemes)} "
            f"bilabials={len(bilabials)} mean_diff={mean_diff}ms"
        )

    report = {
        "schemaVersion": "14.0.0",
        "engine": "whisperx 3.8.6 (CPU)",
        "modelRepo": "theainerd/Wav2Vec2-large-xlsr-hindi",
        "localModelDir": ".cache/models/wav2vec2-large-xlsr-hindi",
        "localModelBytes": Path(model_dir, "model.safetensors").stat().st_size,
        "modelLicenseNote": (
            "Fine-tuned from facebook/wav2vec2-large-xlsr-53 (Apache-2.0) on IS21SS-indicASRchallenge; "
            "HF model card omits explicit derivative license metadata tag — verify commercial terms before redistribution."
        ),
        "gatedAlternativeNote": "ai4bharat/indicwav2vec-hindi (Apache-2.0) is gated=auto (requires HF token); not bypassed.",
        "vocabSize": vocab_size,
        "modelLoadSec": load_sec,
        "phonemeLevelTrueAlignment": False,
        "honestLimitation": (
            "WhisperX Wav2Vec2 CTC returns neural character/word alignments, NOT validated acoustic phoneme-boundary timings. "
            "Bilabial closures (प/फ/ब/भ/म) are derived from aligned Devanagari character intervals; keep Rhubarb fallback."
        ),
        "clips": results,
    }
    Path("reports/v14_hindi_alignment_report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print("WROTE reports/v14_hindi_alignment_report.json")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
