/**
 * explainer-video · core/assets/indian-wardrobe-v13.mjs
 * Indian & contemporary wardrobe registry with verified CC0-1.0 GLB paths & honest quality tags.
 */
export const WARDROBE_CATALOG_V13 = Object.freeze({
  male_casual_cc0:   { id: "male_casual_cc0",   gender: "male",   cultures: ["modern_india", "urban", "global"], asset: "Male casualsuit03 + Shoes02", license: "CC0-1.0", installed: true, qualityTier: "mpfb_system_cc0" },
  female_casual_cc0: { id: "female_casual_cc0", gender: "female", cultures: ["modern_india", "urban", "global"], asset: "Female casualsuit02 + Shoes04", license: "CC0-1.0", installed: true, qualityTier: "mpfb_system_cc0" },
  kurta_pajama:      { id: "kurta_pajama",      gender: "male",   cultures: ["rural_india", "modern_india", "festive", "historical"], asset: "assets/characters/mpfb_indian_male_kurta_pajama.glb", standaloneGlbs: ["assets/wardrobe/indian/kurta_male.glb", "assets/wardrobe/indian/pajama_male.glb"], license: "CC0-1.0 (project-original Blender build)", installed: true, qualityTier: "procedural_base_needs_cloth_polish" },
  dhoti_kurta:       { id: "dhoti_kurta",       gender: "male",   cultures: ["rural_india", "mythology", "historical"], asset: "assets/characters/mpfb_indian_male_kurta_dhoti.glb", standaloneGlbs: ["assets/wardrobe/indian/kurta_male.glb", "assets/wardrobe/indian/dhoti_male.glb"], license: "CC0-1.0 (project-original Blender build)", installed: true, qualityTier: "procedural_base_needs_cloth_polish" },
  saree:             { id: "saree",             gender: "female", cultures: ["rural_india", "modern_india", "festive"], asset: "assets/characters/mpfb_indian_female_saree.glb", standaloneGlbs: ["assets/wardrobe/indian/saree_female.glb"], license: "CC0-1.0 (project-original Blender build)", installed: true, qualityTier: "procedural_base_needs_cloth_polish" },
  salwar_suit:       { id: "salwar_suit",       gender: "female", cultures: ["rural_india", "modern_india", "everyday"], asset: "assets/characters/mpfb_indian_female_salwar_dupatta.glb", standaloneGlbs: ["assets/wardrobe/indian/salwar_suit_female.glb"], license: "CC0-1.0 (project-original Blender build)", installed: true, qualityTier: "procedural_base_needs_cloth_polish" },
  dupatta:           { id: "dupatta",           gender: "female", cultures: ["rural_india", "festive"], asset: "assets/wardrobe/indian/dupatta_female.glb", standaloneGlbs: ["assets/wardrobe/indian/dupatta_female.glb"], license: "CC0-1.0 (project-original Blender build)", installed: true, qualityTier: "procedural_base_needs_cloth_polish" },
  school_uniform:    { id: "school_uniform",    gender: "any",    cultures: ["school", "india"], asset: null, license: "pending_custom_or_cc0", installed: false },
  office_formal:     { id: "office_formal",     gender: "any",    cultures: ["office", "urban"], asset: "Male casualsuit06", license: "CC0-1.0", installed: true, qualityTier: "mpfb_system_cc0" },
  mythic_armour:     { id: "mythic_armour",     gender: "any",    cultures: ["mythology", "historical"], asset: null, license: "pending_original_blender_build", installed: false },
});

export function checkWardrobeSuitability({ wardrobeId, setting = "modern_india", allowMissing = false } = {}) {
  const w = WARDROBE_CATALOG_V13[wardrobeId];
  if (!w) return { ok: false, reason: `unknown_wardrobe:${wardrobeId}` };
  if (!w.cultures.includes(setting) && !w.cultures.includes("global")) {
    return { ok: false, reason: `culturally_mismatched:${wardrobeId}_for_${setting}` };
  }
  if (!w.installed && !allowMissing) {
    return { ok: false, reason: `missing_asset:${wardrobeId}_do_not_substitute_futuristic_or_western_tux` };
  }
  return { ok: true, wardrobe: w };
}
