/**
 * explainer-video · core/assets/environment-templates.mjs
 * Ten reusable real-world-scale V10 environment templates referencing cached CC0 PBR
 * textures, HDRIs, and glTF props (zero primitive-box substitutes reported as realistic).
 */

export const ENVIRONMENT_TEMPLATES_V10 = Object.freeze({
  indian_living_room: {
    id: "indian_living_room", label: "Indian Living Room", dimensionsM: [5.2, 3.0, 4.8],
    hdri: "assets/cache/polyhaven/hdris/blocky_photo_studio/1k/blocky_photo_studio_1k.hdr",
    pbr: ["dark_wood", "beige_wall_001"],
    cachedProps: ["coffee_table_round_01", "dining_chair_02", "ceramic_vase_01"],
    missingHeroAssets: ["indian_sofa_3seater", "framed_wall_art", "curtains"],
  },
  indian_kitchen: {
    id: "indian_kitchen", label: "Indian Kitchen", dimensionsM: [4.0, 2.9, 3.6],
    hdri: "assets/cache/polyhaven/hdris/blocky_photo_studio/1k/blocky_photo_studio_1k.hdr",
    pbr: ["dark_wood", "beige_wall_001"],
    cachedProps: ["brass_pot_01"],
    missingHeroAssets: ["stainless_sink_basin", "gas_stove_3burner", "steel_utensil_rack"],
  },
  bedroom: {
    id: "bedroom", label: "Bedroom", dimensionsM: [4.2, 2.9, 4.0],
    hdri: "assets/cache/polyhaven/hdris/blocky_photo_studio/1k/blocky_photo_studio_1k.hdr",
    pbr: ["dark_wood", "beige_wall_001"],
    cachedProps: ["alarm_clock_01", "dining_chair_02"],
    missingHeroAssets: ["wooden_bed_with_blanket", "bedside_lamp", "wardrobe"],
  },
  office: {
    id: "office", label: "Modern Office", dimensionsM: [6.0, 3.0, 5.0],
    hdri: "assets/cache/polyhaven/hdris/blocky_photo_studio/1k/blocky_photo_studio_1k.hdr",
    pbr: ["dark_wood", "beige_wall_001", "metal_plate_02"],
    cachedProps: ["dining_chair_02"],
    missingHeroAssets: ["office_desk", "laptop_glb", "monitor_dual"],
  },
  indian_street: {
    id: "indian_street", label: "Indian Street", dimensionsM: [18.0, 8.0, 14.0],
    hdri: "assets/cache/polyhaven/hdris/blouberg_sunrise_2/1k/blouberg_sunrise_2_1k.hdr",
    pbr: ["asphalt_02", "beige_wall_001"],
    cachedProps: [],
    missingHeroAssets: ["street_lamp", "auto_rickshaw", "shopfront_shutter"],
  },
  vegetable_market: {
    id: "vegetable_market", label: "Indian Vegetable Market (Sabzi Mandi)", dimensionsM: [10.0, 4.0, 8.0],
    hdri: "assets/cache/polyhaven/hdris/blouberg_sunrise_2/1k/blouberg_sunrise_2_1k.hdr",
    pbr: ["asphalt_02", "dark_wood"],
    cachedProps: ["brass_pot_01"],
    missingHeroAssets: ["realistic_tomato_potato_crates", "cloth_awning", "weighing_scale"],
  },
  restaurant: {
    id: "restaurant", label: "Restaurant / Cafe", dimensionsM: [8.0, 3.2, 7.0],
    hdri: "assets/cache/polyhaven/hdris/blocky_photo_studio/1k/blocky_photo_studio_1k.hdr",
    pbr: ["dark_wood", "leather_red_02"],
    cachedProps: ["coffee_table_round_01", "dining_chair_02", "ceramic_vase_01"],
    missingHeroAssets: ["table_cutlery_set", "pendant_lamps", "menu_board"],
  },
  cinematic_studio: {
    id: "cinematic_studio", label: "Cinematic Studio", dimensionsM: [12.0, 6.0, 12.0],
    hdri: "assets/cache/polyhaven/hdris/blocky_photo_studio/1k/blocky_photo_studio_1k.hdr",
    pbr: ["metal_plate", "asphalt_02"],
    cachedProps: ["coffee_table_round_01"],
    missingHeroAssets: [],
  },
  scientific_laboratory: {
    id: "scientific_laboratory", label: "Scientific Laboratory", dimensionsM: [8.0, 3.4, 7.0],
    hdri: "assets/cache/polyhaven/hdris/blocky_photo_studio/1k/blocky_photo_studio_1k.hdr",
    pbr: ["metal_plate_02", "blue_metal_plate"],
    cachedProps: ["euv-mirror-stage", "wafer-assembly", "optical-mirror"],
    missingHeroAssets: ["lab_glassware_rack"],
  },
  industrial_environment: {
    id: "industrial_environment", label: "Industrial Engineering Hall", dimensionsM: [16.0, 8.0, 16.0],
    hdri: "assets/cache/polyhaven/hdris/qwantani_sunrise_puresky/2k/qwantani_sunrise_puresky_2k.hdr",
    pbr: ["metal_plate", "metal_plate_02", "asphalt_02"],
    cachedProps: ["gear-assembly", "electric-motor", "machine-enclosure"],
    missingHeroAssets: [],
  },
});

export function listEnvironmentTemplates() {
  return Object.values(ENVIRONMENT_TEMPLATES_V10);
}
