#!/usr/bin/env python3
"""
explainer-video · core/render/adapters/otio_adapter.py
Real OpenTimelineIO (Apache-2.0) adapter executed via `.venv-adapters/bin/python`.
Reads, builds, validates, and round-trips real `.otio` editorial timelines.
Note: OpenTimelineIO is an editorial interchange format, NOT a video renderer.
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import opentimelineio as otio


def build_and_roundtrip(spec: dict, out_path: Path) -> dict:
    fps = float(spec.get("fps", 30))
    tl = otio.schema.Timeline(name=str(spec.get("name", "StudioV13Timeline")))
    tl.global_start_time = otio.opentime.RationalTime(0, fps)
    vtrack = otio.schema.Track(name="Video", kind=otio.schema.TrackKind.Video)
    for sc in spec.get("scenes", []):
        start_f = round(float(sc["start"]) * fps)
        dur_f = max(1, round((float(sc["end"]) - float(sc["start"])) * fps))
        clip = otio.schema.Clip(
            name=str(sc["id"]),
            source_range=otio.opentime.TimeRange(
                start_time=otio.opentime.RationalTime(start_f, fps),
                duration=otio.opentime.RationalTime(dur_f, fps),
            ),
        )
        vtrack.append(clip)
    tl.tracks.append(vtrack)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    otio.adapters.write_to_file(tl, str(out_path))
    # Real round-trip readback verification
    loaded = otio.adapters.read_from_file(str(out_path))
    return {
        "ok": True,
        "otioVersion": otio.__version__,
        "name": loaded.name,
        "file": str(out_path),
        "bytes": out_path.stat().st_size,
        "tracks": len(loaded.tracks),
        "clips": sum(len(t) for t in loaded.tracks),
        "durationSec": round(loaded.duration().to_seconds(), 3),
    }


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--probe", action="store_true")
    ap.add_argument("--spec-json")
    ap.add_argument("--out")
    args = ap.parse_args()
    if args.probe:
        print(json.dumps({"ok": True, "package": "opentimelineio", "version": otio.__version__, "adapters": otio.adapters.available_adapter_names()}))
        return 0
    spec = json.loads(Path(args.spec_json).read_text(encoding="utf-8"))
    print(json.dumps(build_and_roundtrip(spec, Path(args.out)), indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
