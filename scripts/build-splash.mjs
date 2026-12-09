#!/usr/bin/env node
/**
 * Renders the iOS launch images (apple-touch-startup-image) from the launch
 * screen in index.html, and writes their <link> tags back into index.html
 * between the SPLASH-LINKS markers.
 *   node scripts/build-splash.mjs
 * Uses the Chromium that ships with @playwright/test (dev dependency).
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public', 'splash');
const indexPath = join(ROOT, 'index.html');
const index = readFileSync(indexPath, 'utf8');

// The launch screen's own CSS and markup, so the images match it exactly.
const css = index.match(/<style>([\s\S]*?)<\/style>/)[1].replace(/@font-face\s*{[^}]*}/g, '');
const markup = index.match(/<div id="splash"[\s\S]*?<\/p>\s*<\/div>\s*<\/div>/)[0];

const font = (path) => `data:font/woff2;base64,${readFileSync(join(ROOT, path)).toString('base64')}`;
const RUQAA = font('public/fonts/aref-ruqaa-arabic-700.woff2');
const READEX = font('node_modules/@fontsource-variable/readex-pro/files/readex-pro-arabic-wght-normal.woff2');

// Portrait CSS sizes and pixel ratios of current iPhones and iPads.
const DEVICES = [
  [440, 956, 3], // 16 Pro Max, 17 Pro Max
  [402, 874, 3], // 16 Pro, 17 Pro
  [430, 932, 3], // 14 Pro Max, 15 Plus/Pro Max, 16 Plus
  [393, 852, 3], // 14 Pro, 15, 15 Pro, 16
  [428, 926, 3], // 12/13 Pro Max, 14 Plus
  [390, 844, 3], // 12, 13, 14
  [375, 812, 3], // X, XS, 11 Pro, 12/13 mini
  [414, 896, 3], // XS Max, 11 Pro Max
  [414, 896, 2], // XR, 11
  [414, 736, 3], // 6/7/8 Plus
  [375, 667, 2], // 6/7/8, SE 2/3
  [320, 568, 2], // SE 1
  [1024, 1366, 2], // iPad Pro 12.9
  [834, 1194, 2], // iPad Pro 11
  [820, 1180, 2], // iPad Air
  [834, 1112, 2], // iPad Pro 10.5
  [810, 1080, 2], // iPad 10.2
  [768, 1024, 2], // iPad, mini
  [744, 1133, 2], // iPad mini 6
];

const page = (w, h) => `<!doctype html><html lang="ar" dir="rtl"><head><style>
@font-face{font-family:'Aref Ruqaa';font-weight:700;src:url(${RUQAA}) format('woff2')}
@font-face{font-family:'Readex Pro Variable';font-weight:200 700;src:url(${READEX}) format('woff2')}
${css}
html,body{margin:0;width:${w}px;height:${h}px;overflow:hidden}
#splash *{animation:none!important}
#splash .sp-name,#splash .sp-tag{opacity:1}
</style></head><body>${markup}</body></html>`;

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const links = [];
for (const [w, h, dpr] of DEVICES) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr });
  const p = await ctx.newPage();
  await p.setContent(page(w, h), { waitUntil: 'load' });
  await p.evaluate(() => document.fonts.ready);
  const file = `launch-${w * dpr}x${h * dpr}.jpg`;
  await p.screenshot({ path: join(OUT, file), type: 'jpeg', quality: 84 });
  await ctx.close();
  links.push(
    `    <link rel="apple-touch-startup-image" href="/splash/${file}" media="(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${dpr}) and (orientation: portrait)" />`,
  );
}
await browser.close();

const START = '    <!-- SPLASH-LINKS (scripts/build-splash.mjs) -->';
const END = '    <!-- /SPLASH-LINKS -->';
const block = `${START}\n${links.join('\n')}\n${END}`;
const from = index.indexOf(START);
const to = index.indexOf(END);
const next =
  from >= 0 && to > from
    ? index.slice(0, from) + block + index.slice(to + END.length)
    : index.replace('    <link rel="manifest"', `${block}\n    <link rel="manifest"`);
writeFileSync(indexPath, next);
console.log(`${DEVICES.length} launch images → public/splash`);
