#!/usr/bin/env python3
"""
explainer-video · core/qc/temporal-consistency-v20.py
Lightweight temporal diagnostics for future approved I2V clips (frame luminance flicker,
freeze-frame detection, abrupt cut/accel spikes, contact sheet generation).
DISCLAIMER: Numerical frame-diff / optical-flow stats NEVER prove natural human motion;
human visual inspection remains mandatory.
"""
from pathlib import Path
import numpy as np
from PIL import Image

def analyze_frame_sequence(frames_pil):
    if len(frames_pil) < 2:
        return {"ok": False, "reason": "need_at_least_2_frames", "disclaimer": "Not proof of natural human motion."}
    arrs = [np.asarray(f.convert("RGB"), dtype=np.float32) for f in frames_pil]
    lumas = [float((0.299 * a[..., 0] + 0.587 * a[..., 1] + 0.114 * a[..., 2]).mean()) for a in arrs]
    diffs = [float(np.abs(arrs[i + 1] - arrs[i]).mean()) for i in range(len(arrs) - 1)]
    luma_jumps = [abs(lumas[i + 1] - lumas[i]) for i in range(len(lumas) - 1)]
    freeze_pairs = sum(1 for d in diffs if d < 0.35)
    flicker_spikes = sum(1 for j in luma_jumps if j > 12.0)
    accel_spikes = sum(1 for i in range(len(diffs) - 1) if abs(diffs[i + 1] - diffs[i]) > 18.0)
    return {
        "ok": True,
        "frameCount": len(arrs),
        "meanFrameDiff": round(float(np.mean(diffs)), 3),
        "maxFrameDiff": round(float(np.max(diffs)), 3),
        "freezePairs": freeze_pairs,
        "lumaFlickerSpikes": flicker_spikes,
        "unnaturalAccelSpikes": accel_spikes,
        "warnings": [
            *(["freeze_frames_detected"] if freeze_pairs > max(2, len(diffs) // 3) else []),
            *(["lighting_flicker_detected"] if flicker_spikes > 0 else []),
            *(["abrupt_motion_spike_detected"] if accel_spikes > 0 else []),
        ],
        "disclaimer": "Diagnostic metrics only — optical flow / pixel diff CANNOT prove natural human movement.",
    }

def build_temporal_contact_sheet(frames_pil, out_path, cols=4):
    if not frames_pil:
        raise ValueError("No frames provided")
    tw, th = 320, int(320 * frames_pil[0].height / frames_pil[0].width)
    rows = (len(frames_pil) + cols - 1) // cols
    canvas = Image.new("RGB", (tw * cols, th * rows), (14, 16, 22))
    for i, im in enumerate(frames_pil):
        r, c = divmod(i, cols)
        canvas.paste(im.convert("RGB").resize((tw, th), Image.Resampling.LANCZOS), (c * tw, r * th))
    Path(out_path).parent.mkdir(parents=True, exist_ok=True)
    canvas.save(out_path, quality=90)
    return str(out_path)
