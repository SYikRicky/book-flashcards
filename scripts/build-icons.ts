/** Renders public/icons/*.svg to the PNG sizes the manifest lists. Run: pnpm exec tsx scripts/build-icons.ts */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";

const dir = join(__dirname, "..", "public", "icons");
const OUTPUTS = [
  { svg: "icon.svg", size: 192, png: "icon-192.png" },
  { svg: "icon.svg", size: 512, png: "icon-512.png" },
  { svg: "icon.svg", size: 180, png: "apple-touch-icon.png" },
  { svg: "maskable.svg", size: 512, png: "maskable-512.png" },
] as const;

async function main(): Promise<void> {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  for (const { svg, size, png } of OUTPUTS) {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style>${readFileSync(join(dir, svg), "utf8")}`);
    writeFileSync(join(dir, png), await page.screenshot({ omitBackground: true }));
  }
  await browser.close();
}

void main();
