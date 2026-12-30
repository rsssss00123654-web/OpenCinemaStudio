#!/usr/bin/env python3
"""
explainer-video · core/audio/whisperx-aligner.py
Real neural Hindi forced-alignment adapter backed by isolated `.venv-align`
(whisperx 3.8.6 + torch 2.8.0+cpu + torchaudio 2.8.0+cpu).

Usage:
  .venv-align/bin/python core/audio/whisperx-aligner.py --probe
  .venv-align/bin/python core/audio/whisperx-aligner.py \
      --audio projects/studio-v13-audition/out/a01_father_raw.wav \
      --text "मीरा बेटा..." --lang hi --device cpu --out align.json

Notes:
- Supports CPU INT8 mode cleanly (no CUDA required).
- First real Hindi alignment downloads the HuggingFace CTC alignment model
  (e.g. `theainerd/Wav2Vec2-large-xlsr-hindi` or `ai4bharat/indicwav2vec-hindi`).
- Never silently fakes timestamps if model weights are offline or missing.
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path


def probe_runtime() -> dict:
    info: dict = {"python": sys.version.split()[0], "packages": {}}
    for pkg in ("torch", "torchaudio", "faster_whisper", "whisperx", "transformers"):
        try:
            mod = __import__(pkg)
            info["packages"][pkg] = getattr(mod, "__version__", "installed")
        except Exception as exc:
            info["packages"][pkg] = f"MISSING:{type(exc).__name__}"
    try:
        import torch
        info["cudaAvailable"] = bool(torch.cuda.is_available())
        info["cpuThreads"] = int(torch.get_num_threads())
    except Exception:
        info["cudaAvailable"] = False
    info["ok"] = all(not str(v).startswith("MISSING:") for v in info["packages"].values())
    return info


def force_align(audio_path: str, transcript: str, lang: str = "hi", device: str = "cpu", model_name: str | None = None) -> dict:
    import whisperx

    audio = whisperx.load_audio(audio_path)
    duration = round(len(audio) / 16000.0, 3)
    align_model, metadata = whisperx.load_align_model(language_code=lang, device=device, model_name=model_name)
    segments = [{"start": 0.0, "end": duration, "text": transcript.strip()}]
    aligned = whisperx.align(segments, align_model, metadata, audio, device, return_char_alignments=True)
    words = [
        {"text": w.get("word", ""), "start": round(float(w.get("start", 0.0)), 3), "end": round(float(w.get("end", 0.0)), 3), "score": round(float(w.get("score", 0.0)), 3)}
        for w in aligned.get("word_segments", [])
        if "start" in w and "end" in w
    ]
    return {
        "engine": "whisperx",
        "language": lang,
        "device": device,
        "modelName": model_name or getattr(metadata, "get", lambda *_: None)("model_name"),
        "durationSec": duration,
        "wordCount": len(words),
        "words": words,
        "segments": aligned.get("segments", []),
    }


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--probe", action="store_true")
    ap.add_argument("--audio")
    ap.add_argument("--text")
    ap.add_argument("--text-file")
    ap.add_argument("--lang", default="hi")
    ap.add_argument("--device", default="cpu")
    ap.add_argument("--model-name", default=None)
    ap.add_argument("--out")
    args = ap.parse_args()

    if args.probe:
        print(json.dumps(probe_runtime(), indent=2))
        return 0

    if not args.audio:
        ap.error("--audio is required unless --probe is set")
    text = args.text or (Path(args.text_file).read_text(encoding="utf-8") if args.text_file else "")
    if not text.strip():
        ap.error("--text or --text-file is required for forced alignment")

    res = force_align(args.audio, text, lang=args.lang, device=args.device, model_name=args.model_name)
    out_str = json.dumps(res, ensure_ascii=False, indent=2)
    if args.out:
        Path(args.out).parent.mkdir(parents=True, exist_ok=True)
        Path(args.out).write_text(out_str, encoding="utf-8")
        print(json.dumps({"ok": True, "out": args.out, "wordCount": res["wordCount"], "durationSec": res["durationSec"]}))
    else:
        print(out_str)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
