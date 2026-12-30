/**
 * explainer-video · core/production/character-dna-v23.mjs
 * Immutable Character DNA Registry separating CHARACTER_ID from WARDROBE_ID.
 * Master references are never overwritten by newly generated frames; generated
 * outputs require independent QA + human approval before promotion.
 */
export const WARDROBE_REGISTRY_V23 = Object.freeze({
  rural_kurta_dhoti_v1: Object.freeze({
    wardrobeId: "rural_kurta_dhoti_v1",
    garments: "plain off-white buttoned handloom cotton kurta with rolled sleeves and traditional cream cotton dhoti",
    colors: ["#EAE3D2", "#DDD4C1"],
    footwear: "worn dark brown leather kolhapuri sandals",
    accessories: "none (bareheaded, no turban, no pagri)",
    silhouette: "straight loose knee-length kurta over pleated dhoti",
  }),
  teal_cotton_saree_v1: Object.freeze({
    wardrobeId: "teal_cotton_saree_v1",
    garments: "deep teal handloom cotton saree with woven antique-gold zari border and warm cream fitted cotton blouse",
    colors: ["#115B58", "#E5DAC6", "#C8A44A"],
    footwear: "simple brown leather flat sandals",
    accessories: "ONE single small round red bindi centered on forehead, thin red sindoor, small antique-gold jhumka earrings, subtle nose ring",
    silhouette: "classic draped pleated cotton saree pallu over left shoulder",
  }),
  modern_studio_casual_v1: Object.freeze({
    wardrobeId: "modern_studio_casual_v1",
    garments: "tailored muted olive cotton button-down shirt with rolled cuffs and dark charcoal chinos",
    colors: ["#4D5D48", "#2B2F36"],
    footwear: "dark brown leather loafers",
    accessories: "simple silver wristwatch",
    silhouette: "modern tailored adult casual",
  }),
});

export const CHARACTER_DNA_V23 = Object.freeze({
  raghav_dna: Object.freeze({
    character_id: "raghav_dna",
    name: "Raghav",
    ageAppearance: "62-68 years old North Indian farmer",
    bodyProportions: { heightCm: 172, build: "lean wiry adult", headToBodyRatio: 7.5 },
    hairAndFacialHair: "short thinning salt-and-pepper grey hair (bareheaded), bushy trimmed grey-white moustache, short grey stubble beard",
    skinAppearance: "aged medium-deep wheatish skin, deep forehead creases, natural pores",
    distinguishingFeatures: "prominent straight nose, expressive deep-set dark brown eyes, weathered ears",
    defaultWardrobeId: "rural_kurta_dhoti_v1",
    immutableMasterRefs: Object.freeze({
      front: "projects/studio-v16-stills/sdxl-benchmark/01_indian_male_portrait.png",
      frontSha256: "02c17a13661361d746fbce2d78db11876138d9025eae8933941aa9c104e25586",
      sideProfile: "projects/studio-v18-stills/character-benchmark/ab_profile_ip040.png",
      fullBodyCandidate: "projects/studio-v19-stills/composition-benchmark/06_walking_wardrobe_locked.png",
      approvedExpressions: ["projects/studio-v18-stills/character-benchmark/01_male_front.png"],
    }),
    provenance: "V16/V18/V19 fictional photographic references (Apache-2.0 stack, NO InsightFace)",
    masterApprovalStatus: "LOCKED_READONLY_MASTER",
  }),
  meera_dna: Object.freeze({
    character_id: "meera_dna",
    name: "Meera",
    ageAppearance: "28-33 years old North Indian woman",
    bodyProportions: { heightCm: 160, build: "average graceful adult", headToBodyRatio: 7.4 },
    hairAndFacialHair: "thick dark wavy hair parted in center with thin red sindoor, loosely tied back",
    skinAppearance: "warm natural wheatish skin with realistic subtle pores",
    distinguishingFeatures: "almond dark brown eyes, single small round red bindi, antique-gold jhumka earrings",
    defaultWardrobeId: "teal_cotton_saree_v1",
    immutableMasterRefs: Object.freeze({
      front: "projects/studio-v16-stills/sdxl-benchmark/02_indian_female_portrait.png",
      frontSha256: "9131a1a678fc89cd17867b32dceca848250bb247126b43ea5de214fab583dbb1",
      sideProfile: null,
      fullBodyCandidate: null,
      approvedExpressions: [
        "projects/studio-v18-stills/character-benchmark/05_female_happy.png",
        "projects/studio-v18-stills/character-benchmark/06_female_sad.png",
        "projects/studio-v18-stills/character-benchmark/06b_female_serious.png",
      ],
    }),
    provenance: "V16/V18 fictional photographic references (Apache-2.0 stack, NO InsightFace)",
    masterApprovalStatus: "LOCKED_READONLY_MASTER",
  }),
  arjun_modern_dna: Object.freeze({
    character_id: "arjun_modern_dna",
    name: "Arjun",
    ageAppearance: "30-35 years old contemporary Indian architect",
    bodyProportions: { heightCm: 176, build: "medium athletic adult", headToBodyRatio: 7.5 },
    hairAndFacialHair: "neat short black hair, light trimmed stubble beard",
    skinAppearance: "warm wheatish skin, natural modern studio lighting",
    distinguishingFeatures: "rectangular thin tortoise eyeglasses",
    defaultWardrobeId: "modern_studio_casual_v1",
    immutableMasterRefs: Object.freeze({
      front: null, // Holdout/generalization character created cleanly in Shot 12
      sideProfile: null,
      fullBodyCandidate: null,
      approvedExpressions: [],
    }),
    provenance: "V23 generalization holdout character (unrelated modern environment)",
    masterApprovalStatus: "PENDING_FIRST_GENERATION",
  }),
});

export function resolveCharacterPackageV23(characterId, wardrobeIdOverride = null) {
  const dna = CHARACTER_DNA_V23[characterId];
  if (!dna) throw new Error(`Unknown character_id: ${characterId}`);
  const wid = wardrobeIdOverride || dna.defaultWardrobeId;
  const wardrobe = WARDROBE_REGISTRY_V23[wid];
  if (!wardrobe) throw new Error(`Unknown wardrobe_id: ${wid}`);
  return { dna, wardrobe, mutableMasterOverwriteAllowed: false };
}
