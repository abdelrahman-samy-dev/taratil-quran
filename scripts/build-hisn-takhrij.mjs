#!/usr/bin/env node
/**
 * Adds the book's own takhrij (where each dhikr is narrated, e.g. «البخاري،
 * برقم 6306») to public/data/hisn.json as `s` on each item.
 *   node scripts/build-hisn-takhrij.mjs   (run after build-hisn.mjs)
 *
 * Source: the database of the open-source HisnElmoslem app (muslimpack,
 * GPL-3.0), pinned to one commit, which carries the book's footnote for each
 * dhikr. Its rows are matched to ours chapter by chapter, in order, by text
 * similarity and repeat count.
 *
 * Left without a reference on purpose (better none than a wrong one):
 * - dhikrs whose reference disagrees with a second, independent copy of the
 *   book's footnotes (rn0x/hisn_almuslim_json), including #211 where the
 *   database repeats the previous chapter's reference;
 * - dhikrs whose match is not certain.
 * The app's own grading column (`hokm`) is not used: it is not from the book.
 */
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const FILE = join(ROOT, 'public', 'data', 'hisn.json');
const DB_URL =
  'https://raw.githubusercontent.com/muslimpack/HisnElmoslem_App/1a2d45bfbdc572482ecaf72f358fe7f787cde294/hisnelmoslem/assets/db/hisn_elmoslem.db';

/** Book dhikr numbers (1..267) left without a reference, with the reason. */
const SKIP = {
  11: 'differs from the second copy',
  20: 'same reference as the next dhikr in the database',
  21: 'same reference as the previous dhikr in the database',
  22: 'differs from the second copy',
  39: 'differs from the second copy',
  71: 'uncertain match',
  134: 'differs from the second copy',
  141: 'differs from the second copy',
  182: 'differs from the second copy',
  183: 'differs from the second copy',
  197: 'differs from the second copy',
  201: 'differs from the second copy',
  211: 'database repeats the previous chapter',
  228: 'uncertain match',
  229: 'uncertain match',
  244: 'uncertain match',
};

/** Glyphs of the printed book's symbol font. */
const GLYPHS = [
  [/\s*×/g, ' ﷺ'],
  [/\s*‘/g, ' رحمه الله'],
  [/\s*’/g, ' رضي الله عنها'],
  [/\s*\^/g, ' رضي الله عنهما'],
];

export function cleanSource(s) {
  let out = s;
  for (const [re, to] of GLYPHS) out = out.replace(re, to);
  return out
    .replace(/\s*\n+\s*/g, ' ')
    .replace(/\s+([،,.:])/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

const norm = (s) =>
  (s || '')
    .replace(/[ً-ٰٟـ]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[^ء-ي ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const tokens = (s) => new Set(norm(s).split(' ').filter((w) => w.length > 1));
function overlap(a, b) {
  const A = tokens(a);
  const B = tokens(b);
  if (!A.size || !B.size) return 0;
  let n = 0;
  for (const w of A) if (B.has(w)) n++;
  return n / Math.min(A.size, B.size);
}
const isQuran = (t) => /[﴿{]/.test(t) || /^\(?\(?\s*يقرأ|يقرأ\s|سورة/.test(t);

async function loadDb() {
  const res = await fetch(DB_URL);
  if (!res.ok) throw new Error(`database: HTTP ${res.status}`);
  const dir = mkdtempSync(join(tmpdir(), 'hisn-'));
  const path = join(dir, 'hisn.db');
  writeFileSync(path, Buffer.from(await res.arrayBuffer()));
  const db = new DatabaseSync(path, { readOnly: true });
  const titles = db.prepare('SELECT id, "order" AS ord FROM titles ORDER BY "order"').all();
  const contents = db
    .prepare('SELECT titleId, "order" AS ord, content, count, source FROM contents ORDER BY titleId, "order"')
    .all();
  db.close();
  rmSync(dir, { recursive: true, force: true });
  return { titles, contents };
}

const data = JSON.parse(readFileSync(FILE, 'utf8'));
const { titles, contents } = await loadDb();
const byTitle = new Map();
for (const c of contents) {
  if (!byTitle.has(c.titleId)) byTitle.set(c.titleId, []);
  byTitle.get(c.titleId).push(c);
}
const titleAt = (ord) => titles.find((t) => t.ord === ord)?.id;

let num = 0;
let added = 0;
const weak = [];
for (let ch = 1; ch <= 132; ch++) {
  const items = data.chapters[String(ch)].items;
  // The database adds two chapters at the start and splits morning/evening (our 27).
  const orders = ch <= 26 ? [ch + 2] : ch === 27 ? [29, 30] : [ch + 3];
  const pools = orders.map((o) => byTitle.get(titleAt(o)) ?? []);
  const from = pools.map(() => 0);
  for (const item of items) {
    num++;
    delete item.s;
    let best = null;
    pools.forEach((pool, pi) => {
      for (let k = from[pi]; k < pool.length; k++) {
        const row = pool[k];
        let score = /QuranText/.test(row.content) ? (isQuran(item.t) ? 0.95 : 0) : overlap(item.t, row.content);
        if (row.count === item.n) score += 0.03;
        score -= 0.002 * (k - from[pi]);
        if (!best || score > best.score) best = { score, row, pi, k };
      }
    });
    if (!best || best.score < 0.55) {
      weak.push(num);
      continue;
    }
    from[best.pi] = best.k + 1;
    if (SKIP[num] || !best.row.source?.trim()) continue;
    item.s = cleanSource(best.row.source);
    added++;
  }
}

if (num !== 267) throw new Error(`expected 267 dhikrs, found ${num}`);
const unexpected = weak.filter((n) => !SKIP[n]);
if (unexpected.length) throw new Error(`uncertain matches not in SKIP: ${unexpected.join(', ')}`);
data.source.takhrij = {
  name: 'قاعدة بيانات تطبيق حصن المسلم مفتوح المصدر (muslimpack)',
  url: 'https://github.com/muslimpack/HisnElmoslem_App',
  license: 'GPL-3.0',
};
writeFileSync(FILE, JSON.stringify(data));
console.log(`hisn.json: references on ${added} of ${num} dhikrs, ${Object.keys(SKIP).length} left out on purpose`);
