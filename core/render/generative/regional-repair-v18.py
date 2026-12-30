#!/usr/bin/env python3
"""
explainer-video · core/render/generative/regional-repair-v18.py
Mask-based regional image repair utility preserving pixels OUTSIDE the feathered
repair mask untouched. Always saves: original copy, repair mask, repaired output,
and side-by-side before/after comparison — never overwrites the source reference.
"""
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

def make_rect_mask(size, box_px, feather_px=16, ellipse=False):
    w, h = size
    mask = Image.new("L", (w, h), 0)
    draw = ImageDraw.Draw(mask)
    if ellipse:
        draw.ellipse(box_px, fill=255)
    else:
        draw.rectangle(box_px, fill=255)
    if feather_px > 0:
        mask = mask.filter(ImageFilter.GaussianBlur(radius=feather_px))
    return mask

def composite_preserve_outside(original: Image.Image, edited: Image.Image, mask: Image.Image) -> Image.Image:
    """Strictly preserves unmasked source pixels verbatim (zero global VAE drift!)."""
    orig_arr = np.asarray(original.convert("RGB"), dtype=np.float32)
    edit_arr = np.asarray(edited.convert("RGB").resize(original.size, Image.Resampling.LANCZOS), dtype=np.float32)
    alpha = np.asarray(mask.convert("L").resize(original.size, Image.Resampling.BILINEAR), dtype=np.float32)[..., None] / 255.0
    blended = orig_arr * (1.0 - alpha) + edit_arr * alpha
    return Image.fromarray(np.clip(blended, 0, 255).astype(np.uint8))

def save_repair_bundle(out_dir, stem, original: Image.Image, mask: Image.Image, repaired: Image.Image):
    d = Path(out_dir)
    d.mkdir(parents=True, exist_ok=True)
    orig_p = d / f"{stem}_original.png"
    mask_p = d / f"{stem}_mask.png"
    rep_p = d / f"{stem}_repaired.png"
    cmp_p = d / f"{stem}_before_after.jpg"
    original.convert("RGB").save(orig_p)
    mask.convert("L").save(mask_p)
    repaired.convert("RGB").save(rep_p)
    w, h = original.size
    cmp_img = Image.new("RGB", (w * 2 + 12, h), (18, 20, 26))
    cmp_img.paste(original.convert("RGB"), (0, 0))
    cmp_img.paste(repaired.convert("RGB"), (w + 12, 0))
    cmp_img.save(cmp_p, quality=92)
    # Measure exact untouched-pixel preservation outside mask==0
    o = np.asarray(original.convert("RGB"), dtype=np.int16)
    r = np.asarray(repaired.convert("RGB"), dtype=np.int16)
    m = np.asarray(mask.convert("L"))
    outside = (m == 0)
    max_diff_outside = int(np.abs(o[outside] - r[outside]).max()) if outside.any() else 0
    return {
        "original": str(orig_p), "mask": str(mask_p), "repaired": str(rep_p), "comparison": str(cmp_p),
        "maxPixelDiffOutsideMask": max_diff_outside,
        "preservedOutsideVerbatim": max_diff_outside == 0,
    }
