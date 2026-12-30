/**
 * explainer-video · core/production/scene-continuity-v19.mjs
 * Scene Bible V19 extending V17/V18 with persistent camera positions, prop transforms,
 * lighting direction, character screen direction, and 180-degree dialogue axis checks.
 */
export function buildCourtyardSceneBibleV19() {
  return {
    schemaVersion: "19.0.0",
    locationId: "north_indian_village_courtyard_v19",
    referenceImage: "projects/studio-v16-stills/sdxl-benchmark/04_indian_village.png",
    referenceSha256: "492900062da74653f52cb29b0546df13172aac52728552e572b2710de66fa586",
    timeOfDay: "early_morning_golden_hour_0730",
    lightingDirection: "warm_sun_upper_left_azimuth_minus_42deg_elevation_38deg",
    palette: ["#C67B48", "#8F4E2B", "#D9AA75", "#4E6A2C", "#241914"],
    anchors: {
      doorway: { wall: "north_center", screenX: 0.56, description: "carved open wooden doorway with stone step" },
      window: { wall: "north_left_of_door", screenX: 0.44, description: "small square dark recessed window" },
      neemTree: { position: "upper_left_and_right_doorway", shadows: "dappled_on_left_wall" },
      clayPotsLeft: { cluster: "west_wall_base", screenX: [0.14, 0.34] },
      clayPotsRight: { cluster: "east_wall_base", screenX: [0.64, 0.96] },
    },
    propTransforms: [
      { propId: "charpai", positionM: [0.05, 0.0, 0.0], rotationDeg: [0, 0, -24], scale: 1.0, asset: "assets/props/v19/charpai.glb", groundAligned: true },
    ],
    dialogueAxis180: {
      lineOfActionDeg: 0, // Raghav on screen-LEFT facing RIGHT; Meera on screen-RIGHT facing LEFT
      characterA: { id: "raghav_elder_farmer_v18", screenSide: "left", gazeDirection: "screen_right" },
      characterB: { id: "meera_indian_woman_v18", screenSide: "right", gazeDirection: "screen_left" },
    },
    shotReverseShotPlan: [
      { shotId: "SR1", type: "wide_establishing", cameraSide: "south_center", axisValid: true },
      { shotId: "SR2", type: "medium_two_shot", cameraSide: "south_center", axisValid: true },
      { shotId: "SR3", type: "male_ots_to_female", cameraSide: "south_left", gazeTarget: "screen_left", axisValid: true },
      { shotId: "SR4", type: "female_reverse_to_male", cameraSide: "south_right", gazeTarget: "screen_right", axisValid: true },
    ],
    cameraMatchDisclaimer: "Approximate perspective camera matching; NOT verified photogrammetric 3D multi-view reconstruction.",
  };
}

export function validateDialogueAxis(sceneBible, shot) {
  const axis = sceneBible?.dialogueAxis180;
  if (!axis || !shot) return { ok: false, reason: "missing_scene_or_shot" };
  const crossed = shot.cameraSide === "north_behind_axis" || shot.crossesLine === true;
  if (crossed && !shot.intentionalAxisBreak) {
    return { ok: false, reason: "violates_180_degree_dialogue_axis", shotId: shot.shotId };
  }
  return { ok: true, shotId: shot.shotId, axisDeg: axis.lineOfActionDeg };
}
