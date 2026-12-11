"use strict";
// Writes the non-production icons with an environment ribbon. Run from an app: `node -e 'require("@kiorly/mobile-foundation/env-icons")(require("sharp"), "assets")'`.
const { mkdirSync } = require("node:fs");
const { join } = require("node:path");

const LABELS = { dev: ["DEV", "#B45309"], test: ["TEST", "#0F766E"], pilot: ["PILOT", "#BE123C"] };

/** `inset`: Android adaptive foregrounds are masked to the centre two thirds, so their ribbon sits higher and narrower. */
const ribbon = (size, label, color, inset) => {
  const w = Math.round(size * (inset ? 0.46 : 1)), h = Math.round(size * (inset ? 0.12 : 0.2));
  const x = Math.round((size - w) / 2), y = inset ? Math.round(size * 0.66) : size - h;
  return Buffer.from(`<svg width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${inset ? h / 2 : 0}" fill="${color}"/><text x="${size / 2}" y="${y + h * 0.74}" font-family="Helvetica,Arial,sans-serif" font-weight="700" font-size="${Math.round(h * 0.7)}" fill="#FFFFFF" text-anchor="middle">${label}</text></svg>`);
};

module.exports = async function envIcons(sharp, assetsDir) {
  const out = join(assetsDir, "env");
  mkdirSync(out, { recursive: true });
  for (const [variant, [label, color]] of Object.entries(LABELS)) {
    for (const [file, inset] of [["icon", false], ["adaptive-icon", true]]) {
      const source = join(assetsDir, `${file}.png`);
      const { width } = await sharp(source).metadata();
      await sharp(source).composite([{ input: ribbon(width, label, color, inset) }]).png().toFile(join(out, `${file}-${variant}.png`));
    }
  }
};
