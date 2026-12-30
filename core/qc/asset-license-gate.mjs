/**
 * explainer-video · core/qc/asset-license-gate.mjs
 * Blocks public export packages containing non-redistributable assets or missing license records.
 */
export function checkAssetLicenses({ assets = [], publicExport = false } = {}) {
  const issues = [];
  for (const a of assets) {
    if (!a.license) issues.push(`missing_license:${a.name || a.filePath}`);
    if (publicExport && a.redistributionAllowed === false) {
      issues.push(`non_redistributable_asset_in_public_export:${a.name || a.filePath}`);
    }
  }
  return { gate: "asset_license", ok: issues.length === 0, assetCount: assets.length, issues };
}
