/**
 * explainer-video · core/assets/environment-library-v12.mjs
 * V12 Cinematic Environment Library covering ALL 8 core storytelling categories
 * (भारतीय गाँव, आधुनिक शहर, घर और कार्यालय, जंगल और पर्वत, प्राचीन महल,
 * पौराणिक युद्धभूमि, विद्यालय, न्यायालय) + lighting moods & color-grade presets.
 */

export const LIGHTING_MOODS_V12 = Object.freeze({
  golden_hour:    { key: "#FFD29D", keyI: 2.6, fill: "#8BB8F8", fillI: 0.95, rim: "#FFAD66", rimI: 1.9, hemiTop: "#FFE4B5", hemiBot: "#4A3222", fog: "#C89D7C", fogDensity: 0.018, exposure: 1.06, grade: "warm_cinema" },
  daylight:       { key: "#FFF4E0", keyI: 2.4, fill: "#A5D0FF", fillI: 1.10, rim: "#FFFFFF", rimI: 1.2, hemiTop: "#DCEBFF", hemiBot: "#5A4A38", fog: "#BBD4EC", fogDensity: 0.010, exposure: 1.02, grade: "neutral_natural" },
  dusk_emotional: { key: "#FFA77A", keyI: 2.1, fill: "#6C8EDB", fillI: 1.05, rim: "#F59E0B", rimI: 1.7, hemiTop: "#B794C8", hemiBot: "#2C2230", fog: "#5C4766", fogDensity: 0.022, exposure: 1.04, grade: "teal_amber" },
  night_lantern:  { key: "#FDBA74", keyI: 2.2, fill: "#3B5998", fillI: 0.72, rim: "#93C5FD", rimI: 1.3, hemiTop: "#1E293B", hemiBot: "#241914", fog: "#0E1629", fogDensity: 0.028, exposure: 1.08, grade: "night_warm" },
  epic_battle:    { key: "#FBBF24", keyI: 2.8, fill: "#DC2626", fillI: 0.85, rim: "#FEF08A", rimI: 2.1, hemiTop: "#78350F", hemiBot: "#1F130E", fog: "#6B4226", fogDensity: 0.026, exposure: 1.04, grade: "epic_bronze" },
  courtroom_soft: { key: "#FDE8CE", keyI: 2.1, fill: "#B8CEE0", fillI: 0.95, rim: "#E2E8F0", rimI: 1.0, hemiTop: "#E7DFD2", hemiBot: "#3A2B20", fog: "#2A2420", fogDensity: 0.008, exposure: 1.02, grade: "classic_drama" },
});

export const ENVIRONMENT_LIBRARY_V12 = Object.freeze({
  indian_village: {
    id: "indian_village", nameHi: "भारतीय गाँव", defaultMood: "golden_hour",
    hdri: "assets/cache/polyhaven/hdris/bloem_field_sunrise/1k/bloem_field_sunrise_1k.hdr",
    textures: ["dark_wood", "beige_wall_001", "asphalt_02"],
    cachedProps: ["brass_pot_01", "dining_chair_02", "ceramic_vase_01"],
    heroElements: ["mud_brick_veranda", "terracotta_tiles", "banyan_tree", "charpai_cot", "earthen_matka", "distant_fields", "warm_dust_motes"],
    audioAmbience: "village_birds_breeze",
  },
  modern_city: {
    id: "modern_city", nameHi: "आधुनिक शहर", defaultMood: "dusk_emotional",
    hdri: "assets/cache/polyhaven/hdris/blouberg_sunrise_2/1k/blouberg_sunrise_2_1k.hdr",
    textures: ["asphalt_02", "metal_plate_02"], cachedProps: [],
    heroElements: ["asphalt_road", "glass_towers", "street_lamps", "traffic_bokeh"],
    audioAmbience: "city_traffic_soft",
  },
  home_office: {
    id: "home_office", nameHi: "घर और कार्यालय", defaultMood: "daylight",
    hdri: "assets/cache/polyhaven/hdris/blocky_photo_studio/1k/blocky_photo_studio_1k.hdr",
    textures: ["dark_wood", "beige_wall_001"],
    cachedProps: ["coffee_table_round_01", "dining_chair_02", "ceramic_vase_01", "alarm_clock_01"],
    heroElements: ["hardwood_floor", "plaster_wall", "window_light", "desk"],
    audioAmbience: "room_tone_warm",
  },
  forest_mountains: {
    id: "forest_mountains", nameHi: "जंगल और पर्वत", defaultMood: "golden_hour",
    hdri: "assets/cache/polyhaven/hdris/qwantani_sunrise_puresky/2k/qwantani_sunrise_puresky_2k.hdr",
    textures: ["dark_wood"], cachedProps: [],
    heroElements: ["layered_ridges", "pine_trees", "mist_planes", "sunbeams"],
    audioAmbience: "forest_wind_birds",
  },
  ancient_palace: {
    id: "ancient_palace", nameHi: "प्राचीन महल", defaultMood: "night_lantern",
    hdri: "assets/cache/polyhaven/hdris/blouberg_sunrise_2/1k/blouberg_sunrise_2_1k.hdr",
    textures: ["beige_wall_001", "dark_wood", "leather_red_02"],
    cachedProps: ["brass_pot_01", "ceramic_vase_01"],
    heroElements: ["carved_pillars", "arched_corridor", "brass_diyas", "royal_drapes"],
    audioAmbience: "palace_reverb_echo",
  },
  mythic_battlefield: {
    id: "mythic_battlefield", nameHi: "पौराणिक युद्धभूमि (महाभारत)", defaultMood: "epic_battle",
    hdri: "assets/cache/polyhaven/hdris/qwantani_sunrise_puresky/2k/qwantani_sunrise_puresky_2k.hdr",
    textures: ["asphalt_02", "metal_plate"], cachedProps: [],
    heroElements: ["dusty_plain", "war_banners", "chariot_silhouettes", "ember_haze", "dramatic_horizon"],
    audioAmbience: "epic_wind_drums_distant",
  },
  school: {
    id: "school", nameHi: "विद्यालय", defaultMood: "daylight",
    hdri: "assets/cache/polyhaven/hdris/blocky_photo_studio/1k/blocky_photo_studio_1k.hdr",
    textures: ["dark_wood", "beige_wall_001"], cachedProps: ["dining_chair_02"],
    heroElements: ["blackboard", "wooden_desks", "sunlit_windows", "wall_clock"],
    audioAmbience: "classroom_room_tone",
  },
  courtroom: {
    id: "courtroom", nameHi: "न्यायालय", defaultMood: "courtroom_soft",
    hdri: "assets/cache/polyhaven/hdris/blocky_photo_studio/1k/blocky_photo_studio_1k.hdr",
    textures: ["dark_wood", "leather_red_02", "beige_wall_001"],
    cachedProps: ["dining_chair_02"],
    heroElements: ["wood_panel_walls", "judge_bench", "witness_box", "brass_scales"],
    audioAmbience: "court_hall_tone",
  },
});

export function listV12Environments() {
  return Object.values(ENVIRONMENT_LIBRARY_V12);
}
