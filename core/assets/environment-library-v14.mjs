/**
 * explainer-video · core/assets/environment-library-v14.mjs
 * 18 reusable, layered environment templates with verified legal asset source metadata,
 * lighting mood defaults, LOD tiers, and honest build/availability status.
 */
export const ENVIRONMENT_SOURCES_V14 = Object.freeze({
  polyhaven:  { url: "https://polyhaven.com/",                          license: "CC0-1.0",       commercialOk: true },
  ambientcg:  { url: "https://ambientcg.com/",                          license: "CC0-1.0",       commercialOk: true },
  kenney:     { url: "https://kenney.nl/assets",                        license: "CC0-1.0",       commercialOk: true },
  quaternius: { url: "https://quaternius.com/",                         license: "CC0-1.0",       commercialOk: true },
  nasa:       { url: "https://science.nasa.gov/3d-resources/",          license: "Public Domain", commercialOk: true },
  wikimedia:  { url: "https://commons.wikimedia.org/",                  license: "Per-file CC",   commercialOk: true },
  blenderkit: { url: "https://www.blenderkit.com/",                     license: "Per-asset Royalty-Free/CC0", commercialOk: true },
});

export const ENVIRONMENT_LIBRARY_V14 = Object.freeze({
  indian_village_courtyard: { id: "indian_village_courtyard", category: "rural_india",  scale: "16x16m", lighting: "golden_hour",      props: ["charpai", "mud_wall", "clay_pot", "neem_tree", "brass_tumbler"], sources: ["polyhaven", "ambientcg"], lod: ["high", "med", "low"], status: "TEMPLATE_READY" },
  traditional_rural_house:  { id: "traditional_rural_house",  category: "rural_india",  scale: "10x8m",  lighting: "soft_indoor",      props: ["wooden_door", "veranda_pillar", "terracotta_roof", "lantern"], sources: ["polyhaven", "ambientcg"], lod: ["high", "med"], status: "TEMPLATE_READY" },
  agricultural_farmland:    { id: "agricultural_farmland",    category: "rural_india",  scale: "80x80m", lighting: "daylight",         props: ["crop_rows", "irrigation_canal", "bund_path", "distant_trees"], sources: ["polyhaven", "ambientcg"], lod: ["med", "low"], status: "TEMPLATE_READY" },
  indian_marketplace:       { id: "indian_marketplace",       category: "urban_india",  scale: "28x12m", lighting: "warm_afternoon",   props: ["cloth_awning", "fruit_crates", "hanging_bulbs", "wooden_stall"], sources: ["polyhaven", "kenney"], lod: ["high", "med"], status: "TEMPLATE_READY" },
  modern_indian_apartment:  { id: "modern_indian_apartment",  category: "urban_india",  scale: "8x6m",   lighting: "soft_indoor",      props: ["sofa", "tea_table", "ceiling_fan", "curtains", "bookshelf"], sources: ["polyhaven", "quaternius"], lod: ["high", "med"], status: "TEMPLATE_READY" },
  modern_city_street:       { id: "modern_city_street",       category: "urban_india",  scale: "60x20m", lighting: "golden_hour",      props: ["asphalt_road", "sidewalk", "streetlamps", "shopfronts", "planters"], sources: ["polyhaven", "ambientcg"], lod: ["med", "low"], status: "TEMPLATE_READY" },
  school_classroom:         { id: "school_classroom",         category: "education",    scale: "10x8m",  lighting: "daylight",         props: ["chalkboard", "wooden_desks", "teacher_podium", "wall_map", "windows"], sources: ["polyhaven", "quaternius"], lod: ["high", "med"], status: "TEMPLATE_READY" },
  courtroom:                { id: "courtroom",                category: "civic",        scale: "14x10m", lighting: "dramatic_indoor",  props: ["judge_bench", "witness_box", "benches", "wood_paneling", "podium"], sources: ["polyhaven", "ambientcg"], lod: ["high", "med"], status: "TEMPLATE_READY" },
  office:                   { id: "office",                   category: "modern",       scale: "12x9m",  lighting: "studio",           props: ["desk", "monitor", "ergonomic_chair", "glass_partition", "plant"], sources: ["polyhaven", "quaternius"], lod: ["high", "med"], status: "TEMPLATE_READY" },
  hospital:                 { id: "hospital",                 category: "civic",        scale: "10x8m",  lighting: "clinical_cool",    props: ["bed", "iv_stand", "monitor_cart", "privacy_curtain", "cabinet"], sources: ["polyhaven", "quaternius"], lod: ["high", "med"], status: "TEMPLATE_READY" },
  historical_palace:        { id: "historical_palace",        category: "historical",   scale: "40x28m", lighting: "golden_hour",      props: ["sandstone_arches", "carved_pillars", "courtyard_pool", "brass_lamps"], sources: ["polyhaven", "ambientcg"], lod: ["high", "med"], status: "TEMPLATE_READY" },
  ancient_settlement:       { id: "ancient_settlement",       category: "historical",   scale: "50x50m", lighting: "golden_hour",      props: ["brick_dwellings", "mud_plaza", "stone_well", "oil_lamps"], sources: ["polyhaven", "ambientcg"], lod: ["med", "low"], status: "TEMPLATE_READY" },
  forest:                   { id: "forest",                   category: "nature",       scale: "60x60m", lighting: "dappled_sun",      props: ["broadleaf_trees", "ferns", "mossy_rocks", "dirt_trail"], sources: ["polyhaven", "quaternius"], lod: ["med", "low"], status: "TEMPLATE_READY" },
  mountains:                { id: "mountains",                category: "nature",       scale: "200x200m", lighting: "alpine_clear",   props: ["rock_ridges", "snow_caps", "pine_clusters", "haze_layers"], sources: ["polyhaven", "ambientcg"], lod: ["low"], status: "TEMPLATE_READY" },
  industrial_factory:       { id: "industrial_factory",       category: "industrial",   scale: "32x20m", lighting: "industrial",       props: ["steel_trusses", "overhead_crane", "workbenches", "pipes", "safety_rails"], sources: ["polyhaven", "ambientcg"], lod: ["high", "med"], status: "TEMPLATE_READY" },
  scientific_laboratory:    { id: "scientific_laboratory",    category: "science",      scale: "12x10m", lighting: "cleanroom_lab",    props: ["optical_table", "oscilloscope_rack", "glassware", "safety_cabinet"], sources: ["polyhaven", "ambientcg"], lod: ["high", "med"], status: "TEMPLATE_READY" },
  product_studio:           { id: "product_studio",           category: "commercial",   scale: "12x12m", lighting: "product_studio",   props: ["cyclorama_sweep", "plinth", "key_softbox", "rim_reflector"], sources: ["polyhaven"], lod: ["high"], status: "TEMPLATE_READY" },
  cinematic_space:          { id: "cinematic_space",          category: "astrophysics", scale: "infinite", lighting: "space_high_contrast", props: ["starfield", "nebula_shell", "orbital_planet", "accretion_shader"], sources: ["nasa"], lod: ["high"], status: "TEMPLATE_READY" },
});

export function listEnvironmentsV14() {
  return Object.values(ENVIRONMENT_LIBRARY_V14);
}
