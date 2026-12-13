#!/usr/bin/env node
/**
 * Builds «شرح الحديث»: the explanations of «موسوعة الأحاديث النبوية» (HadeethEnc.com),
 * tied to the hadith of the books the app reads:
 *   public/data/sharh/index.json          { source, version, updated, count, buckets }
 *   public/data/sharh/links/<book>.json   { "<hadith number>": <HadeethEnc id> }
 *   public/data/sharh/<0..63>.json        { "<HadeethEnc id>": entry }  (bucket = id % 64)
 *   node scripts/build-sharh.mjs            (--check: also print the weakest links, to read them)
 *
 * Source: HadeethEnc's Arabic download (CSV), with its version (kept in index.json and
 * shown in the app). Its terms allow republishing with: no change, addition or deletion
 * to the content; a clear credit to the publisher and the source (HadeethEnc.com); the
 * version number; no unsuitable ads. So every field is kept exactly as published:
 *   t title, h hadith text, e explanation, w word meanings, b benefits, g grade,
 *   k takhrij, u link.
 *
 * Linking: HadeethEnc quotes each hadith from the Companion on, without the chain or
 * book numbers. A book's hadith gets an explanation when at least 55% of the
 * explained text's 4-word runs (diacritics and letter forms normalised) appear in it;
 * repeated narrations in a book all get it, and when several explanations fit one
 * hadith, the closest wins. Books: the hadith-api editions the app reads (same
 * numbering) and our «رياض الصالحين» (al-Arnaut numbering).
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public/data/sharh');
const CSV = 'https://hadeethenc.com/ar/browse/download/ar/csv';
const HADITH_API = 'https://cdn.jsdelivr.net/gh/fawazahmed0/hadith-api@df57907be35291c91ad6a6691180e22ca9920784/editions';
const BOOKS = ['bukhari', 'muslim', 'abudawud', 'tirmidhi', 'nasai', 'ibnmajah', 'malik', 'nawawi', 'qudsi'];
const BUCKETS = 64;
const K = 4;
const MIN = 0.55;

function check(cond, msg) {
  if (!cond) {
    console.error(`✗ ${msg}`);
    process.exit(1);
  }
}

/** RFC 4180 CSV. */
function parseCsv(text) {
  const rows = [];
  let row = [];
  let f = '';
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          f += '"';
          i++;
        } else q = false;
      } else f += c;
    } else if (c === '"') q = true;
    else if (c === ',') {
      row.push(f);
      f = '';
    } else if (c === '\n') {
      row.push(f);
      rows.push(row);
      row = [];
      f = '';
    } else if (c !== '\r') f += c;
  }
  if (f || row.length) rows.push([...row, f]);
  return rows;
}

const norm = (s) =>
  s
    .replace(/<[^>]+>/g, ' ')
    .replace(/[ؐ-ًؚ-ٰٟۖ-ۭـ]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/[^ء-ي\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function runs(text) {
  const w = norm(text).split(' ');
  const out = new Set();
  for (let i = 0; i + K <= w.length; i++) out.add(hash(w.slice(i, i + K).join(' ')));
  return out;
}

// ---- Sources --------------------------------------------------------------------

const csvText = await (await fetch(CSV)).text();
const version = /\(v([\d.]+)\)/.exec(csvText)?.[1];
const updated = /Last update:\s*([\d-]+)/.exec(csvText)?.[1];
check(version && updated, 'HadeethEnc CSV: no version line');
const rows = parseCsv(csvText);
const head = rows.findIndex((r) => r[0] === 'id');
const H = rows[head];
const col = Object.fromEntries(H.map((h, i) => [h, i]));
for (const name of ['id', 'title', 'hadith_text', 'explanation', 'word_meanings', 'benefits', 'grade', 'takhrij', 'link']) {
  check(name in col, `HadeethEnc CSV: no column ${name}`);
}
const entries = rows.slice(head + 1).filter((r) => r.length === H.length && /^\d+$/.test(r[col.id]));
console.log(`HadeethEnc v${version} (${updated}): ${entries.length} hadith`);

/** [book, number, text] of every hadith the app shows. */
const docs = [];
for (const slug of BOOKS) {
  const res = await fetch(`${HADITH_API}/ara-${slug}.min.json`);
  check(res.ok, `hadith-api ${slug}: HTTP ${res.status}`);
  for (const h of (await res.json()).hadiths) if (h.text) docs.push([slug, h.hadithnumber, h.text]);
}
const riyad = JSON.parse(readFileSync(join(ROOT, 'public/data/riyad.json'), 'utf8'));
for (const k of riyad.kutub) for (const b of k.abwab) for (const [n, text] of b.h) docs.push(['riyad', n, text]);

// ---- Linking --------------------------------------------------------------------

const index = new Map();
docs.forEach(([, , text], id) => {
  for (const r of runs(text)) {
    let list = index.get(r);
    if (!list) index.set(r, (list = []));
    list.push(id);
  }
});

const best = new Map(); // doc id -> [entry id, score]
for (const e of entries) {
  const rs = runs(e[col.hadith_text]);
  if (rs.size < 3) continue;
  const hits = new Map();
  for (const r of rs) {
    const list = index.get(r);
    if (!list || list.length > 400) continue; // formulas every hadith shares
    for (const id of list) hits.set(id, (hits.get(id) ?? 0) + 1);
  }
  for (const [id, n] of hits) {
    const score = n / rs.size;
    if (score < MIN) continue;
    const cur = best.get(id);
    if (!cur || score > cur[1]) best.set(id, [Number(e[col.id]), score]);
  }
}

const links = Object.fromEntries([...BOOKS, 'riyad', 'dehlawi'].map((b) => [b, {}])); // a file for every book, even an empty one
const used = new Set();
for (const [id, [he]] of best) {
  const [book, n] = docs[id];
  (links[book] ??= {})[n] = he;
  used.add(he);
}

// ---- Output ---------------------------------------------------------------------

rmSync(OUT, { recursive: true, force: true });
mkdirSync(join(OUT, 'links'), { recursive: true });
for (const [book, map] of Object.entries(links)) writeFileSync(join(OUT, 'links', `${book}.json`), JSON.stringify(map));
const buckets = Array.from({ length: BUCKETS }, () => ({}));
for (const e of entries) {
  const id = Number(e[col.id]);
  if (!used.has(id)) continue;
  buckets[id % BUCKETS][id] = {
    t: e[col.title],
    h: e[col.hadith_text],
    e: e[col.explanation],
    w: e[col.word_meanings],
    b: e[col.benefits],
    g: e[col.grade],
    k: e[col.takhrij],
    u: e[col.link],
  };
}
buckets.forEach((b, i) => writeFileSync(join(OUT, `${i}.json`), JSON.stringify(b)));
writeFileSync(
  join(OUT, 'index.json'),
  JSON.stringify({ source: 'موسوعة الأحاديث النبوية', site: 'https://hadeethenc.com/ar/home', version, updated, count: used.size, buckets: BUCKETS }),
);
if (process.argv.includes('--check')) {
  const byId = new Map(entries.map((e) => [Number(e[col.id]), e]));
  const weak = [...best].sort((a, b) => a[1][1] - b[1][1]).slice(0, 12);
  for (const [id, [he, score]] of weak) {
    const [book, n, text] = docs[id];
    console.log(`\n${score.toFixed(2)} ${book} ${n}\n  book: ${norm(text).slice(0, 140)}\n  sharh: ${norm(byId.get(he)[col.hadith_text]).slice(0, 140)}`);
  }
}
const perBook = Object.fromEntries(Object.entries(links).map(([b, m]) => [b, Object.keys(m).length]));
console.log(`✓ ${used.size} explanations on ${best.size} hadith`, perBook);
