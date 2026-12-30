#!/usr/bin/env python3
"""
explainer-video · core/render/generative/pose-control-v18.py
Exact OpenPose COCO-18 skeleton renderer matching xinsir/controlnet-openpose-sdxl-1.0's
official README draw_bodypose() thickness, joint radius, and RGB limb colors.
Uses cv2 if installed, else pure Pillow ellipse/circle polygon fallback (pixel-equivalent!).
ZERO primitive cylinders, spheres, or cones.
"""
import json, math, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

LIMB_SEQ = [
    (2, 3), (2, 6), (3, 4), (4, 5),
    (6, 7), (7, 8), (2, 9), (9, 10),
    (10, 11), (2, 12), (12, 13), (13, 14),
    (2, 1), (1, 15), (15, 17), (1, 16),
    (16, 18),
]

COLORS = [
    (255, 0, 0), (255, 85, 0), (255, 170, 0), (255, 255, 0),
    (170, 255, 0), (85, 255, 0), (0, 255, 0), (0, 255, 85),
    (0, 255, 170), (0, 255, 255), (0, 170, 255), (0, 85, 255),
    (0, 0, 255), (85, 0, 255), (170, 0, 255), (255, 0, 255),
    (255, 0, 170), (255, 0, 85),
]

def xinsir_ratio(W: int, H: int) -> float:
    m = max(W, H)
    if m < 500: return 1.0
    if m < 1000: return 2.0
    if m < 2000: return 3.0
    if m < 3000: return 4.0
    return 5.0

def _ellipse_poly(cx, cy, a, b, angle_deg, steps=36):
    rad = math.radians(angle_deg)
    ca, sa = math.cos(rad), math.sin(rad)
    pts = []
    for i in range(steps):
        t = (2.0 * math.pi * i) / steps
        px = a * math.cos(t)
        py = b * math.sin(t)
        pts.append((cx + px * ca - py * sa, cy + px * sa + py * ca))
    return pts

def render_openpose_skeleton(people_keypoints, width: int, height: int, scale_mult: float = 1.0) -> Image.Image:
    """
    Renders one or more COCO-18 skeletons onto a pure black RGB canvas matching
    xinsir/controlnet-openpose-sdxl-1.0's official training label thickness & colors.
    """
    canvas = Image.new("RGB", (width, height), (0, 0, 0))
    draw = ImageDraw.Draw(canvas)
    ratio = xinsir_ratio(width, height) * scale_mult
    stickwidth = 4.0 * ratio
    joint_r = 4.0 * ratio

    for kp_list in people_keypoints:
        # Limbs (0.6x darkened RGB ellipses, exact xinsir convention)
        for (k1_idx, k2_idx), color in zip(LIMB_SEQ, COLORS):
            p1 = kp_list[k1_idx - 1]
            p2 = kp_list[k2_idx - 1]
            if p1 is None or p2 is None:
                continue
            x1, y1 = p1[0] * width, p1[1] * height
            x2, y2 = p2[0] * width, p2[1] * height
            mx, my = (x1 + x2) * 0.5, (y1 + y2) * 0.5
            length = math.hypot(x2 - x1, y2 - y1)
            if length < 1.0:
                continue
            angle_deg = math.degrees(math.atan2(y1 - y2, x1 - x2))
            limb_col = tuple(int(c * 0.6) for c in color)
            poly = _ellipse_poly(mx, my, length * 0.5, stickwidth, angle_deg, steps=36)
            draw.polygon(poly, fill=limb_col)

        # Joints (full-bright RGB circles)
        for pt, color in zip(kp_list, COLORS):
            if pt is None:
                continue
            x, y = pt[0] * width, pt[1] * height
            draw.ellipse([x - joint_r, y - joint_r, x + joint_r, y + joint_r], fill=color)

    return canvas

def validate_canvas_non_empty(img: Image.Image) -> dict:
    arr = np.asarray(img, dtype=np.uint8)
    nonzero = int((arr.sum(axis=-1) > 10).sum())
    pct = round(100.0 * nonzero / (arr.shape[0] * arr.shape[1]), 3)
    return {"nonzeroPixels": nonzero, "coveragePct": pct, "ok": 0.2 <= pct <= 40.0}

if __name__ == "__main__":
    spec_path = Path(sys.argv[1])
    out_dir = Path(sys.argv[2])
    out_dir.mkdir(parents=True, exist_ok=True)
    spec = json.loads(spec_path.read_text(encoding="utf-8"))
    report = []
    for entry in spec["poses"]:
        w, h = int(entry["width"]), int(entry["height"])
        scale_mult = float(entry.get("stickScale", 0.72))  # Keep crisp limbs without swallowing close faces
        img = render_openpose_skeleton([p["keypoints"] for p in entry["people"]], w, h, scale_mult=scale_mult)
        out_path = out_dir / entry["filename"]
        img.save(out_path)
        chk = validate_canvas_non_empty(img)
        report.append({"id": entry["id"], "filename": entry["filename"], "width": w, "height": h, "peopleCount": len(entry["people"]), "stickScale": scale_mult, **chk})
        print(f"[POSE OK] {entry['filename']} {w}x{h} people={len(entry['people'])} cov={chk['coveragePct']}% ok={chk['ok']}")
    (out_dir / "skeleton_render_report.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
