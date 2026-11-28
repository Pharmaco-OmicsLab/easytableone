import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { chromium } from "@playwright/test";
import { FIGURE_HEIGHT, FIGURE_WIDTH, figureSource, figureSvg } from "./data-model-figure.mts";
import { assessFigureGeometry, assessFigureText, extractFigureGeometry } from "./figure-measurement.mts";

const root = process.cwd();
const figures = path.join(root, "docs/figures");
const manuscript = path.join(root, "_materials/manuscript/SoftwareX/Revision/Figures");
fs.mkdirSync(figures, { recursive: true });
fs.writeFileSync(path.join(figures, "data_model.json"), figureSource());
const svg = figureSvg();
if (process.env.DATA_MODEL_SOURCE_ONLY === "1") process.exit(0);
const browser = await chromium.launch({
  headless: true,
  ...(process.env.PW_CHROMIUM_CHANNEL ? { channel: process.env.PW_CHROMIUM_CHANNEL } : {}),
});
try {
  const width = Math.round(17 / 2.54 * 600);
  const height = Math.round(width * FIGURE_HEIGHT / FIGURE_WIDTH);
  const page = await browser.newPage({ viewport: { width, height } });
  await page.setContent(`<body style="margin:0;background:white">${svg}</body>`);
  const measurements = await page.locator("svg").evaluate((svgElement) => {
    const viewWidth = (svgElement as SVGSVGElement).viewBox.baseVal.width;
    const texts = Array.from(svgElement.querySelectorAll("text")).map((text) => {
      const box = text.getBBox();
      return { x: box.x, y: box.y, width: box.width, height: box.height, label: text.textContent };
    });
    return { viewWidth, texts };
  });
  const { minPt, overlaps } = assessFigureText(measurements.viewWidth, measurements.texts);
  const geometry = await page.evaluate(extractFigureGeometry, svg);
  const routeCheck = assessFigureGeometry(FIGURE_WIDTH, FIGURE_HEIGHT, geometry.segments, geometry.labels, geometry.boxes, geometry.arrows);
  console.log(`Figure: ${routeCheck.widthCm.toFixed(2)} × ${routeCheck.heightCm.toFixed(2)} cm; minimum text height: ${minPt.toFixed(2)} pt; text overlaps: ${overlaps.length}; edge crossings: ${routeCheck.crossings}`);
  if (minPt < 7 || overlaps.length || routeCheck.errors.length) {
    throw new Error(`Figure is not legible: ${[...overlaps, ...routeCheck.errors].join(", ")}`);
  }
  fs.writeFileSync(path.join(figures, "data_model.svg"), svg);
  await page.locator("svg").evaluate((element, size) => {
    element.setAttribute("width", String(size.width));
    element.setAttribute("height", String(size.height));
  }, { width, height });
  const png = path.join(figures, "data_model.png");
  await page.screenshot({ path: png, omitBackground: false });
  fs.mkdirSync(manuscript, { recursive: true });
  const tiff = path.join(manuscript, "Fig_3_data_model.tiff");
  const conversion = spawnSync(process.env.PYTHON ?? "python", ["-P", "-c", "from PIL import Image; import sys; im=Image.open(sys.argv[1]).convert('RGB'); im.save(sys.argv[1], format='PNG', dpi=(600,600)); im.save(sys.argv[2], format='TIFF', compression='tiff_lzw', dpi=(600,600))", png, tiff], { encoding: "utf8" });
  if (conversion.status !== 0) throw new Error(`Pillow conversion failed: ${conversion.stderr || conversion.error}`);
  fs.copyFileSync(png, path.join(manuscript, "Fig_3_data_model.png"));
  console.log(`Rendered ${width} × ${height} pixels.`);
} finally {
  await browser.close();
}
