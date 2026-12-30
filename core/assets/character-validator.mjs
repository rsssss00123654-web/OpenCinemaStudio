/**
 * explainer-video · core/assets/character-validator.mjs
 * Validates character definitions, license boundaries, distinct-identity rules
 * (preventing V9's identical-base-mesh reuse warning), and wardrobe honesty.
 */
import fs from "node:fs";
import path from "node:path";
import { VERIFIED_BASE_RIGS, INDIAN_CHARACTER_PRESETS, checkAnimationLicenseCompatibility } from "./character-registry.mjs";

export function validateCharacterAsset(spec = {}, repoRoot = process.cwd()) {
  const issues = [];
  const warnings = [];
  const rig = VERIFIED_BASE_RIGS[spec.rigId];

  if (!spec.id) issues.push("missing_character_id");
  if (!rig && !spec.glbPath) issues.push(`unknown_rig_and_no_glb:${spec.rigId}`);

  const relPath = spec.glbPath || rig?.filePath;
  if (relPath) {
    const abs = path.isAbsolute(relPath) ? relPath : path.join(repoRoot, relPath);
    if (!fs.existsSync(abs)) issues.push(`missing_glb:${relPath}`);
    else if (fs.statSync(abs).size < 1024) issues.push(`corrupt_or_tiny_glb:${relPath}`);
  }

  if (rig && spec.animPackId) {
    const lic = checkAnimationLicenseCompatibility(spec.rigId, spec.animPackId);
    if (!lic.ok) issues.push(lic.reason);
  }

  if (rig && !rig.redistributionAllowed && spec.publicExport === true) {
    issues.push(`redistribution_forbidden:${spec.rigId}`);
  }

  const preset = spec.presetId ? INDIAN_CHARACTER_PRESETS[spec.presetId] : null;
  if (preset && spec.wardrobe && preset.missingWardrobes.includes(spec.wardrobe)) {
    warnings.push(`wardrobe_pack_missing:${spec.presetId}:${spec.wardrobe}`);
  }

  return {
    ok: issues.length === 0,
    id: spec.id || null,
    rigId: spec.rigId || null,
    issues,
    warnings,
    redistributionAllowed: rig ? rig.redistributionAllowed : Boolean(spec.redistributionAllowed),
  };
}

export function validateCastConsistency(cast = [], repoRoot = process.cwd()) {
  const results = cast.map((c) => validateCharacterAsset(c, repoRoot));
  const warnings = [];
  const seenRigs = {};
  for (const c of cast) {
    const k = c.rigId || c.glbPath || "unknown";
    seenRigs[k] = (seenRigs[k] || 0) + 1;
  }
  for (const [k, count] of Object.entries(seenRigs)) {
    if (count > 1) {
      warnings.push(`duplicate_base_mesh:${k}_used_${count}_times_prefer_distinct_identities`);
    }
  }
  return {
    ok: results.every((r) => r.ok),
    castCount: cast.length,
    issues: results.flatMap((r) => r.issues),
    warnings: [...results.flatMap((r) => r.warnings), ...warnings],
    results,
  };
}
