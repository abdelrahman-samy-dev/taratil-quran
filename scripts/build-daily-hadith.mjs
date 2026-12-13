#!/usr/bin/env node
/**
 * Texts for the «حديث اليوم» notification, bundled into the push server so it
 * never has to download a hadith book at send time.
 *   node scripts/build-daily-hadith.mjs  →  push/src/hadith.json
 * Same books and numbering as src/features/hadith/pick.ts.
 */
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'push', 'src', 'hadith.json');
const API = 'https://cdn.jsdelivr.net/gh/fawazahmed0/hadith-api@df57907be35291c91ad6a6691180e22ca9920784/editions';
const POOLS = [
  { slug: 'nawawi', count: 42 },
  { slug: 'qudsi', count: 40 },
];
/** Characters (diacritics count too); the full text opens in the app. */
const MAX = 320;

/** Matches the words with or without diacritics, and with or without the spaces. */
function loose(words) {
  const marks = '[\\u064B-\\u0652\\u0670]*';
  return new RegExp(
    [...words].map((ch) => (ch === ' ' ? '\\s*' : ch + marks)).join(''),
    'g',
  );
}

function clip(text) {
  let t = text
    .replace(/[‎‏]/g, '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/\(\d+\)/g, '') // footnote marks
    .replace(/\[[^\]]*\]/g, '') // [رقم:13] and similar references
    .replace(loose('صلى الله عليه و سلم'), 'ﷺ')
    .replace(/\s+([.،,؛])/g, '$1')
    .replace(/([.،,؛])[.،,؛]+/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
  // Start at the Prophet's words (the first quotation) rather than the chain of narrators.
  const q = t.search(/["«]/);
  if (q > 0 && q < t.length * 0.6) t = t.slice(q).replace(/^"\s*/, '«').replace(/\s*"/, '»');
  if (t.length <= MAX) return t;
  const cut = t.slice(0, MAX);
  return `${cut.slice(0, cut.lastIndexOf(' ')).replace(/[\s،,:؛.]+$/, '')}…`;
}

const out = {};
for (const { slug, count } of POOLS) {
  const res = await fetch(`${API}/ara-${slug}.min.json`);
  if (!res.ok) throw new Error(`${slug}: HTTP ${res.status}`);
  const data = await res.json();
  out[slug] = {};
  for (let n = 1; n <= count; n++) {
    const h = data.hadiths.find((x) => x.hadithnumber === n && x.text?.trim());
    if (h) out[slug][n] = clip(h.text);
  }
  console.log(`${slug}: ${Object.keys(out[slug]).length}/${count}`);
}
writeFileSync(OUT, `${JSON.stringify(out, null, 1)}\n`);
console.log(`wrote ${OUT}`);
