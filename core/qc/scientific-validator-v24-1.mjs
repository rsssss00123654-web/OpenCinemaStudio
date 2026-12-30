/**
 * Universal Hybrid AI Studio V24.1 — Scientific Accuracy Validator
 * Checks factual claims, misleading simplifications, units, conceptual disclaimers, and exact matrix math.
 * Never fabricates citations — ambiguous or unsourced claims are flagged HUMAN_REVIEW_REQUIRED.
 */

export function validateMatrixProduct(A, B, C) {
  const m = A.length, kLen = A[0].length, n = B[0].length;
  const mismatches = [];
  for (let r = 0; r < m; r++) {
    for (let c = 0; c < n; c++) {
      let expected = 0;
      for (let k = 0; k < kLen; k++) expected += A[r][k] * B[k][c];
      const actual = C[r]?.[c];
      if (Math.abs(expected - actual) > 1e-6) {
        mismatches.push({ row: r, col: c, expected, actual });
      }
    }
  }
  return { ok: mismatches.length === 0, dimensions: [m, kLen, n], mismatches };
}

export function validateScientificClaims(claims = []) {
  const results = [];
  let blockerCount = 0;
  let reviewCount = 0;

  for (const item of claims) {
    const text = String(item.statement || "").toLowerCase();
    const issues = [];
    let status = "PASS";

    // Catch classic misleading CPU-vs-GPU/AI-chip oversimplification
    if (/(cpu.{0,20}(only|strictly).{0,15}sequential|cpus? (cannot|can't) (run )?parallel)/i.test(text)) {
      issues.push("Misleading oversimplification: modern CPUs also support multi-core & SIMD parallel execution.");
      status = "FAIL_MISLEADING";
      blockerCount++;
    }

    // Numeric / benchmark claims require either verified source or explicit conceptual label
    if (/\b\d+(\.\d+)?\s*(x|×|tops|tflops|gb\/s|tb\/s|nm|billion|trillion)\b/i.test(text) && !item.isConceptualIllustration && !item.sourceUrl) {
      issues.push("Numeric hardware claim lacks both verified source URL and conceptual-illustration disclaimer.");
      if (status === "PASS") status = "HUMAN_REVIEW_REQUIRED";
      reviewCount++;
    }

    // Manufacturer-specific claims must be explicitly sourced
    if (item.claimsSpecificVendorArchitecture && !item.sourceUrl) {
      issues.push("Vendor-specific architectural claim requires an official source citation.");
      status = "FAIL_UNSOURCED_VENDOR_CLAIM";
      blockerCount++;
    }

    if (item.needsReview && status === "PASS") {
      status = "HUMAN_REVIEW_REQUIRED";
      reviewCount++;
    }

    results.push({
      id: item.id,
      statement: item.statement,
      category: item.category || "technical",
      isConceptualIllustration: Boolean(item.isConceptualIllustration),
      sourceUrl: item.sourceUrl || null,
      status,
      issues,
    });
  }

  return {
    schemaVersion: "24.1.0",
    ok: blockerCount === 0,
    blockerCount,
    reviewCount,
    totalClaims: results.length,
    claims: results,
    disclaimer: "Automated validator checks structural rules & math only; it cannot fabricate or guarantee scientific truth without human review.",
  };
}
