/**
 * explainer-video · core/assets/character-registry.mjs
 * Central registry of verified rigged characters, Indian demographic presets,
 * wardrobe availability (honest about missing asset packs), and license enforcement.
 */
import fs from "node:fs";
import path from "node:path";

export const INDIAN_CHARACTER_PRESETS = Object.freeze({
  young_indian_male: Object.freeze({
    id: "young_indian_male", label: "Young Indian Male (25-32)", gender: "male", ageRange: [25, 32],
    targetHeight: 1.76, skinTint: "#B98362", defaultWardrobe: "shirt_jeans",
    recommendedBase: "rpm_male", mpfbPreset: "young_indian_male",
    supportedWardrobes: ["formal_suit", "casual_jacket"],
    missingWardrobes: ["kurta_pajama", "indian_homewear", "winter_jacket"],
  }),
  young_indian_female: Object.freeze({
    id: "young_indian_female", label: "Young Indian Female (23-30)", gender: "female", ageRange: [23, 30],
    targetHeight: 1.63, skinTint: "#C28C6B", defaultWardrobe: "casual_modern",
    recommendedBase: "michelle", mpfbPreset: "young_indian_female",
    supportedWardrobes: ["casual_modern_sporty"],
    missingWardrobes: ["saree", "salwar_suit", "indian_homewear", "winter_jacket"],
  }),
  mid_indian_male: Object.freeze({
    id: "mid_indian_male", label: "Middle-Aged Indian Male (35-50)", gender: "male", ageRange: [35, 50],
    targetHeight: 1.74, skinTint: "#A87454", defaultWardrobe: "formal_suit",
    recommendedBase: "rpm_male", mpfbPreset: "mid_indian_male",
    supportedWardrobes: ["formal_suit"],
    missingWardrobes: ["kurta_pajama", "shirt_trousers", "indian_homewear"],
  }),
  mid_indian_female: Object.freeze({
    id: "mid_indian_female", label: "Middle-Aged Indian Female (35-50)", gender: "female", ageRange: [35, 50],
    targetHeight: 1.60, skinTint: "#B07C5C", defaultWardrobe: "salwar_suit",
    recommendedBase: "mpfb_base", mpfbPreset: "mid_indian_female",
    supportedWardrobes: [],
    missingWardrobes: ["saree", "salwar_suit", "indian_homewear"],
  }),
  elder_indian_male: Object.freeze({
    id: "elder_indian_male", label: "Elderly Indian Male (60+)", gender: "male", ageRange: [60, 78],
    targetHeight: 1.69, skinTint: "#A37253", defaultWardrobe: "kurta_pajama",
    recommendedBase: "mpfb_base", mpfbPreset: "elder_indian_male",
    supportedWardrobes: [],
    missingWardrobes: ["kurta_pajama", "winter_shawl"],
  }),
  elder_indian_female: Object.freeze({
    id: "elder_indian_female", label: "Elderly Indian Female (60+)", gender: "female", ageRange: [60, 78],
    targetHeight: 1.56, skinTint: "#AA7859", defaultWardrobe: "saree",
    recommendedBase: "mpfb_base", mpfbPreset: "elder_indian_female",
    supportedWardrobes: [],
    missingWardrobes: ["saree", "winter_shawl"],
  }),
});

export const VERIFIED_BASE_RIGS = Object.freeze({
  rpm_male: Object.freeze({
    id: "rpm_male",
    filePath: "assets/cache/characters/rpm_male.glb",
    bones: 67,
    morphTargets: ["mouthOpen", "mouthSmile"],
    allowedAnimPacks: ["rpm_male_mocap"],
    license: "RPM Terms (non-redistributable sample)",
    redistributionAllowed: false,
    commercialRenderAllowed: true,
    hasWardrobe: true,
  }),
  michelle: Object.freeze({
    id: "michelle",
    filePath: "assets/cache/characters/michelle.glb",
    bones: 65,
    morphTargets: [],
    allowedAnimPacks: ["michelle_bundled"],
    license: "MIT",
    redistributionAllowed: true,
    commercialRenderAllowed: true,
    hasWardrobe: true,
  }),
  xbot: Object.freeze({
    id: "xbot",
    filePath: "assets/cache/characters/xbot.glb",
    bones: 67,
    morphTargets: [],
    allowedAnimPacks: ["xbot_bundled"],
    license: "MIT (Three.js r170 sample)",
    redistributionAllowed: true,
    commercialRenderAllowed: true,
    hasWardrobe: false,
  }),
  facecap: Object.freeze({
    id: "facecap",
    filePath: "assets/cache/characters/facecap.glb",
    bones: 0,
    morphTargets: ["ARKit_52"],
    allowedAnimPacks: [],
    license: "MIT (Three.js r170 sample)",
    redistributionAllowed: true,
    commercialRenderAllowed: true,
    hasWardrobe: false,
  }),
});

export function listCharacterRegistry(repoRoot = process.cwd()) {
  const rigs = Object.values(VERIFIED_BASE_RIGS).map((r) => ({
    ...r,
    present: fs.existsSync(path.join(repoRoot, r.filePath)),
    sizeBytes: fs.existsSync(path.join(repoRoot, r.filePath)) ? fs.statSync(path.join(repoRoot, r.filePath)).size : 0,
  }));
  return { presets: Object.values(INDIAN_CHARACTER_PRESETS), rigs };
}

export function checkAnimationLicenseCompatibility(rigId, animPackId) {
  const rig = VERIFIED_BASE_RIGS[rigId];
  if (!rig) return { ok: false, reason: `unknown_rig:${rigId}` };
  const ok = rig.allowedAnimPacks.includes(animPackId);
  return {
    ok,
    rigId,
    animPackId,
    reason: ok ? "compatible" : `license_or_skeleton_mismatch:${rigId}_cannot_use_${animPackId}`,
  };
}
