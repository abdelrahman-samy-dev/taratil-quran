#!/usr/bin/env node
/**
 * Renders the PWA icons and the social preview from public/icons/icon.svg.
 *   node scripts/build-icons.mjs
 * Uses the Chromium that ships with @playwright/test (dev dependency).
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ICONS = join(ROOT, 'public', 'icons');
const svg = readFileSync(join(ICONS, 'icon.svg'), 'utf8');
// The mark's inner paths (64×64 space), shared by every size.
const mark = svg.match(/<g id="mark"[^>]*>([\s\S]*)<\/g>\s*<\/svg>/)[1];

const LAPIS_TOP = '#2f4fb0';
const LAPIS_BOTTOM = '#1f3786';

/** Mark centred on the tile; `scale` maps 64 mark units to tile pixels (512 space). */
const placed = (scale) => `<g transform="translate(${256 - 32 * scale} ${256 - 33.8 * scale}) scale(${scale})">${mark}</g>`;

const tile = (size, { rounded = true, frame = true, scale = 5.6 } = {}) => `<!doctype html><html><body style="margin:0">
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="${size}" height="${size}">
  <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${LAPIS_TOP}"/><stop offset="1" stop-color="${LAPIS_BOTTOM}"/></linearGradient></defs>
  <rect width="512" height="512" ${rounded ? 'rx="112"' : ''} fill="url(#g)"/>
  ${frame ? '<rect x="26" y="26" width="460" height="460" rx="88" fill="none" stroke="#e2ab3f" stroke-opacity="0.85" stroke-width="3"/>' : ''}
  ${placed(scale)}
</svg></body></html>`;

const font = (pkg, file) =>
  `data:font/woff2;base64,${readFileSync(join(ROOT, 'node_modules', pkg, 'files', file)).toString('base64')}`;
const RUQAA = font('@fontsource/aref-ruqaa', 'aref-ruqaa-arabic-700-normal.woff2');
const READEX = font('@fontsource-variable/readex-pro', 'readex-pro-arabic-wght-normal.woff2');

// A faint field of eight-point stars behind the tile.
const star = (cx, cy, r) => {
  const k = r * Math.cos(Math.PI / 4);
  return `M${cx - k} ${cy - k}H${cx + k}V${cy + k}H${cx - k}Z M${cx} ${cy - r}L${cx + r} ${cy}L${cx} ${cy + r}L${cx - r} ${cy}Z`;
};
const field = [];
for (let y = 0; y <= 700; y += 84) for (let x = 0; x <= 620; x += 84) field.push(star(x + ((y / 84) % 2) * 42, y, 26));

const og = `<!doctype html><html dir="rtl"><head><style>
@font-face{font-family:Ruqaa;src:url(${RUQAA}) format('woff2');font-weight:700}
@font-face{font-family:Readex;src:url(${READEX}) format('woff2');font-weight:200 700}
body{margin:0;width:1200px;height:630px;overflow:hidden;position:relative;background:#f4eee1;color:#1d1b2c;font-family:Readex,sans-serif}
.field{position:absolute;inset:0 auto 0 0;width:640px;height:630px;-webkit-mask-image:linear-gradient(to right,#000 55%,transparent)}
.copy{position:absolute;inset-inline-start:84px;top:150px;width:580px}
h1{font-family:Ruqaa,serif;font-weight:700;font-size:190px;line-height:1;margin:0}
.rule{display:flex;align-items:center;gap:14px;margin:26px 0 22px}
.rule i{flex:1;height:2px;background:#d9a032;opacity:.7}
.rule svg{flex:none}
p{font-size:27px;font-weight:500;margin:0;line-height:1.5;white-space:nowrap}
small{display:block;margin-top:18px;font-size:24px;font-weight:400;color:#4a4760}
.tile{position:absolute;left:96px;top:150px;width:330px;height:330px;filter:drop-shadow(0 30px 40px rgba(31,55,134,.28))}
</style></head><body>
<svg class="field" viewBox="0 0 640 630"><path d="${field.join(' ')}" fill="none" stroke="#26429b" stroke-opacity=".09" stroke-width="1.6"/></svg>
<div class="copy">
  <h1>تراتيل</h1>
  <div class="rule"><i></i><svg width="26" height="26" viewBox="-13 -13 26 26"><path d="${star(0, 0, 12)}" fill="#d9a032"/></svg><i></i></div>
  <p>المصحف · التلاوة · التفسير · الأذكار · المواقيت</p>
  <small>مجاني، بلا إعلانات، ويعمل دون اتصال</small>
</div>
<div class="tile">${tile(330).replace(/^[\s\S]*?<svg/, '<svg').replace(/<\/body><\/html>$/, '')}</div>
</body></html>`;

// Android status-bar badge: the mark as a plain white silhouette on transparency.
const badge = `<!doctype html><html><body style="margin:0;background:transparent">
<svg xmlns="http://www.w3.org/2000/svg" viewBox="2 0 60 64" width="96" height="96">${mark
  .replace(/fill="#[0-9a-f]{6}"/gi, 'fill="#fff"')
  .replace(/stroke="#[0-9a-f]{6}"/gi, 'stroke="#fff"')
  .replace(/stroke-width="4.6"/, 'stroke-width="5.4"')}</svg></body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage();
if (process.argv.includes('--badge')) {
  await page.setViewportSize({ width: 96, height: 96 });
  await page.setContent(badge);
  await page.screenshot({ path: join(ICONS, 'badge-96.png'), omitBackground: true });
  console.log('✓ badge-96.png');
  await browser.close();
  process.exit(0);
}
const shots = [
  ['badge-96.png', 96, badge],
  ['icon-192.png', 192, tile(192)],
  ['icon-512.png', 512, tile(512)],
  ['apple-touch-icon.png', 180, tile(180, { rounded: false })],
  ['icon-maskable-512.png', 512, tile(512, { rounded: false, frame: false, scale: 4.3 })],
];
for (const [name, size, html] of shots) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(html);
  await page.screenshot({ path: join(ICONS, name), omitBackground: true });
  console.log('✓', name);
}
await page.setViewportSize({ width: 1200, height: 630 });
await page.setContent(og);
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(300);
await page.screenshot({ path: join(ICONS, 'og.png') });
console.log('✓ og.png');
await browser.close();
