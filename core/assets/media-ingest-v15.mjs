/**
 * explainer-video · core/assets/media-ingest-v15.mjs
 * Source-aware media ingestion & provenance validator for user-provided footage,
 * archival photography, NASA imagery, and licensed stock media.
 * Uses ffprobe read-only; never fetches unauthorized content or writes video files.
 */
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

export function sha256File(filePath) {
  const hash = crypto.createHash("sha256");
  hash.update(fs.readFileSync(filePath));
  return hash.digest("hex");
}

export function probeMediaFile(filePath) {
  const abs = path.resolve(filePath);
  if (!fs.existsSync(abs)) return { ok: false, reason: `file_not_found:${filePath}` };
  const ext = path.extname(abs).toLowerCase();
  const isImg = [".png", ".jpg", ".jpeg", ".webp"].includes(ext);
  try {
    const out = execFileSync("ffprobe", [
      "-v", "error", "-print_format", "json", "-show_format", "-show_streams", abs,
    ], { encoding: "utf8", timeout: 10000 });
    const data = JSON.parse(out);
    const v = (data.streams || []).find((s) => s.codec_type === "video") || {};
    const w = Number(v.width) || 0;
    const h = Number(v.height) || 0;
    return {
      ok: true,
      file: filePath,
      type: isImg ? "image" : "video_or_audio",
      bytes: fs.statSync(abs).size,
      width: w,
      height: h,
      aspectRatio: w && h ? Number((w / h).toFixed(3)) : null,
      durationSec: Number(data.format?.duration || 0) || null,
      codec: v.codec_name || null,
      resolutionAdequate1080p: Math.max(w, h) >= 1080,
      sha256: sha256File(abs),
    };
  } catch (err) {
    return { ok: false, file: filePath, reason: String(err.message || err) };
  }
}

export function validateIngestedAsset({ filePath, source, creator, license, commercialUse = false, redistributionAllowed = false } = {}) {
  const issues = [];
  if (!source) issues.push("missing_source_url_or_origin");
  if (!license) issues.push("missing_license");
  if (!creator) issues.push("missing_creator_attribution");
  const probe = probeMediaFile(filePath);
  if (!probe.ok) issues.push(probe.reason);
  return {
    ...probe,
    ok: issues.length === 0,
    provenance: { source, creator, license, commercialUse: Boolean(commercialUse), redistributionAllowed: Boolean(redistributionAllowed) },
    issues,
  };
}
