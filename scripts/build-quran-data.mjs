#!/usr/bin/env node
/**
 * Builds the static Quran data the app ships with (public/data/**).
 *
 * Source: Quran.com API v4 (public, no key). Run once; output is committed so
 * the app never depends on this API at runtime for text or mushaf layout.
 *
 *   node scripts/build-quran-data.mjs            # everything
 *   node scripts/build-quran-data.mjs --only=mushaf
 *
 * Outputs
 *   src/data/chapters.json            114 surahs metadata (bundled)
 *   public/data/quran/text/{n}.json   { v: [QPC Hafs uthmani text per ayah], p: [page per ayah], j: [juz per ayah] }
 *   public/data/quran/search.json     [[surah, ayah, imlaei text]] for full-text search
 *   src/data/quran-meta.json          juz / hizb-quarter / sajdah / page index (bundled)
 *   public/data/mushaf/{p}.json       QCF v2 line layout for page p (1..604)
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { layoutPages, surahPages } from './lib/mushaf-layout.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public', 'data');
const SRC_DATA = join(ROOT, 'src', 'data'); // small, bundled with the app
const API = 'https://api.quran.com/api/v4';
const only = (process.argv.find((a) => a.startsWith('--only=')) || '').split('=')[1];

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
  const results = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: limit }, async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i], i);
    }
  });
  await Promise.all(workers);
  return results;
}

async function save(rel, data, base = OUT) {
  const file = join(base, rel);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, JSON.stringify(data));
}

const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

// ── Chapters ──────────────────────────────────────────────────────────────
// Common printed spellings (the API drops some hamzas).
const NAME_FIX = { 14: 'إبراهيم', 34: 'سبأ', 76: 'الإنسان', 78: 'النبأ', 82: 'الانفطار', 84: 'الانشقاق' };

async function buildChapters() {
  const { chapters } = await get(`${API}/chapters?language=ar`);
  const out = chapters.map((c) => ({
    id: c.id,
    ar: NAME_FIX[c.id] ?? c.name_arabic,
    en: c.name_simple,
    place: c.revelation_place === 'madinah' ? 'madinah' : 'makkah',
    order: c.revelation_order,
    verses: c.verses_count,
    pages: c.pages,
    bismillah: c.bismillah_pre,
  }));
  await save('chapters.json', out, SRC_DATA);
  console.log('chapters ✓', out.length);
  return out;
}

// ── Mushaf pages (QCF v2 layout) + per-verse page/juz index ──────────────
// by_page drops verses at random on the API side, so collect words per chapter
// (reliable, paginated) and group them by page ourselves. Everything is verified.
async function fetchChapterVerses(c) {
  const verses = [];
  for (let page = 1; ; page++) {
    const url =
      `${API}/verses/by_chapter/${c.id}?words=true&per_page=50&page=${page}` +
      `&word_fields=code_v2,line_number,page_number,char_type_name`;
    const j = await get(url);
    verses.push(...j.verses);
    if (!j.pagination.next_page) break;
  }
  if (verses.length !== c.verses) throw new Error(`surah ${c.id}: ${verses.length}/${c.verses} verses`);
  return verses;
}

async function buildPages(chapters) {
  const all = await pool(chapters, 6, fetchChapterVerses);
  const { pages, verseInfo } = layoutPages(all.flat(), 'code_v2');
  for (const page of pages) await save(`mushaf/${page.p}.json`, page);
  console.log('mushaf ✓', pages.length);
  // The chapters endpoint gives the page range in the 1405 print: take this print's own.
  const ranges = surahPages(pages);
  chapters.forEach((c, i) => (c.pages = ranges[i]));
  await save('chapters.json', chapters, SRC_DATA);
  return { pages, verseInfo };
}

// ── Text per surah + search + meta ───────────────────────────────────────
async function buildText(chapters, verseInfo) {
  const search = [];
  await pool(chapters, 6, async (c) => {
    const [u, im] = await Promise.all([
      get(`${API}/quran/verses/qpc_hafs?chapter_number=${c.id}`),
      get(`${API}/quran/verses/imlaei?chapter_number=${c.id}`),
    ]);
    // QPC Hafs text matches the KFGQPC Uthmanic Hafs font we ship; drop the trailing ayah number.
    const v = u.verses.map((x) => x.text_qpc_hafs.replace(/[\s ]*[٠-٩]+\s*$/, '').trim());
    const p = u.verses.map((x) => verseInfo.get(x.verse_key)?.page ?? 0);
    const j = u.verses.map((x) => verseInfo.get(x.verse_key)?.juz ?? 0);
    await save(`quran/text/${c.id}.json`, { id: c.id, v, p, j });
    im.verses.forEach((x, i) => (search[c.id * 1000 + i] = [c.id, i + 1, x.text_imlaei]));
  });
  await save('quran/search.json', search.filter(Boolean));
  console.log('text + search ✓');
}

function buildMeta(pages, verseInfo) {
  const juz = [];
  const quarters = [];
  const sajdah = [];
  // Walk pages (and their verses) in mushaf order so the first hit is the start.
  for (const pg of pages) {
    for (const key of pg.k) {
      const info = verseInfo.get(key);
      if (!juz[info.juz - 1]) juz[info.juz - 1] = { juz: info.juz, page: info.page, key };
      if (!quarters[info.rub - 1]) quarters[info.rub - 1] = { rub: info.rub, hizb: info.hizb, page: info.page, key };
      if (info.sajdah) sajdah.push(key);
    }
  }
  const pageStart = pages.map((pg) => pg.k[0]);
  return save('quran-meta.json', { juz, quarters, sajdah, pageStart }, SRC_DATA);
}

const t0 = Date.now();
const chapters = await buildChapters();
if (only !== 'chapters') {
  const { pages, verseInfo } = await buildPages(chapters);
  await buildMeta(pages, verseInfo);
  console.log('meta ✓');
  if (only !== 'mushaf') await buildText(chapters, verseInfo);
}
console.log(`done in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
