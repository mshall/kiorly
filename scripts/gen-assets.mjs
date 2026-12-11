// Expo icons of Kiorly for Business. Founder decision (11 Dec 2026): the waveform mark (formerly the Kiorex logo) is the Kiorly logo, with its right-hand
// half in the product's accent. This app spans every product, so it takes the Kiorly business accent (Periwinkle), not one product's colour.
// The geometry is the brand kit's badge SVG, recoloured only: never redraw it here. Splash assets are still the previous set until the brand kit is regenerated.
import { copyFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import sharp from "sharp";

export const BUSINESS_ACCENT = "#A5B4FC";

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, "../assets");
const brand = [join(here, "../../_brand"), join(here, "../../../_brand")].find((d) => existsSync(d));
if (!brand) { console.error("brand kit not found - keeping the committed assets"); process.exit(0); }
mkdirSync(out, { recursive: true });

const badge = readFileSync(join(brand, "kiorex-badge.svg"), "utf8");
const bars = [...badge.matchAll(/<rect x="([\d.]+)"[^>]*rx="1\.7"[^>]*\/>/g)].map((m) => (Number(m[1]) > 60 ? m[0].replace(/fill="#F4F6FC"/, `fill="${BUSINESS_ACCENT}"`) : m[0]));
const pulse = badge.match(/<polyline[^>]*\/>/)?.[0];
if (bars.length !== 16 || !pulse) throw new Error("the badge geometry changed: expected 16 bars and one pulse");

const content = (scale) => `<g transform="translate(60 60) scale(${scale}) translate(-60 -60)">${bars.join("")}${pulse}</g>`;
const gradient = `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#4338CA"/><stop offset="100%" stop-color="#312E81"/></linearGradient></defs><rect width="120" height="120" fill="url(#g)"/>`;
const png = (body, size, file, flatten) => {
  const p = sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="${size}" height="${size}">${body}</svg>`));
  return (flatten ? p.flatten({ background: flatten }) : p).png().toFile(join(out, file));
};

await png(gradient + content(1), 1024, "icon.png", "#3730A3"); // iOS app icon: no alpha
await png(content(0.75), 1024, "adaptive-icon.png");
await png(gradient + content(1), 48, "favicon.png", "#3730A3");
copyFileSync(join(brand, "dist/expo/notification-icon.png"), join(out, "notification-icon.png"));
console.log("assets generated from", brand);
