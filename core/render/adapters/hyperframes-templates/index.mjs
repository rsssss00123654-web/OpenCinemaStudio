/**
 * explainer-video · core/render/adapters/hyperframes-templates/index.mjs
 * 13 original HyperFrames 0.10.81 (Apache-2.0) HTML/CSS/SVG production templates
 * with native Devanagari typography & voice-first timing hooks (zero copyrighted assets).
 */
export const HYPERFRAMES_TEMPLATES_V14 = Object.freeze({
  cinematic_opening_title: { id: "cinematic_opening_title", aspect: "16:9", lang: "hi", role: "Opening documentary title card" },
  doc_lower_third:         { id: "doc_lower_third",         aspect: "16:9", lang: "hi", role: "Documentary speaker/location lower-third" },
  kinetic_typography:      { id: "kinetic_typography",      aspect: "9:16", lang: "hi", role: "Punchy word-by-word kinetic type" },
  hindi_subtitle_bar:      { id: "hindi_subtitle_bar",      aspect: "both", lang: "hi", role: "Short <=42-char Devanagari subtitle pill" },
  product_reveal:          { id: "product_reveal",          aspect: "16:9", lang: "hi", role: "Clean commercial product reveal card" },
  software_demo_frame:     { id: "software_demo_frame",     aspect: "16:9", lang: "en", role: "Original dark terminal/code showcase frame" },
  news_graphics_banner:    { id: "news_graphics_banner",    aspect: "16:9", lang: "hi", role: "Breaking/explainer news lower banner" },
  financial_chart_card:    { id: "financial_chart_card",    aspect: "16:9", lang: "hi", role: "ECharts SSR SVG container card" },
  festival_greeting_card:  { id: "festival_greeting_card",  aspect: "9:16", lang: "hi", role: "Warm gold-lamp festival greeting card" },
  wedding_invite_card:     { id: "wedding_invite_card",     aspect: "9:16", lang: "hi", role: "Traditional marigold wedding invitation card" },
  comparison_split:        { id: "comparison_split",        aspect: "both", lang: "hi", role: "A-vs-B side-by-side comparison card" },
  educational_overlay:     { id: "educational_overlay",     aspect: "16:9", lang: "hi", role: "Key formula / term callout overlay" },
  timeline_story_card:     { id: "timeline_story_card",     aspect: "16:9", lang: "hi", role: "Chronological historical timeline card" },
});

export function renderHyperFramesTemplateHtml({ templateId = "cinematic_opening_title", title = "यूनिवर्सल AI फ़िल्म स्टूडियो", subtitle = "वॉइस-फ़र्स्ट डॉक्यूमेंट्री इंजन", durationSec = 4.0, width = 1280, height = 720 } = {}) {
  const tpl = HYPERFRAMES_TEMPLATES_V14[templateId];
  if (!tpl) throw new Error(`Unknown HyperFrames template: ${templateId}`);
  const palettes = {
    festival_greeting_card: ["#1c0f08", "#f59e0b", "#fef3c7"],
    wedding_invite_card:    ["#2a0814", "#eab308", "#fde68a"],
    news_graphics_banner:   ["#091326", "#ef4444", "#f8fafc"],
    product_reveal:         ["#0b1120", "#38bdf8", "#f8fafc"],
  };
  const [bg, accent, fg] = palettes[templateId] || ["#0f172a", "#f59e0b", "#f8fafc"];
  return `<!doctype html><html lang="${tpl.lang}"><head><meta charset="utf-8">
<style>
  html,body{margin:0;width:${width}px;height:${height}px;background:${bg};color:${fg};font-family:'Noto Sans Devanagari','DejaVu Sans',sans-serif;overflow:hidden;display:flex;align-items:center;justify-content:center;}
  .card{width:84%;padding:56px 64px;border:2px solid ${accent}55;border-radius:20px;background:rgba(255,255,255,0.03);box-shadow:0 24px 80px rgba(0,0,0,0.45);}
  .tag{display:inline-block;padding:6px 14px;border-radius:999px;background:${accent}22;color:${accent};font-size:15px;letter-spacing:0.08em;text-transform:uppercase;margin-bottom:22px;}
  h1{margin:0;font-size:56px;line-height:1.18;font-weight:700;}
  p{margin:18px 0 0;font-size:26px;opacity:0.82;line-height:1.4;}
  .bar{height:5px;width:140px;background:${accent};margin-top:30px;border-radius:3px;}
</style></head>
<body data-hyperframes-template="${tpl.id}" data-duration="${durationSec}">
  <div class="card">
    <div class="tag">${tpl.id.replaceAll("_", " ")}</div>
    <h1>${title}</h1>
    <p>${subtitle}</p>
    <div class="bar"></div>
  </div>
</body></html>`;
}
