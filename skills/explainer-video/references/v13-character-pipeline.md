# Studio V13 — Character Pipeline, MPFB2 Fix & Indian Wardrobe

## Clean MPFB2 Bake Fix (Zero Leaked Macro Keys)
- **Root cause found:** `bpy.ops.mpfb.delete_helpers()` internally re-applies `$md-*` macro detail keys, causing accessories and body heights to diverge or leak macro shape keys into GLBs.
- **Fix (`core/render/blender/build-indian-wardrobe-v13.py`):** Equip accessories and add `rig.mixamo`, load all **34 real MPFB2 facial expression shape keys**, run `delete_helpers()`, then surgically bake `$md-*` deltas into `Basis` + every expression key with NumPy and delete all `$md-*` keys (`leakedMacroKeys: []`).
- **Verified character GLBs (`core/qc/verify-mpfb-glb.mjs`):**
  - `assets/characters/mpfb_indian_male_kurta_dhoti.glb` (`1.818m`, `52` Mixamo bones, `34` expressions)
  - `assets/characters/mpfb_indian_male_kurta_pajama.glb` (`1.818m`, `52` Mixamo bones, `34` expressions)
  - `assets/characters/mpfb_indian_female_saree.glb` (`1.646m`, `52` Mixamo bones, `34` expressions)
  - `assets/characters/mpfb_indian_female_salwar_dupatta.glb` (`1.646m`, `52` Mixamo bones, `34` expressions)

## Indian Wardrobe Catalog (`core/assets/indian-wardrobe-v13.mjs`)
- **Installed CC0-1.0 project-original GLBs (`assets/wardrobe/indian/manifest.json`):** `kurta_male.glb`, `pajama_male.glb`, `dhoti_male.glb`, `saree_female.glb`, `salwar_suit_female.glb`, `dupatta_female.glb` (`qualityTier: "procedural_base_needs_cloth_polish"` — shoulder caps and saree pallu need artistic cloth polish before close-up hero shots).
- **Still pending (`installed: false`):** `school_uniform`, `mythic_armour`.
- **MPFB2 system CC0:** `male_casual_cc0`, `female_casual_cc0`, `office_formal`.
