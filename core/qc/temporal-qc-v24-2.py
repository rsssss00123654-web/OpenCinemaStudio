#!/usr/bin/env python3
"""
Universal Hybrid AI Studio V24.2 — Temporal Quality Control Engine
Evaluates flicker, sudden exposure jumps, camera jitter/diff variance, exact duplicate frames,
freeze runs, abrupt transitions (separating intentional cuts!), A/V sync, and SRT timing bounds.
Generates short per-shot playback previews. Strictly separates objective metrics from subjective review.
"""
import argparse, json, subprocess, sys
from pathlib import Path
import numpy as np
from PIL import Image

def extract_frames_small(mp4_path: str, w: int = 270, h: int = 480) -> np.ndarray:
    cmd = [
        "ffmpeg", "-v", "error", "-i", mp4_path,
        "-vf", f"scale={w}:{h}", "-pix_fmt", "rgb24", "-f", "rawvideo", "-"
    ]
    raw = subprocess.check_output(cmd)
    n = len(raw) // (w * h * 3)
    return np.frombuffer(raw[: n * w * h * 3], dtype=np.uint8).reshape((n, h, w, 3))

def parse_srt(srt_path: str):
    if not srt_path or not Path(srt_path).exists():
        return []
    import re
    txt = Path(srt_path).read_text(encoding="utf-8")
    cues = []
    for block in re.split(r"\n\s*\n", txt.strip()):
        lines = [ln.strip() for ln in block.splitlines() if ln.strip()]
        if len(lines) >= 2:
            m = re.match(r"(\d+):(\d+):(\d+),(\d+)\s*-->\s*(\d+):(\d+):(\d+),(\d+)", lines[1])
            if m:
                g = [int(x) for x in m.groups()]
                s = g[0]*3600 + g[1]*60 + g[2] + g[3]/1000.0
                e = g[4]*3600 + g[5]*60 + g[6] + g[7]/1000.0
                cues.append({"start": s, "end": e, "text": " ".join(lines[2:])})
    return cues

def analyze_video(mp4_path: str, cuts=None, srt_path=None, out_previews_dir=None, shots=None):
    frames = extract_frames_small(mp4_path)
    arr = frames.astype(np.float32)
    lumas = 0.299 * arr[..., 0] + 0.587 * arr[..., 1] + 0.114 * arr[..., 2]
    mean_luma = lumas.mean(axis=(1, 2))
    std_luma = lumas.std(axis=(1, 2))
    diffs = np.abs(arr[1:] - arr[:-1]).mean(axis=(1, 2, 3))
    luma_jumps = np.abs(mean_luma[1:] - mean_luma[:-1])

    # Probe exact fps/duration
    pr = json.loads(subprocess.check_output([
        "ffprobe", "-v", "error", "-print_format", "json", "-show_format", "-show_streams", mp4_path
    ], text=True))
    vs = next(s for s in pr["streams"] if s["codec_type"] == "video")
    a_s = next((s for s in pr["streams"] if s["codec_type"] == "audio"), None)
    fn, fd = [int(x) for x in vs["r_frame_rate"].split("/")]
    fps = fn / fd
    dur = float(vs.get("duration") or pr["format"]["duration"])
    a_dur = float(a_s.get("duration") or dur) if a_s else None

    cut_frames = set()
    for c in (cuts or []):
        cf = int(round(c * fps))
        for k in range(max(0, cf - 2), min(len(diffs), cf + 3)):
            cut_frames.add(k)

    non_cut_jumps = [float(luma_jumps[i]) for i in range(len(luma_jumps)) if i not in cut_frames]
    non_cut_diffs = [float(diffs[i]) for i in range(len(diffs)) if i not in cut_frames]
    flicker_spikes = sum(1 for j in non_cut_jumps if j > 12.0)
    exposure_jumps = sum(1 for j in non_cut_jumps if j > 20.0)
    exact_dup_pairs = int(np.sum(diffs < 0.02))
    jitter_score = round(float(np.std(non_cut_diffs)), 3) if non_cut_diffs else 0.0

    # Longest static freeze run
    max_freeze_run = 0
    cur_run = 0
    for d in diffs:
        if d < 0.08:
            cur_run += 1
            max_freeze_run = max(max_freeze_run, cur_run)
        else:
            cur_run = 0

    cues = parse_srt(srt_path)
    srt_overruns = [c for c in cues if c["end"] > dur + 0.25 or c["start"] < 0]
    srt_overlaps = sum(1 for i in range(len(cues) - 1) if cues[i]["end"] > cues[i + 1]["start"] + 0.05)

    previews = []
    if out_previews_dir and shots:
        pdir = Path(out_previews_dir)
        pdir.mkdir(parents=True, exist_ok=True)
        for sh in shots:
            out_p = pdir / f"{sh['id']}_preview.mp4"
            s_t = float(sh["start"])
            d_t = max(0.5, float(sh["end"]) - s_t)
            subprocess.run([
                "ffmpeg", "-y", "-ss", f"{s_t:.3f}", "-i", mp4_path, "-t", f"{d_t:.3f}",
                "-vf", "scale=540:960", "-c:v", "libx264", "-preset", "fast", "-crf", "24",
                "-c:a", "aac", "-b:a", "96k", str(out_p)
            ], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            previews.append({"shotId": sh["id"], "file": str(out_p), "bytes": out_p.stat().st_size})

    return {
        "schemaVersion": "24.2.0",
        "file": mp4_path,
        "framesAnalyzed": int(len(arr)),
        "fps": fps,
        "durationSec": round(dur, 3),
        "audioDurationSec": round(a_dur, 3) if a_dur is not None else None,
        "avMismatchSec": round(abs(dur - a_dur), 3) if a_dur is not None else None,
        "lumaStats": {
            "min": round(float(mean_luma.min()), 2),
            "mean": round(float(mean_luma.mean()), 2),
            "max": round(float(mean_luma.max()), 2),
            "avgContrastStd": round(float(std_luma.mean()), 2),
        },
        "temporalMetrics": {
            "meanNonCutDiff": round(float(np.mean(non_cut_diffs)), 3) if non_cut_diffs else 0.0,
            "jitterStdNonCut": jitter_score,
            "flickerSpikesOver12Luma": flicker_spikes,
            "exposureJumpsOver20Luma": exposure_jumps,
            "exactDuplicatePairs": exact_dup_pairs,
            "maxStaticFreezeRunFrames": max_freeze_run,
            "maxStaticFreezeRunSec": round(max_freeze_run / fps, 3),
        },
        "subtitleChecks": {
            "cueCount": len(cues),
            "overruns": len(srt_overruns),
            "overlaps": srt_overlaps,
            "ok": len(srt_overruns) == 0 and srt_overlaps == 0,
        },
        "previewsGenerated": previews,
        "objectiveTemporalPass": flicker_spikes == 0 and exposure_jumps == 0 and (max_freeze_run / fps) < 1.2 and len(srt_overruns) == 0,
        "subjectiveReviewStatus": "HUMAN_PLAYBACK_INSPECTION_REQUIRED",
        "disclaimer": "Automated temporal diagnostics detect flicker, freeze runs, jitter, and SRT bounds only — NOT subjective cinematic storytelling quality.",
    }

if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--video", required=True)
    ap.add_argument("--srt", default=None)
    ap.add_argument("--shots-json", default=None)
    ap.add_argument("--previews-dir", default=None)
    ap.add_argument("--out", default=None)
    args = ap.parse_args()
    shots = None
    cuts = None
    if args.shots_json and Path(args.shots_json).exists():
        data = json.loads(Path(args.shots_json).read_text())
        shots = data.get("shots", data)
        cuts = [float(s["start"]) for s in shots if float(s["start"]) > 0]
    res = analyze_video(args.video, cuts=cuts, srt_path=args.srt, out_previews_dir=args.previews_dir, shots=shots)
    txt = json.dumps(res, indent=2)
    if args.out:
        Path(args.out).write_text(txt)
    print(txt)
