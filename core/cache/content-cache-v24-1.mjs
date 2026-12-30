/**
 * Universal Hybrid AI Studio V24.1 — Content-Addressed Cache
 * Atomic writes, SHA-256 verification, hit/miss accounting, disk awareness.
 * NOTE: Ephemeral Kaggle/Colab local disks do NOT persist across session termination.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export function canonicalJson(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  const keys = Object.keys(value).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(value[k])}`).join(",")}}`;
}

export function sha256Hex(input) {
  return crypto.createHash("sha256").update(input).digest("hex");
}

export function sha256File(filePath) {
  const hash = crypto.createHash("sha256");
  const buf = fs.readFileSync(filePath);
  hash.update(buf);
  return hash.digest("hex");
}

export function computeFingerprint(descriptor, schemaVersion = "24.1.0") {
  return sha256Hex(`${schemaVersion}|${canonicalJson(descriptor)}`);
}

export class ContentCacheV241 {
  constructor(cacheDir, { persistenceScope = "local_vm_persistent", maxBytes = 2 * 1024 ** 3 } = {}) {
    this.cacheDir = path.resolve(cacheDir);
    this.manifestPath = path.join(this.cacheDir, "manifest.json");
    this.persistenceScope = persistenceScope;
    this.maxBytes = maxBytes;
    this.hits = 0;
    this.misses = 0;
    this.bytesSaved = 0;
    fs.mkdirSync(this.cacheDir, { recursive: true });
    this.manifest = this._loadManifest();
  }

  _loadManifest() {
    if (fs.existsSync(this.manifestPath)) {
      try {
        return JSON.parse(fs.readFileSync(this.manifestPath, "utf8"));
      } catch {
        // Recover cleanly from corrupt manifest without crashing production
      }
    }
    return {
      schemaVersion: "24.1.0",
      persistenceScope: this.persistenceScope,
      warning:
        this.persistenceScope === "ephemeral_cloud"
          ? "Ephemeral cloud disk — artifacts do NOT survive session termination."
          : "Local persistent cache — do not store credentials or private keys.",
      entries: {},
    };
  }

  _saveManifestAtomic() {
    const tmp = `${this.manifestPath}.tmp.${process.pid}`;
    fs.writeFileSync(tmp, JSON.stringify(this.manifest, null, 2), "utf8");
    fs.renameSync(tmp, this.manifestPath);
  }

  hasValid(key, { verifyHash = true } = {}) {
    const entry = this.manifest.entries[key];
    if (!entry || !entry.filePath || !fs.existsSync(entry.filePath)) {
      this.misses++;
      return false;
    }
    if (verifyHash && entry.sha256) {
      const actual = sha256File(entry.filePath);
      if (actual !== entry.sha256) {
        this.misses++;
        return false;
      }
    }
    this.hits++;
    this.bytesSaved += entry.bytes || 0;
    return true;
  }

  get(key, opts) {
    return this.hasValid(key, opts) ? this.manifest.entries[key] : null;
  }

  putFile(key, srcFilePath, { category = "shot", metadata = {} } = {}) {
    const absSrc = path.resolve(srcFilePath);
    if (!fs.existsSync(absSrc)) throw new Error(`Cache source missing: ${absSrc}`);
    const stat = fs.statSync(absSrc);
    const digest = sha256File(absSrc);
    const entry = {
      key,
      category,
      filePath: absSrc,
      bytes: stat.size,
      sha256: digest,
      metadata,
      recordedAt: new Date().toISOString(),
    };
    this.manifest.entries[key] = entry;
    this._saveManifestAtomic();
    return entry;
  }

  invalidateByCategory(category) {
    let removed = 0;
    for (const [k, v] of Object.entries(this.manifest.entries)) {
      if (v.category === category) {
        delete this.manifest.entries[k];
        removed++;
      }
    }
    if (removed > 0) this._saveManifestAtomic();
    return removed;
  }

  stats() {
    const entries = Object.values(this.manifest.entries);
    const totalBytes = entries.reduce((a, e) => a + (e.bytes || 0), 0);
    const totalLookups = this.hits + this.misses;
    return {
      schemaVersion: "24.1.0",
      persistenceScope: this.persistenceScope,
      entryCount: entries.length,
      totalTrackedBytes: totalBytes,
      maxBytes: this.maxBytes,
      overBudget: totalBytes > this.maxBytes,
      hits: this.hits,
      misses: this.misses,
      hitRate: totalLookups > 0 ? Number((this.hits / totalLookups).toFixed(4)) : 0,
      bytesSavedByHits: this.bytesSaved,
    };
  }
}
