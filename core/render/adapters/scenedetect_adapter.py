#!/usr/bin/env python3
"""
explainer-video · core/render/adapters/scenedetect_adapter.py
Real PySceneDetect (BSD-3-Clause) adapter executed via `.venv-adapters/bin/python`.
Detects shot boundaries on existing footage read-only (never renders or writes video).
"""
from __future__ import annotations

import argparse
import json

import scenedetect
from scenedetect import ContentDetector, detect


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--probe", action="store_true")
    ap.add_argument("--video")
    ap.add_argument("--threshold", type=float, default=27.0)
    args = ap.parse_args()

    if args.probe:
        print(json.dumps({"ok": True, "package": "scenedetect", "version": scenedetect.__version__}))
        return 0
    if not args.video:
        ap.error("--video required unless --probe")

    scenes = detect(args.video, ContentDetector(threshold=args.threshold))
    out = [
        {"index": i, "startSec": round(s.get_seconds(), 3), "endSec": round(e.get_seconds(), 3)}
        for i, (s, e) in enumerate(scenes)
    ]
    print(json.dumps({"ok": True, "video": args.video, "sceneCount": len(out), "scenes": out}, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
