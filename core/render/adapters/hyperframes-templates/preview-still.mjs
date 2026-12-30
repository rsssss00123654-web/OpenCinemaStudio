#!/usr/bin/env node
/**
 * explainer-video · core/render/adapters/hyperframes-templates/preview-still.mjs
 * Renders static PNG preview stills of our 13 original HyperFrames Hindi templates (ZERO video).
 */
import fs from "node:fs";
import path from "node:path";
import { launchHeadlessBrowser } from "../../browser.mjs";
import { HYPERFRAMES_TEMPLATES_V14, renderHyperFramesTemplateHtml } from "./index.mjs";

export async function renderTemplateStill({ templateId = "cinematic_opening_title", outPath = "projects/studio-v14-stills/hyperframes_hindi_title.png", width = 1280, height = 720, title, subtitle } = {}) {
  const html = renderHyperFramesTemplateHtml({ templateId, width, height, title, subtitle });
  const browser = await launchHeadlessBrowser();
  try {
    const page = await browser.newPage({ viewport: { width, height } });
    await page.setContent(html, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(150);
    fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });
    await page.screenshot({ path: outPath });
    return { ok: true, templateId, totalTemplates: Object.keys(HYPERFRAMES_TEMPLATES_V14).length, outPath, bytes: fs.statSync(outPath).size };
  } finally {
    await browser.close();
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  renderTemplateStill().then((r) => console.log(JSON.stringify(r, null, 2))).catch((e) => { console.error(e); process.exit(1); });
}
