#!/usr/bin/env node
/**
 * Builds src/features/seerah/tree/trees.json — «شجرة الأنبياء» and «نسب النبي ﷺ» — from
 * the hand-written trees in scripts/family-trees.mjs.
 *
 * Each quotation is looked up, word for word (diacritics and punctuation aside), in its
 * source file from the OpenITI corpus, pinned to a commit. The build records:
 *   - the volume and page of the printed edition: the file's `PageV01P237` marks, each of
 *     which closes a page (so a passage is on the page of the first mark after it);
 *   - the heading the passage is under;
 *   - for «البداية والنهاية» and «الفصول»: the chapter and paragraph of the app's own copy
 *     (public/data/seerah, built by build-seerah.mjs from the same files), so the tree can
 *     open the place.
 * A quotation that is not found stops the build. «…» inside a quotation leaves out words
 * of the same passage (each piece must follow the one before within a short distance).
 *
 *   node scripts/build-family-trees.mjs                (downloads the pinned files)
 *   node scripts/build-family-trees.mjs --dir <folder> (reads bidaya.txt, fusul.txt,
 *                                                       hisham.txt, bukhari.txt, tabari.txt)
 *
 * Licence of the texts: OpenITI, CC BY-NC-SA 4.0; credited in Settings.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CITES, NASAB, PROPHETS, SOURCES, UNPLACED } from './family-trees.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SEERAH = join(ROOT, 'public', 'data', 'seerah');
const OUT = join(ROOT, 'src', 'features', 'seerah', 'tree', 'trees.json');
const LICENSE = { license: 'CC BY-NC-SA 4.0', licenseUrl: 'https://creativecommons.org/licenses/by-nc-sa/4.0/deed.ar' };

/** The words of a text without diacritics, punctuation or footnote numbers, one space apart. */
export const bare = (s) =>
  s
    .replace(/\[\d+\]/g, ' ')
    .replace(/[ؐ-ًؚ-ٰٟۖ-ۭـ]/g, '')
    .replace(/[^ء-ي0-9]+/g, ' ')
    .trim();

/** A paragraph of the app's copy as it reads (see src/features/seerah/data.ts). */
const plain = (p) =>
  p
    .replace(/⟦[^⟧]*⟧/g, '')
    .replace(/\s?۝\d+/g, '')
    .replace(/[﴿﴾]/g, '');

/** Where the pieces of a quotation («…» between them) are in `text`: [start, end] or null. */
export function findQuote(text, quote, from = 0) {
  const pieces = quote
    .split('…')
    .map(bare)
    .filter(Boolean);
  const at = (piece, start) => {
    for (let i = text.indexOf(piece, start); i >= 0; i = text.indexOf(piece, i + 1)) {
      const end = i + piece.length;
      if ((i === 0 || text[i - 1] === ' ') && (end === text.length || text[end] === ' ')) return i;
    }
    return -1;
  };
  for (let s = at(pieces[0], from); s >= 0; s = at(pieces[0], s + 1)) {
    let end = s + pieces[0].length;
    let ok = true;
    for (const piece of pieces.slice(1)) {
      const i = at(piece, end);
      if (i < 0 || i - end > 2000) {
        ok = false;
        break;
      }
      end = i + piece.length;
    }
    if (ok) return [s, end];
  }
  return null;
}

// ---- A source file -------------------------------------------------------------------

const heading = (s) => {
  const t = s.trim();
  const inBrackets = t.match(/^\[([^\]]+)\]/);
  return (inBrackets ? inBrackets[1] : t)
    .replace(/^\(|\)\s*:?\s*$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
};

/** The file as bare words, with the page each word is on and the headings. */
export function indexSource(raw) {
  const body = raw.replace(/\r/g, '').split('#META#Header#End#')[1];
  if (!body) throw new Error('no OpenITI header');
  const words = [];
  const marks = []; // { at, v, p }: words before `at` (and after the previous mark) are on page p of volume v
  const heads = []; // { at, level, text }
  for (const line of body.split('\n')) {
    let text;
    const hm = line.match(/^### (\|+) (.*)$/);
    if (hm) {
      // The page and hadith numbers some files keep as headings are not text.
      if (/^\[ص: \d+\]$/.test(hm[2].trim()) || /^\d+ -$/.test(hm[2].trim())) continue;
      heads.push({ at: words.length, level: hm[1].length, text: heading(hm[2]) });
      text = hm[2];
    } else text = line.replace(/^(#|~~)\s?/, ''); // a paragraph, a continued line, or a page mark on its own
    for (const tok of text.replace(/(PageV\d+P\d+)/g, ' $1 ').split(/\s+/)) {
      const m = tok.match(/^PageV(\d+)P(\d+)$/);
      if (m) {
        marks.push({ at: words.length, v: Number(m[1]), p: Number(m[2]) });
        continue;
      }
      if (/^ms\d+$/.test(tok)) continue;
      for (const w of bare(tok).split(' ')) if (w) words.push(w);
    }
  }
  const starts = [];
  let len = 0;
  for (const w of words) {
    starts.push(len);
    len += w.length + 1;
  }
  return { text: words.join(' '), words, starts, marks, heads };
}

const wordAt = (ix, pos) => {
  let lo = 0;
  let hi = ix.starts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (ix.starts[mid] <= pos) lo = mid;
    else hi = mid - 1;
  }
  return lo;
};

/** The page of word i: the first page mark after it. */
const pageOf = (ix, i) => ix.marks.find((m) => m.at > i && m.p > 0);

/** The place of a quotation in a source: volume, pages and heading. */
export function locateIn(ix, quote) {
  const hit = findQuote(ix.text, quote);
  if (!hit) return null;
  const first = wordAt(ix, hit[0]);
  const last = wordAt(ix, hit[1] - 1);
  const a = pageOf(ix, first);
  const z = pageOf(ix, last);
  const again = findQuote(ix.text, quote, hit[0] + 1);
  return {
    v: a?.v,
    pg: a && z ? (z.p !== a.p && z.v === a.v ? [a.p, z.p] : [a.p]) : undefined,
    bab: ix.heads.filter((x) => x.at <= first && x.level === 1 && x.text).pop()?.text,
    twice: Boolean(again),
  };
}

// ---- The app's copy ------------------------------------------------------------------

const readJSON = (path) => JSON.parse(readFileSync(path, 'utf8'));

/** Every block of a book in the app, as bare text: [{ n, p, t }]. */
function appBook(id) {
  const ix = readJSON(join(SEERAH, id, 'index.json'));
  const blocks = [];
  for (const part of ix.parts) {
    for (const c of part.ch) {
      const ch = readJSON(join(SEERAH, id, `${c.n}.json`));
      ch.b.forEach((b, p) => blocks.push({ n: c.n, p, t: bare(plain(typeof b === 'string' ? b : b.h)) }));
    }
  }
  return { ix, blocks };
}

/** The chapter and block of the app's copy where a quotation is (it may run over up to four blocks). */
export function locateInApp(book, quote) {
  for (let k = 1; k <= 4; k++) {
    for (let i = 0; i + k <= book.blocks.length; i++) {
      const run = book.blocks.slice(i, i + k);
      if (run.some((x) => x.n !== run[0].n)) continue;
      const text = run.map((x) => x.t).join(' ');
      if (findQuote(text, quote)) return { n: run[0].n, p: run[0].p };
    }
  }
  return null;
}

// ---- Build ---------------------------------------------------------------------------

function check(cond, msg) {
  if (!cond) {
    console.error(`✗ ${msg}`);
    process.exit(1);
  }
}

async function readSource(name, url) {
  const i = process.argv.indexOf('--dir');
  if (i > 0) return readFileSync(join(process.argv[i + 1], `${name}.txt`), 'utf8');
  const res = await fetch(url);
  check(res.ok, `${url}: HTTP ${res.status}`);
  return res.text();
}

const clean = (people) =>
  people.map((x) => {
    const out = { ...x };
    if (out.link) out.link = Object.fromEntries(Object.entries(out.link).filter(([, v]) => v !== undefined));
    return out;
  });

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const app = { qisas: appBook('qisas'), fusul: appBook('fusul') };
  const sources = {};
  for (const [id, src] of Object.entries(SOURCES)) {
    const url = src.app ? app[src.app].ix.source : src.url;
    sources[id] = { title: src.title, author: src.author, edition: src.edition, url, ...LICENSE };
  }

  const used = new Set([...PROPHETS, ...NASAB, ...UNPLACED].flatMap((x) => [...(x.link?.cites ?? []), ...(x.note?.cites ?? [])]));
  for (const key of used) check(CITES[key], `unknown quotation «${key}»`);

  const cites = {};
  for (const id of Object.keys(SOURCES)) {
    const keys = [...used].filter((k) => CITES[k].s === id);
    if (!keys.length) continue;
    const ix = indexSource(await readSource(id, sources[id].url));
    for (const key of keys) {
      const c = CITES[key];
      const place = locateIn(ix, c.q);
      check(place, `${id}: «${key}» is not in the source: ${c.q.slice(0, 90)}`);
      if (place.twice) console.log(`   · «${key}» is in ${id} more than once; the first place is kept`);
      const at = SOURCES[id].app ? locateInApp(app[SOURCES[id].app], c.q) : null;
      if (SOURCES[id].app && !at) console.log(`   · «${key}» is not in the app's copy of ${id}`);
      // The heading: the app's chapter title where the app has the passage, else the file's.
      const chapter = at && app[SOURCES[id].app].ix.parts.flatMap((p) => p.ch).find((x) => x.n === at.n)?.t;
      cites[key] = {
        s: id,
        q: c.q,
        ...(c.loc ? { loc: c.loc } : { v: place.v, pg: place.pg, bab: chapter ?? place.bab }),
        ...(at ? { at: { b: SOURCES[id].app, ...at } } : {}),
      };
    }
    console.log(`✓ ${sources[id].title}: ${keys.length} quotations found`);
  }

  const data = { sources, cites, prophets: clean(PROPHETS), unplaced: clean(UNPLACED), nasab: clean(NASAB) };
  writeFileSync(OUT, `${JSON.stringify(data, null, 1)}\n`);
  console.log(`✓ ${OUT.replace(ROOT, '.')}: ${PROPHETS.length} + ${NASAB.length} people, ${used.size} quotations`);
}
