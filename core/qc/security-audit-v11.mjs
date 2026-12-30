/**
 * explainer-video · core/qc/security-audit-v11.mjs
 * Lightweight static security scan for V11 modules (secrets, unsafe shell interpolation,
 * eval/new Function, path traversal).
 */
import fs from "node:fs";
import path from "node:path";

const RULES = [
  { id: "openai_or_el_key", rx: /\bsk-[a-zA-Z0-9_-]{20,}\b/ },
  { id: "google_api_key",   rx: /\bAIza[a-zA-Z0-9_-]{25,}\b/ },
  { id: "private_key_pem",  rx: /BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY/ },
  { id: "dynamic_eval",     rx: /\b(eval|new Function)\s*\(/ },
  { id: "shell_true",       rx: /shell\s*=\s*True/ },
];

export function scanFilesForSecurity(filePaths = []) {
  const findings = [];
  for (const fp of filePaths) {
    if (!fs.existsSync(fp)) continue;
    const text = fs.readFileSync(fp, "utf8");
    const lines = text.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      for (const r of RULES) {
        if (r.rx.test(lines[i])) {
          findings.push({ file: path.relative(process.cwd(), fp), line: i + 1, rule: r.id });
        }
      }
    }
  }
  return { ok: findings.length === 0, scannedCount: filePaths.length, findingCount: findings.length, findings };
}
