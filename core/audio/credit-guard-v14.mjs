/**
 * explainer-video · core/audio/credit-guard-v14.mjs
 * Strict ElevenLabs character-budget guard counting BOTH spoken text AND inline [audio tags]!
 * Prevents surprise charges (e.g., V13 audition: 277 spoken + 39 inline tags = 316 billed chars)
 * and forbids silent substitution with edge_tts when ElevenLabs is requested.
 */
export function countBillableChars(text = "") {
  const raw = String(text || "");
  const spoken = raw.replace(/\[[^\]]+\]\s*/g, "");
  return {
    rawBillableChars: raw.length,
    spokenChars: spoken.length,
    inlineTagChars: raw.length - spoken.length,
  };
}

export function checkElevenLabsBudget({
  requests = [],
  approved = false,
  maxBillableChars = null,
  fallbackEngine = null,
  estimatedRetryFactor = 1.0,
  cachedRequestIds = [],
} = {}) {
  const cachedSet = new Set(cachedRequestIds);
  const totals = requests.reduce(
    (acc, r) => {
      const txt = r?.payload?.text ?? r?.text ?? "";
      const c = countBillableChars(txt);
      if (r?.id && cachedSet.has(r.id)) {
        acc.cachedSkippedChars += c.rawBillableChars;
        return acc;
      }
      acc.rawBillableChars += c.rawBillableChars;
      acc.spokenChars += c.spokenChars;
      acc.inlineTagChars += c.inlineTagChars;
      return acc;
    },
    { rawBillableChars: 0, spokenChars: 0, inlineTagChars: 0, cachedSkippedChars: 0 }
  );
  const projectedWithRetries = Math.ceil(totals.rawBillableChars * Math.max(1.0, Number(estimatedRetryFactor) || 1.0));

  const blockers = [];
  if (!approved) blockers.push("explicit_user_approval_required");
  if (typeof maxBillableChars !== "number" || maxBillableChars <= 0) {
    blockers.push("max_billable_chars_budget_required");
  } else if (projectedWithRetries > maxBillableChars) {
    blockers.push(`budget_exceeded:${projectedWithRetries}>${maxBillableChars}`);
  }
  if (fallbackEngine === "edge" || fallbackEngine === "edge_tts") {
    blockers.push("silent_edge_tts_substitution_forbidden");
  }
  return { ok: blockers.length === 0, ...totals, projectedWithRetries, maxBillableChars, blockers };
}
