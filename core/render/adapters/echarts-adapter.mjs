/**
 * explainer-video · core/render/adapters/echarts-adapter.mjs
 * Real Apache ECharts (Apache-2.0) server-side SVG chart renderer using the
 * isolated `core/render/adapters/node_tools` installation (zero browser needed).
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

export function renderChartSvg({ option, width = 960, height = 540, theme = null } = {}) {
  const echartsPath = path.resolve("core/render/adapters/node_tools/node_modules/echarts");
  const echarts = require(echartsPath);
  const chart = echarts.init(null, theme, { renderer: "svg", ssr: true, width, height });
  chart.setOption({ animation: false, ...option });
  const svg = chart.renderToSVGString();
  chart.dispose();
  return { ok: true, version: echarts.version, width, height, svgBytes: Buffer.byteLength(svg), svg };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const outIdx = process.argv.indexOf("--out");
  const outPath = outIdx >= 0 ? process.argv[outIdx + 1] : null;
  const demo = renderChartSvg({
    option: {
      backgroundColor: "#0f172a",
      title: { text: "Studio V13 ECharts SSR", textStyle: { color: "#f8fafc" } },
      xAxis: { type: "category", data: ["V9", "V10", "V11", "V12", "V13"], axisLabel: { color: "#cbd5e1" } },
      yAxis: { type: "value", axisLabel: { color: "#cbd5e1" } },
      series: [{ name: "Capability Gates", type: "bar", data: [1, 2, 3, 4, 6], itemStyle: { color: "#f59e0b" } }],
    },
  });
  if (outPath) {
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, demo.svg, "utf8");
  }
  console.log(JSON.stringify({ ok: demo.ok, version: demo.version, svgBytes: demo.svgBytes, out: outPath }));
}
