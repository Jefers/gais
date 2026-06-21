// Generates PNG icons from public/icons/icon.svg so the PWA manifest
// has the sizes browsers actually require (192x192, 512x512, plus
// apple-touch-icon 180x180). Run via `npm run gen-icons`.

import sharp from "sharp";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const svgPath = resolve(__dirname, "../public/icons/icon.svg");
const outDir = resolve(__dirname, "../public/icons");
const svg = readFileSync(svgPath);

const targets = [
  { name: "icon-192.png", size: 192 },
  { name: "icon-512.png", size: 512 },
  { name: "apple-touch-icon.png", size: 180 },
  { name: "icon-maskable-512.png", size: 512, padding: 0.18 }, // maskable needs safe area
];

for (const t of targets) {
  let pipeline = sharp(svg, { density: 384 });
  if (t.padding) {
    // Render larger, then pad with the icon's background colour.
    const inner = Math.round(t.size * (1 - t.padding * 2));
    pipeline = sharp(svg, { density: 384 })
      .resize(inner, inner)
      .extend({
        top: (t.size - inner) / 2,
        bottom: (t.size - inner) / 2,
        left: (t.size - inner) / 2,
        right: (t.size - inner) / 2,
        background: { r: 4, g: 16, b: 10, alpha: 1 },
      });
  } else {
    pipeline = sharp(svg, { density: 384 }).resize(t.size, t.size);
  }
  const buf = await pipeline.png().toBuffer();
  writeFileSync(resolve(outDir, t.name), buf);
  console.log("wrote", t.name, buf.length, "bytes");
}
