/**
 * explainer-video · core/production/prompt-compiler-v18.mjs
 * Dual-tokenizer SDXL prompt compiler with 10 holistic facial-acting presets
 * and 7 cinematography presets. Prevents silent CLIP-L / OpenCLIP-G 77-token truncation.
 */
import { CLIP_MAX_TOKENS, estimateClipTokens } from "./prompt-manager-v17.mjs";

export const EXPRESSION_PRESETS_V18 = Object.freeze({
  neutral: "calm neutral expression, relaxed brows, natural resting lips, steady gaze",
  genuine_happiness: "genuine joyful laugh-smile, raised cheeks, deep crow's-feet around eyes, warm crinkling eyelids, relaxed open smile, natural teeth",
  sadness: "visibly sad concerned expression, inner eyebrows pulled upward and furrowed, glistening downcast eyes, slightly lowered head, closed downward-curved mouth, heavy shoulders",
  anger: "intense restrained anger, deeply knitted lowered eyebrows, narrowed sharp eyes, tense jaw, pressed tight lips, squared shoulders",
  fear: "startled fearful expression, raised wide eyebrows, tense open eyelids, slightly parted mouth, pulled-back shoulders",
  surprise: "authentic surprise, arched eyebrows, widened eyes, slightly open mouth, lifted chin",
  confusion: "puzzled questioning look, one brow slightly raised, squinted eyes, slightly tilted head, parted lips",
  sarcasm: "subtle wry smirk, half-lidded eyes, one raised eyebrow, asymmetric closed smile",
  emotional_restraint: "quietly held-back emotion, glistening eyes, firm set jaw, subtle brow tension, composed posture",
  serious_conversation: "earnest serious expression, focused direct eye contact, level furrowed brows, relaxed closed mouth, attentive leaning posture",
});

export const CINEMATOGRAPHY_PRESETS_V18 = Object.freeze({
  "24mm_establishing": "24mm wide establishing documentary photograph, deep environmental depth",
  "35mm_environmental": "35mm environmental documentary portrait, natural spatial context",
  "50mm_conversation": "50mm natural documentary conversation film still, balanced perspective",
  "85mm_emotional_portrait": "85mm intimate portrait photograph, soft shallow depth of field",
  medium_two_shot: "35mm medium two-shot film still, balanced left-right framing, natural eye line",
  over_the_shoulder: "50mm over-the-shoulder dialogue frame, soft foreground blur",
  full_body_walking: "35mm full-body head-to-toe candid photograph, feet and ground clearly visible",
});

export const BASE_NEGATIVE_V18 =
  "wooden mannequin, doll, plastic skin, painterly, oil painting, illustration, cartoon, anime, double bindi, extra bindi, extra fingers, deformed hands, extra limbs, distorted face, floating feet, blurry, watermark, text, western suit";

export function compileSdxlPromptV18({
  identity = "",
  pose = "",
  expression = "neutral",
  customExpression = "",
  wardrobe = "",
  objects = "",
  environment = "",
  cameraPreset = "50mm_conversation",
  composition = "",
  lighting = "soft natural directional daylight, realistic shadows",
  texture = "Kodak Portra 35mm documentary photograph, real skin pores, authentic fabric weave",
  negativeExtra = "",
} = {}) {
  const exprText = customExpression || EXPRESSION_PRESETS_V18[expression] || EXPRESSION_PRESETS_V18.neutral;
  const camText = CINEMATOGRAPHY_PRESETS_V18[cameraPreset] || CINEMATOGRAPHY_PRESETS_V18["50mm_conversation"];

  // High-priority subject/pose/expression/wardrobe -> CLIP-L (prompt)
  const prompt = [identity, pose, exprText, wardrobe, objects]
    .map((s) => String(s || "").trim()).filter(Boolean).join(", ");

  // Environment/camera/composition/lighting/texture -> OpenCLIP-G (prompt_2)
  const prompt_2 = [environment, camText, composition, lighting, texture]
    .map((s) => String(s || "").trim()).filter(Boolean).join(", ");

  const negative_prompt = [BASE_NEGATIVE_V18, negativeExtra]
    .map((s) => String(s || "").trim()).filter(Boolean).join(", ");

  const t1 = estimateClipTokens(prompt);
  const t2 = estimateClipTokens(prompt_2);
  const tn = estimateClipTokens(negative_prompt);
  const warnings = [];
  if (t1 > CLIP_MAX_TOKENS) warnings.push(`prompt_1_may_exceed_75_tokens:${t1}`);
  if (t2 > CLIP_MAX_TOKENS) warnings.push(`prompt_2_may_exceed_75_tokens:${t2}`);
  if (tn > CLIP_MAX_TOKENS) warnings.push(`negative_may_exceed_75_tokens:${tn}`);

  return {
    schemaVersion: "18.0.0",
    prompt,
    prompt_2,
    negative_prompt,
    expression,
    cameraPreset,
    estimatedTokens: { clip_l: t1, openclip_g: t2, negative: tn },
    clipLimit: CLIP_MAX_TOKENS,
    warnings,
    ok: warnings.length === 0,
    opticsDisclaimer: "Lens descriptions are creative guidance, not physically simulated camera optics.",
  };
}
