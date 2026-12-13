#!/usr/bin/env node
/**
 * Gives the azkar in src/data/azkar.json their takhrij from «حصن المسلم»
 * (public/data/hisn.json), where the same dhikr is there with one:
 *   node scripts/backfill-azkar-takhrij.mjs
 *
 * Careful on purpose (a wrong source is worse than none): only adhkar of five words or
 * more whose 3-word runs match a Hisn item's in both directions (≥ 90%), whose takhrij
 * starts with a book («أخرجه»، «رواه»، البخاري، مسلم…), and never the Quranic duas
 * (their source is the Quran). Existing `src` values are kept.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const AZKAR = join(ROOT, 'src/data/azkar.json');
const azkar = JSON.parse(readFileSync(AZKAR, 'utf8'));
const hisn = JSON.parse(readFileSync(join(ROOT, 'public/data/hisn.json'), 'utf8'));
const SKIP = new Set(['quranic', 'prophets']);
const BOOK = /^(أخرجه|رواه|البخاري|مسلم|أبو داود|الترمذي|النسائي|ابن ماجه|أحمد|الحاكم)/;

const norm = (s) =>
  s
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/[^\u0621-\u064A\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const runs = (t) => {
  const w = norm(t).split(' ');
  const out = new Set();
  for (let i = 0; i + 3 <= w.length; i++) out.add(w.slice(i, i + 3).join(' '));
  return out;
};

const items = [];
for (const ch of Object.values(hisn.chapters)) for (const it of ch.items) if (it.s && BOOK.test(it.s.trim())) items.push({ s: it.s.trim(), r: runs(it.t) });

let added = 0;
for (const cat of azkar.categories) {
  if (SKIP.has(cat.id)) continue;
  for (const it of cat.items) {
    if (it.q || it.src || norm(it.text).split(' ').length < 5) continue;
    const r = runs(it.text);
    let best = null;
    for (const h of items) {
      let n = 0;
      for (const x of r) if (h.r.has(x)) n++;
      const score = Math.min(n / r.size, n / h.r.size);
      if (!best || score > best.score) best = { h, score };
    }
    if (best && best.score >= 0.9) {
      it.src = best.h.s;
      added++;
    }
  }
}
writeFileSync(AZKAR, JSON.stringify(azkar, null, 1));
console.log(`✓ takhrij added to ${added} adhkar`);
