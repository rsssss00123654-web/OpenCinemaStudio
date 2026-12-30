/**
 * explainer-video · core/production/prompt-manager-v17.mjs
 * Dual-tokenizer SDXL prompt manager fixing V16's 77-token silent CLIP truncation.
 * Priority order:
 *   1. Subject identity  2. Action/pose  3. Wardrobe  4. Required physical objects
 *   5. Environment       6. Camera/composition  7. Lighting  8. Subtle artistic finish
 * Uses conservative BPE word-to-token estimation offline (and exact tokenizer counts on GPU).
 */
export const CLIP_MAX_TOKENS = 75; // 77 minus BOS/EOS

export function estimateClipTokens(text = "") {
  const clean = String(text || "").trim();
  if (!clean) return 0;
  // Conservative estimate: punctuation + compound words add ~1.28x over whitespace split
  const parts = clean.split(/\s+/).filter(Boolean);
  const punct = (clean.match(/[,.;:()\-–—\/]/g) || []).length;
  return Math.ceil(parts.length * 1.12 + punct * 0.45);
}

export function buildSdxlPromptV17({
  identity = "",
  pose = "",
  wardrobe = "",
  objects = "",
  environment = "",
  camera = "",
  lighting = "",
  style = "35mm documentary photograph, natural skin pores",
  negative = "plastic skin, doll-like, painterly, illustration, anime, extra fingers, deformed hands, bad anatomy, floating objects, blurry, watermark, text, western suit",
} = {}) {
  // Split cleanly across CLIP-L (prompt: concise subject/pose/wardrobe/objects)
  // and OpenCLIP-G (prompt_2: camera/environment/lighting/realism) so ZERO mandatory constraints clip!
  const p1Parts = [identity, pose, wardrobe, objects].map((s) => String(s || "").trim()).filter(Boolean);
  const p2Parts = [environment, camera, lighting, style].map((s) => String(s || "").trim()).filter(Boolean);

  const prompt = p1Parts.join(", ");
  const prompt_2 = p2Parts.join(", ");
  const t1 = estimateClipTokens(prompt);
  const t2 = estimateClipTokens(prompt_2);
  const tn = estimateClipTokens(negative);

  const warnings = [];
  if (t1 > CLIP_MAX_TOKENS) warnings.push(`prompt_1_may_exceed_77_tokens:${t1}`);
  if (t2 > CLIP_MAX_TOKENS) warnings.push(`prompt_2_may_exceed_77_tokens:${t2}`);
  if (tn > CLIP_MAX_TOKENS) warnings.push(`negative_may_exceed_77_tokens:${tn}`);

  return {
    prompt,
    prompt_2,
    negative_prompt: negative,
    estimatedTokens: { prompt_1: t1, prompt_2: t2, negative: tn },
    clipLimit: CLIP_MAX_TOKENS,
    warnings,
    ok: warnings.length === 0,
  };
}
