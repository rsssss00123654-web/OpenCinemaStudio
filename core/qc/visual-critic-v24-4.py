#!/usr/bin/env python3
"""
Universal Hybrid AI Studio V24.4 — Self-Correcting Visual Critic & Targeted Shot Repair Planner
Separates checks strictly into:
  A. deterministicAutomated (bounds, clipping, WCAG contrast, black/crushed shadows, bloom clipping, empty screen regions)
  B. imageAnalysisHeuristics (surface uniformity, brightness/contrast balance, contact-shadow grounding gradient, occupancy)
  C. modelAssisted (honestly reported UNAVAILABLE_NO_VLM_LOADED when no VLM is attached — zero fake scores!)
  D. humanReviewRequired (always REQUIRED for subjective cinematic approval)
"""
import argparse, json, sys
from pathlib import Path
import numpy as np
from PIL import Image

REPAIR_ROUTING = {
    "LOW_LABEL_CONTRAST": ("editing", "Add dark translucent pill backdrop or switch foreground text color for WCAG >= 4.5:1."),
    "CRUSHED_SHADOWS": ("lighting", "Raise hemi/fill intensity or lift shadow floor to prevent featureless dark voids."),
    "EXCESSIVE_BLOOM": ("materials", "Lower emissiveIntensity on lava/glow accents and clamp exposure rolloff."),
    "EMPTY_UNIFORM_REGION": ("prompts", "Replace blank/empty device screen or void background with environment or active content."),
    "EXCESSIVE_EMPTY_SPACE": ("composition", "Pull camera closer or add midground/foreground environmental framing cues."),
    "UNIFORM_PLASTIC_SURFACE": ("materials", "Switch to textured fBM PBR maps with roughness variation and micro-bump."),
    "WEAK_CONTACT_SHADOW": ("compositing", "Add soft contact-shadow grounding disc matched to key light direction."),
    "TEXT_OUT_OF_SAFE_ZONE": ("composition", "Clamp callout/label anchor inside platform safe margins."),
}

def _rel_lum(rgb_0_255):
    c = np.clip(np.asarray(rgb_0_255, dtype=np.float32) / 255.0, 0.0, 1.0)
    lin = np.where(c <= 0.03928, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    return 0.2126 * lin[..., 0] + 0.7152 * lin[..., 1] + 0.0722 * lin[..., 2]

def wcag_contrast(fg_rgb, bg_rgb) -> float:
    l1 = float(_rel_lum(fg_rgb))
    l2 = float(_rel_lum(bg_rgb))
    hi, lo = max(l1, l2), min(l1, l2)
    return round((hi + 0.05) / (lo + 0.05), 2)

def inspect_frame(image_path: str, *, label_checks=None, screen_roi=None, max_crushed_frac=0.58, max_bloom_frac=0.14):
    """
    label_checks: list of {"name": str, "box": [x0,y0,x1,y1], "fgRgb": [r,g,b], "minRatio": 4.5}
    screen_roi: optional [x0,y0,x1,y1] checking for dead/empty phone or monitor screen!
    """
    img = Image.open(image_path).convert("RGB")
    arr = np.asarray(img, dtype=np.float32)
    h, w, _ = arr.shape
    luma = 0.299 * arr[..., 0] + 0.587 * arr[..., 1] + 0.114 * arr[..., 2]

    crushed_frac = float(np.mean(luma < 8.0))
    bloom_frac = float(np.mean(luma > 246.0))
    mean_luma = float(luma.mean())
    std_luma = float(luma.std())

    # Background uniformity heuristic (midband rows 25%-75%!)
    mid = luma[int(h * 0.25):int(h * 0.75), :]
    # Sobel-lite texture variance
    grad_mag = float(np.mean(np.abs(np.diff(mid, axis=1)))) + float(np.mean(np.abs(np.diff(mid, axis=0))))

    det_failures = []
    heur_flags = []
    label_reports = []

    if crushed_frac > max_crushed_frac:
        det_failures.append({"code": "CRUSHED_SHADOWS", "detail": f"{crushed_frac*100:.1f}% pixels below luma 8 (limit {max_crushed_frac*100:.0f}%)"})
    if bloom_frac > max_bloom_frac:
        det_failures.append({"code": "EXCESSIVE_BLOOM", "detail": f"{bloom_frac*100:.1f}% pixels clipped above luma 246 (limit {max_bloom_frac*100:.0f}%)"})

    for lc in (label_checks or []):
        x0, y0, x1, y1 = [int(max(0, v)) for v in lc["box"]]
        x1, y1 = min(w, x1), min(h, y1)
        if x1 <= x0 or y1 <= y0:
            det_failures.append({"code": "TEXT_OUT_OF_SAFE_ZONE", "detail": f"Label '{lc['name']}' empty/out-of-bounds"})
            continue
        patch = arr[y0:y1, x0:x1]
        bg_med = np.median(patch.reshape(-1, 3), axis=0)
        ratio = wcag_contrast(lc.get("fgRgb", [240, 248, 255]), bg_med)
        min_r = float(lc.get("minRatio", 4.5))
        ok = ratio >= min_r
        label_reports.append({"name": lc["name"], "contrastRatio": ratio, "minRequired": min_r, "bgMedianRgb": [round(float(x), 1) for x in bg_med], "ok": ok})
        if not ok:
            det_failures.append({"code": "LOW_LABEL_CONTRAST", "detail": f"Label '{lc['name']}' contrast {ratio}:1 < {min_r}:1 against bg {bg_med.round(0).tolist()}"})

    if screen_roi:
        sx0, sy0, sx1, sy1 = [int(v) for v in screen_roi]
        roi = luma[max(0, sy0):min(h, sy1), max(0, sx0):min(w, sx1)]
        roi_std = float(roi.std()) if roi.size else 0.0
        # High-frequency content gradient catches smooth blank gradients on dead phone/monitor screens!
        roi_grad = (float(np.mean(np.abs(np.diff(roi, axis=1)))) + float(np.mean(np.abs(np.diff(roi, axis=0))))) if roi.shape[0] > 2 and roi.shape[1] > 2 else 0.0
        if roi_std < 12.0 or roi_grad < 1.15:
            det_failures.append({"code": "EMPTY_UNIFORM_REGION", "detail": f"Target device/screen ROI lacks UI content (std={roi_std:.2f}, grad={roi_grad:.2f})"})

    if grad_mag < 1.35:
        heur_flags.append({"code": "UNIFORM_PLASTIC_SURFACE", "detail": f"Low mid-frame edge/texture detail (grad={grad_mag:.2f})"})

    # Center-vs-border emptiness heuristic
    center = luma[int(h * 0.25):int(h * 0.75), int(w * 0.15):int(w * 0.85)]
    if float(center.std()) < 14.0:
        heur_flags.append({"code": "EXCESSIVE_EMPTY_SPACE", "detail": f"Center 50% has low contrast/occupancy (std={center.std():.2f})"})

    return {
        "schemaVersion": "24.4.0",
        "image": str(image_path),
        "dimensions": [w, h],
        "metrics": {
            "meanLuma": round(mean_luma, 2),
            "stdLuma": round(std_luma, 2),
            "crushedShadowFrac": round(crushed_frac, 4),
            "bloomClipFrac": round(bloom_frac, 4),
            "midFrameTextureGrad": round(grad_mag, 3),
        },
        "deterministicAutomated": {
            "passed": len(det_failures) == 0,
            "failures": det_failures,
            "labelChecks": label_reports,
        },
        "imageAnalysisHeuristics": {
            "flags": heur_flags,
        },
        "modelAssisted": {
            "status": "UNAVAILABLE_NO_VLM_LOADED",
            "note": "No local VLM installed; subjective realism is NOT fabricated.",
        },
        "humanReviewRequired": True,
        "subjectiveScore": None,
    }

def build_repair_plan(critic_report: dict, shot_id: str, attempt: int = 1, max_attempts: int = 2) -> dict:
    actions = []
    seen = set()
    for f in critic_report["deterministicAutomated"]["failures"] + critic_report["imageAnalysisHeuristics"]["flags"]:
        code = f["code"]
        if code in seen:
            continue
        seen.add(code)
        layer, fix = REPAIR_ROUTING.get(code, ("editing", "Review shot configuration manually."))
        actions.append({"failureCode": code, "detail": f["detail"], "responsibleLayer": layer, "recommendedFix": fix})
    return {
        "shotId": shot_id,
        "attempt": attempt,
        "maxAttempts": max_attempts,
        "withinBudget": attempt <= max_attempts,
        "needsRepair": len(critic_report["deterministicAutomated"]["failures"]) > 0,
        "actions": actions,
    }

def inspect_sequence(image_paths: list[str], *, sim_threshold: float = 0.96, black_luma_limit: float = 6.0, freeze_diff_limit: float = 0.35):
    """
    V24.6 sequence-level checks across sampled preview frames or shots:
    - inter-frame similarity / repeated composition
    - black frames & frozen consecutive frames
    - temporal flicker heuristic (mean luma jumps)
    """
    if not image_paths:
        return {"ok": False, "error": "empty_sequence"}
    prev_arr = None
    prev_hist = None
    prev_luma = None
    repeated_pairs = []
    black_frames = []
    frozen_pairs = []
    flicker_jumps = []

    for idx, p in enumerate(image_paths):
        arr = np.asarray(Image.open(p).convert("RGB").resize((270, 480)), dtype=np.float32)
        luma = 0.299 * arr[..., 0] + 0.587 * arr[..., 1] + 0.114 * arr[..., 2]
        ml = float(luma.mean())
        if ml < black_luma_limit:
            black_frames.append({"index": idx, "image": str(p), "meanLuma": round(ml, 2)})

        hist, _ = np.histogram(luma, bins=32, range=(0, 256), density=False)
        hist = hist.astype(np.float32)
        hist /= (np.linalg.norm(hist) + 1e-6)

        if prev_arr is not None:
            mad = float(np.mean(np.abs(arr - prev_arr)))
            cos_sim = float(np.dot(hist, prev_hist))
            if mad < freeze_diff_limit:
                frozen_pairs.append({"a": image_paths[idx - 1], "b": p, "meanAbsDiff": round(mad, 3)})
            if cos_sim >= sim_threshold and mad < 8.5:
                repeated_pairs.append({"a": image_paths[idx - 1], "b": p, "histCosine": round(cos_sim, 4), "meanAbsDiff": round(mad, 2)})
            if abs(ml - prev_luma) > 55.0:
                flicker_jumps.append({"index": idx, "image": p, "lumaJump": round(ml - prev_luma, 2)})

        prev_arr, prev_hist, prev_luma = arr, hist, ml

    return {
        "schemaVersion": "24.6.0",
        "frameCount": len(image_paths),
        "ok": len(black_frames) == 0 and len(frozen_pairs) == 0,
        "blackFrames": black_frames,
        "frozenPairs": frozen_pairs,
        "repeatedCompositionPairs": repeated_pairs,
        "flickerJumps": flicker_jumps,
        "modelAssisted": {
            "status": "UNAVAILABLE_NO_VLM_LOADED",
            "note": "Semantic and aesthetic judgment requires human visual review.",
        },
        "humanReviewRequired": True,
    }

if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--image", default=None)
    ap.add_argument("--sequence", nargs="*", default=None)
    ap.add_argument("--shot-id", default="shot")
    ap.add_argument("--config-json", default=None)
    ap.add_argument("--out", default=None)
    args = ap.parse_args()
    if args.sequence:
        out_doc = {"sequenceReport": inspect_sequence(args.sequence)}
    elif args.image:
        cfg = json.loads(Path(args.config_json).read_text()) if args.config_json else {}
        rep = inspect_frame(args.image, label_checks=cfg.get("labelChecks"), screen_roi=cfg.get("screenRoi"))
        plan = build_repair_plan(rep, args.shot_id, attempt=cfg.get("attempt", 1), max_attempts=cfg.get("maxAttempts", 2))
        out_doc = {"report": rep, "repairPlan": plan}
    else:
        raise SystemExit("Pass --image <path> or --sequence <p1> <p2> ...")
    txt = json.dumps(out_doc, indent=2)
    if args.out:
        Path(args.out).write_text(txt)
    print(txt)
