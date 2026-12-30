# V10 Character Pipeline

## Verified Local Base Rigs (`core/assets/character-registry.mjs`)
- **`rpm_male.glb`** (`67` bones, `mouthOpen` + `mouthSmile` morph targets, **`redistributionAllowed: false`**). Pair strictly with Ready Player Me mocap clips (`M_*.glb`).
- **`michelle.glb`** (`65` bones, MIT, `redistributionAllowed: true`). Drive exclusively with its own bundled `SambaDance` / `TPose` clips.
- **`mpfb_young_indian_*.glb`** (generated via isolated Blender `4.5.18 LTS` + **MPFB2 `v2.0.18`** — CC0-1.0 base mesh, `19,158` verts, `163` bones, `9` shape keys).
- **`facecap.glb`** (MIT, `52` ARKit blendshapes reference head).

## Indian Character Presets
Six presets are registered (`young_indian_male`, `young_indian_female`, `mid_indian_male`, `mid_indian_female`, `elder_indian_male`, `elder_indian_female`).

> **Honest Wardrobe Note:** Official MakeHuman clothing/hair/eyes/teeth/tongue asset packs are **not pre-downloaded** locally (`assetPacksPresent: false`). `character-validator.mjs` emits `wardrobe_pack_missing` warnings instead of silently substituting mismatched clothing.

## Usage
```js
import { createCharacterV10 } from "/core/runtime/character-system-v10.js";
const actor = createCharacterV10(gltf, { preset: "mid_indian_male", seed: 7 });
actor.updateV10(t, { emotionTimeline, viseme, headPos, lookAt });
```
Always validate cast diversity and license rules with `validateCastConsistency(cast)` before rendering.
