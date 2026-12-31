/**
 * explainer-video · core/assets/asset-registry.mjs
 * Reusable license, attribution, checksum & redistribution manifest manager
 * for externally sourced 3D models, PBR textures, and HDRIs.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const ALLOWED_COMMERCIAL_LICENSES = [
  "CC0-1.0",
  "CC0",
  "CC-BY-4.0",
  "CC-BY-3.0",
  "NASA-PUBLIC-DOMAIN",
  "US-GOV-PUBLIC-DOMAIN",
  "MIT",
];

export function computeSha256(filePath) {
  const h = crypto.createHash("sha256");
  h.update(fs.readFileSync(filePath));
  return h.digest("hex");
}

export function validateLicenseEntry(entry) {
  const required = ["name", "creator", "sourceUrl", "license", "attribution", "redistributionAllowed", "filePath"];
  const missing = required.filter((k) => entry[k] === undefined || entry[k] === null || entry[k] === "");
  const licenseOk = ALLOWED_COMMERCIAL_LICENSES.some((l) => String(entry.license).toUpperCase().includes(l.toUpperCase()));
  const issues = [];
  if (missing.length) issues.push(`Missing fields: ${missing.join(", ")}`);
  if (!licenseOk) issues.push(`License "${entry.license}" not in verified commercial allowlist.`);
  if (!fs.existsSync(entry.filePath)) issues.push(`File not found: ${entry.filePath}`);
  return { ok: issues.length === 0, issues };
}

export function writeLicenseManifest(outPath, entries = []) {
  const records = entries.map((e) => {
    const check = validateLicenseEntry(e);
    const stat = fs.existsSync(e.filePath) ? fs.statSync(e.filePath) : null;
    return {
      ...e,
      sizeBytes: stat ? stat.size : 0,
      sha256: stat ? computeSha256(e.filePath) : null,
      recordedAt: e.recordedAt || new Date().toISOString(),
      validated: check.ok,
      validationIssues: check.issues,
    };
  });
  const doc = {
    schemaVersion: 1,
    updatedAt: new Date().toISOString(),
    allValid: records.every((r) => r.validated),
    assets: records,
  };
  fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(doc, null, 2));
  return doc;
}

// ── V24.4 Quality-Aware Universal Asset Library ──────────────────────────────
export const ASSET_CATEGORIES = Object.freeze([
  "geological_terrain",
  "mountains",
  "rocks_and_minerals",
  "volcanic_surfaces",
  "industrial_machinery",
  "electronic_equipment",
  "vehicles",
  "buildings",
  "scientific_instruments",
  "ocean_environments",
  "forests",
  "character_environments",
  "product_photography",
  // V24.6 Space & Scientific Categories
  "space_environments",
  "satellites",
  "consumer_electronics",
  "scientific_diagrams",
]);

/**
 * V24.6 Asset-First Priority Order (lower rank = preferred).
 */
export const ASSET_PRIORITY_ORDER = Object.freeze([
  "existing_reusable",
  "verified_public_domain",
  "blender_authored",
  "reference_driven_procedural",
  "ai_generated",
]);

/**
 * Selects the highest-priority valid candidate asset matching requirements.
 * Never selects an asset with unverified/forbidden license or missing source.
 */
export function selectBestAsset(candidates = [], { category = null, engine = null, requireRedistributable = false } = {}) {
  const rank = (origin) => {
    const idx = ASSET_PRIORITY_ORDER.indexOf(origin);
    return idx >= 0 ? idx : ASSET_PRIORITY_ORDER.length;
  };
  const eligible = [];
  const rejected = [];
  for (const c of candidates) {
    const reasons = [];
    if (category && c.category !== category) reasons.push("category_mismatch");
    if (engine && Array.isArray(c.supportedEngines) && !c.supportedEngines.includes(engine)) {
      reasons.push(`engine_unsupported:${engine}`);
    }
    const lic = String(c.license || "").toUpperCase();
    const licOk = ALLOWED_COMMERCIAL_LICENSES.some((l) => lic.includes(l.toUpperCase())) || lic.startsWith("PROCEDURAL-");
    if (!licOk) reasons.push(`license_unverified:${c.license || "none"}`);
    if (requireRedistributable && c.redistributionAllowed === false) reasons.push("redistribution_forbidden");
    if (!c.sourceUrl && !c.filePath && !c.isProcedural) reasons.push("missing_source_provenance");
    if (reasons.length) rejected.push({ id: c.id || null, reasons });
    else eligible.push({ ...c, priorityRank: rank(c.assetOrigin) });
  }
  eligible.sort((a, b) => a.priorityRank - b.priorityRank);
  return {
    selected: eligible[0] || null,
    selectedOrigin: eligible[0]?.assetOrigin || null,
    candidateCount: candidates.length,
    eligibleCount: eligible.length,
    rejected,
  };
}

export function validateQualityAssetEntry(entry = {}) {
  const required = [
    "id", "name", "category", "source", "license", "attribution",
    "geometryComplexity", "textureResolution", "supportedEngines",
    "approvedCameraDistances", "lodVariants", "knownLimitations",
  ];
  const missing = required.filter((k) => entry[k] === undefined || entry[k] === null || entry[k] === "");
  const issues = [];
  if (missing.length) issues.push(`Missing V24.4 metadata fields: ${missing.join(", ")}`);
  if (entry.category && !ASSET_CATEGORIES.includes(entry.category)) {
    issues.push(`Invalid category "${entry.category}"`);
  }
  const licenseOk = ALLOWED_COMMERCIAL_LICENSES.some((l) => String(entry.license || "").toUpperCase().includes(l.toUpperCase()));
  if (!licenseOk && !String(entry.license || "").startsWith("PROCEDURAL-")) {
    issues.push(`License "${entry.license}" not in commercial allowlist or PROCEDURAL-*`);
  }
  return { ok: issues.length === 0, issues };
}

export function buildQualityAssetLibrary(entries = [], outPath = null) {
  const assets = entries.map((e) => {
    const check = validateQualityAssetEntry(e);
    const hasFile = e.filePath && fs.existsSync(e.filePath);
    const sha256 = hasFile ? computeSha256(e.filePath) : null;
    const fpRaw = JSON.stringify({ id: e.id, cat: e.category, tex: e.textureResolution, maps: e.materialMaps || [], sha256 });
    const cacheFingerprint = crypto.createHash("sha256").update(fpRaw).digest("hex").slice(0, 16);
    return {
      ...e,
      sha256,
      cacheFingerprint,
      validated: check.ok,
      validationIssues: check.issues,
    };
  });
  const doc = {
    schemaVersion: "24.4.0",
    updatedAt: new Date().toISOString(),
    categoriesSupported: ASSET_CATEGORIES,
    totalAssets: assets.length,
    allValid: assets.every((a) => a.validated),
    assets,
  };
  if (outPath) {
    fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });
    fs.writeFileSync(outPath, JSON.stringify(doc, null, 2));
  }
  return doc;
}
