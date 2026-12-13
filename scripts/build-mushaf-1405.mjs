#!/usr/bin/env node
/**
 * Builds the older Madinah print of the King Fahd Complex (1405 AH, the QCF v1 fonts),
 * page by page, as a second choice beside the 1421 print the app opens by default:
 *
 *   node scripts/build-mushaf-1405.mjs
 *
 * Outputs
 *   public/data/mushaf-1405/{p}.json   the page in the same shape as public/data/mushaf
 *   src/data/mushaf-1405.json          where this print's pages differ from the 1421 one:
 *                                      { pageStart: {page: first key}, surahPages: {surah: [first, last]},
 *                                        juz: {juz: page}, quarters: {rub: page} }
 *
 * Source: Quran.com API v4, `mushaf=2` (each word's page and line in the 1405 print and
 * its `code_v1` glyph). The two prints have the same 604 pages and the same surah and
 * juz starts, but 25 pages begin at a different ayah, so the app looks up pages in the
 * table above when this print is chosen. Run build-quran-data.mjs first: the table is
 * the difference from its src/data/quran-meta.json and src/data/chapters.json.
 * The page fonts load at runtime from the same CDN as the 1421 ones (src/features/mushaf/fonts.ts).
 */
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { layoutPages, surahPages } from './lib/mushaf-layout.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const API = 'https://api.quran.com/api/v4';
const OUT = join(ROOT, 'public/data/mushaf-1405');

async function get(url, tries = 5) {
  for (let i = 1; i <= tries; i++) {
    try {
      const res = await fetch(url, { headers: { accept: 'application/json' } });
      if (res.ok) return await res.json();
      if (res.status < 500 && res.status !== 429) throw new Error(`${res.status} ${url}`);
    } catch (err) {
      if (i === tries) throw err;
    }
    await new Promise((r) => setTimeout(r, 600 * i));
  }
  throw new Error(`failed ${url}`);
}

async function pool(items, limit, fn) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: limit }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]);
      }
    }),
  );
  return out;
}

const readJSON = async (rel) => JSON.parse(await readFile(join(ROOT, rel), 'utf8'));
const chapters = await readJSON('src/data/chapters.json');
const meta = await readJSON('src/data/quran-meta.json');

async function chapterVerses(c) {
  const verses = [];
  for (let page = 1; ; page++) {
    const j = await get(
      `${API}/verses/by_chapter/${c.id}?mushaf=2&words=true&per_page=50&page=${page}` +
        '&word_fields=code_v1,line_number,page_number,char_type_name',
    );
    verses.push(...j.verses);
    if (!j.pagination.next_page) break;
  }
  if (verses.length !== c.verses) throw new Error(`surah ${c.id}: ${verses.length}/${c.verses} verses`);
  return verses;
}

const { pages, verseInfo } = layoutPages((await pool(chapters, 6, chapterVerses)).flat(), 'code_v1');

// Every ayah once, in order, never split across two pages.
const order = pages.flatMap((pg) => pg.k);
const expected = chapters.flatMap((c) => Array.from({ length: c.verses }, (_, i) => `${c.id}:${i + 1}`));
if (order.join() !== expected.join()) throw new Error('the pages do not hold every ayah once, in order');

await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });
for (const page of pages) await writeFile(join(OUT, `${page.p}.json`), JSON.stringify(page));

// Where this print differs from the 1421 one.
const diff = { pageStart: {}, surahPages: {}, juz: {}, quarters: {} };
pages.forEach((pg) => {
  if (pg.k[0] !== meta.pageStart[pg.p - 1]) diff.pageStart[pg.p] = pg.k[0];
});
surahPages(pages).forEach((r, i) => {
  if (r.join() !== chapters[i].pages.join()) diff.surahPages[i + 1] = r;
});
for (const j of meta.juz) if (verseInfo.get(j.key).page !== j.page) diff.juz[j.juz] = verseInfo.get(j.key).page;
for (const q of meta.quarters) if (verseInfo.get(q.key).page !== q.page) diff.quarters[q.rub] = verseInfo.get(q.key).page;
await writeFile(join(ROOT, 'src/data/mushaf-1405.json'), JSON.stringify(diff));

const count = (o) => Object.keys(o).length;
console.log(
  `✓ 604 pages; differs from 1421 in ${count(diff.pageStart)} page starts, ${count(diff.surahPages)} surah ranges, ` +
    `${count(diff.juz)} juz and ${count(diff.quarters)} quarter starts`,
);
