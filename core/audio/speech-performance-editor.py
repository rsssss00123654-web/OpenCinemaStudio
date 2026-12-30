#!/usr/bin/env python3
"""
explainer-video · core/audio/speech-performance-editor.py
Non-destructive timing & breathing-space planner for dialogue stems (no forced time-stretching!).
"""
import argparse, json
from pathlib import Path


def plan_dialogue_timing(lines):
    cursor = 0.0
    events = []
    for ln in lines:
        pb = float(ln.get("pause_before", 0.25))
        pa = float(ln.get("pause_after", 0.45))
        dur = float(ln.get("duration", 3.0))
        start = round(cursor + pb, 3)
        end = round(start + dur, 3)
        events.append({"id": ln.get("id"), "speaker": ln.get("speaker"), "start": start, "end": end, "pauseBefore": pb, "pauseAfter": pa, "timeStretched": False})
        cursor = end + pa
    return {"totalDuration": round(cursor, 3), "lineCount": len(events), "events": events}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--in-json", required=True)
    ap.add_argument("--out-json", required=True)
    args = ap.parse_args()
    data = json.loads(Path(args.in_json).read_text(encoding="utf-8"))
    res = plan_dialogue_timing(data.get("lines", []))
    Path(args.out_json).write_text(json.dumps(res, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({"ok": True, "totalDuration": res["totalDuration"], "lineCount": res["lineCount"]}))


if __name__ == "__main__":
    main()
