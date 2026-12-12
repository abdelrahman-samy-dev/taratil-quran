#!/usr/bin/env node
/**
 * Builds the mushaf pages of the six other narrations the King Fahd Complex publishes:
 * Qalun and Warsh (Nafi'), al-Bazzi (Ibn Kathir), al-Duri and al-Susi (Abu 'Amr)
 * and Shu'bah ('Asim):
 *   public/data/riwayat/<key>/{1..604}.json
 *   public/fonts/riwayat/<key>.ttf
 *   public/data/riwayat/<key>/index.json  (per surah: ayah count, start pages, ayah lengths)
 *   node scripts/build-riwayat.mjs
 *
 * Source: quran-ws/quran-text, pinned to one commit. It repackages the King Fahd
 * Complex's own Unicode releases (v3.0, 2026; Duri V20, 2022) word
 * by word, with the line and page breaks of the Complex's Madinah printing, and maps
 * every ayah to the other narrations' counts. The text is the Complex's (used under
 * its terms: free, unmodified, credited); quran-ws's own work is CC BY 4.0.
 * The fonts are the Complex's, the exact files the text was checked against
 * (their SHA-256 is verified below).
 *
 * Each edition keeps its printed ayah count: later Madani for Qalun and Warsh (6214),
 * Makki for al-Bazzi (6220, the Fatiha's basmala counted), first Madani for al-Duri
 * (6217) and al-Susi (6218), Kufi for Shu'bah (6236, as Hafs). The count is pinned
 * below so a change upstream fails the build.
 * Pages, juz and surah starts match our Hafs mushaf (checked below), so the app
 * keeps one page numbering; only ayah numbers differ, mapped through `h`.
 *
 * Page file: { p, juz, hizb, k: ayah keys in this narration's count,
 *   h: the Hafs keys each one covers, x: full text of the ayat the page cuts (by index), l: lines }.
 * Lines: 's' surah header, 'b' basmala (text in `x`), 'a' words [text, ayah index, isEnd].
 * The ayah-end sign is its own word: ۝ + the number, which the Complex's v3.0 fonts draw
 * as the numbered ornament. al-Duri's older font (V20) draws the digits alone as the
 * ornament and ۝ as a second, empty one, so its sign is the number only.
 */
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const COMMIT = 'c3b19838f0c46adc09be0b6a2c7db337052993a5';
const BASE = `https://raw.githubusercontent.com/quran-ws/quran-text/${COMMIT}/data`;
const RIWAYAT = [
  { key: 'qalun', font: 'UthmanicQaloun-v-3.0.ttf', count: 6214, basmala: false },
  { key: 'warsh', font: 'UthmanicWarsh-v-3.0.ttf', count: 6214, basmala: false },
  { key: 'bazzi', font: 'UthmanicBazzi-v-3.0.ttf', count: 6220, basmala: true },
  { key: 'duri', font: 'UthmanicDouri-V20.ttf', count: 6217, basmala: false, sign: '' },
  { key: 'susi', font: 'UthmanicSousi-v-3.0.ttf', count: 6218, basmala: false },
  { key: 'shubah', font: 'UthmanicShubah-v-3.0.ttf', count: 6236, basmala: true },
];
const only = process.argv.slice(2);
const PAGES = 604;
const AR = '٠١٢٣٤٥٦٧٨٩';
const arNum = (n) => String(n).replace(/\d/g, (d) => AR[d]);

async function get(path, as = 'json') {
  const res = await fetch(`${BASE}/${path}`);
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return as === 'json' ? res.json() : as === 'text' ? res.text() : Buffer.from(await res.arrayBuffer());
}

function check(cond, msg) {
  if (!cond) throw new Error(msg);
}

const chapters = JSON.parse(readFileSync(join(ROOT, 'src', 'data', 'chapters.json'), 'utf8'));
const JUZ_PAGES = [
  1, 22, 42, 62, 82, 102, 121, 142, 162, 182, 201, 222, 242, 262, 282, 302, 322, 342, 362, 382, 402, 422, 442, 462, 482, 502, 522, 542, 562,
  582,
];

// Hafs key -> this narration's key(s), from the cross-narration ayah map.
const mapCsv = (await get('ayah-map.csv', 'text')).trim().split(/\r?\n/);
const head = mapCsv[0].split(',');

for (const { key, font, count, basmala: basmalaCounted, sign = '۝' } of RIWAYAT) {
  if (only.length && !only.includes(key)) continue;
  const m = await get(`mushaf/${key}.json`);
  check(m.mushaf.key === key, `${key}: wrong file`);
  check(
    m.counting.ayah_count === count && m.counting.basmalah_counted === basmalaCounted,
    `${key}: count ${m.counting.ayah_count}, basmala counted ${m.counting.basmalah_counted}`,
  );
  check(m.page_starts.length === PAGES, `${key}: ${m.page_starts.length} pages`);

  const fontBytes = await get(`fonts/${font}`, 'bin');
  const sha = createHash('sha256').update(fontBytes).digest('hex');
  check(sha === m.font.sha256, `${key}: font SHA-256 ${sha} is not the one the text was checked against`);

  const words = m.words;
  const W = words.length;
  // Marks re-attached as the release prints them: "after" glued to the word, "before" (۞) in front.
  const after = new Map();
  const before = new Map();
  for (const [w, t] of m.marks) {
    const mt = m.mark_types[t];
    const map = mt.side === 'after' ? after : before;
    map.set(w, (map.get(w) ?? '') + mt.sign);
  }
  const word = (i) => (before.has(i) ? `${before.get(i)} ` : '') + words[i] + (after.get(i) ?? '');

  // Ayah index k (0..6213) -> surah, number, first and last word.
  const ayat = [];
  m.surahs.forEach((s) => {
    for (let a = 0; a < s.ayah_count; a++) {
      const k = s.first_ayah + a;
      ayat.push({
        s: s.number,
        a: a + 1,
        from: m.ayah_starts[k],
        to: (m.ayah_starts[k + 1] ?? W) - 1,
      });
    }
  });
  check(ayat.length === count, `${key}: ${ayat.length} ayat`);
  const keyIndex = new Map(ayat.map((x, k) => [`${x.s}:${x.a}`, k]));
  const ayahOfWord = new Int32Array(W).fill(-1);
  ayat.forEach((x, k) => {
    for (let w = x.from; w <= x.to; w++) ayahOfWord[w] = k;
  });

  // This narration's key -> Hafs keys it covers.
  const col = head.indexOf(key);
  check(col > 0, `${key}: not in ayah-map.csv`);
  const toHafs = new Map();
  for (const row of mapCsv.slice(1)) {
    const c = row.split(',');
    const hafs = `${c[0]}:${c[1]}`;
    const [s, range] = c[col].split(':');
    if (!range || range === '0') continue; // unnumbered in this edition (the Fatiha's basmala)
    const [a, b = a] = range.split('-').map(Number);
    for (let n = a; n <= b; n++) {
      const k = `${s}:${n}`;
      toHafs.set(k, [...(toHafs.get(k) ?? []), hafs]);
    }
  }
  for (const x of ayat) check(toHafs.has(`${x.s}:${x.a}`), `${key}: ${x.s}:${x.a} has no Hafs counterpart`);

  const basmala = [0, 1, 2, 3].map(word).join(' ');
  // The Fatiha's basmala is words 0-3: ayah 1 where it is counted, an unnumbered line where not.
  check(
    basmalaCounted ? ayahOfWord[0] === 0 && ayahOfWord[3] === 0 && ayahOfWord[4] === 1 : ayahOfWord[0] === -1 && ayahOfWord[4] === 0,
    `${key}: the Fatiha's basmala is not words 0-3`,
  );
  const surahStart = new Map(m.surahs.map((s) => [s.number === 1 ? 0 : m.ayah_starts[s.first_ayah], s]));
  const countBefore = (arr, w) => arr.filter((x) => x <= w).length;
  const pageOf = (w) => countBefore(m.page_starts, w);
  // al-Bazzi's release marks no juz or hizb; its pages are the same, so the juz come from Hafs.
  const juzPages = m.juz_starts ? m.juz_starts.map(pageOf) : JUZ_PAGES;
  const hizbPages = m.hizb_starts?.map(pageOf);
  check(juzPages.join() === JUZ_PAGES.join(), `${key}: juz start pages differ from Hafs`);

  const out = join(ROOT, 'public', 'data', 'riwayat', key);
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  const surahPage = new Map();

  for (let p = 1; p <= PAGES; p++) {
    const first = m.page_starts[p - 1];
    const end = m.page_starts[p] ?? W;
    const starts = m.line_starts.filter((x) => x >= first && x < end);
    const keys = [];
    const index = new Map();
    const lines = [];
    const add = (line) => lines.push({ n: lines.length + 1, ...line });
    starts.forEach((from, i) => {
      const to = (starts[i + 1] ?? end) - 1;
      const s = surahStart.get(from);
      if (s) {
        surahPage.set(s.number, p);
        add({ t: 's', s: s.number });
        if (s.number !== 1 && s.has_basmalah) add({ t: 'b', s: s.number, x: basmala });
      }
      if (ayahOfWord[from] === -1) {
        // The Fatiha's basmala, printed on its own line without a number.
        check(p === 1 && from === 0 && to === 3, `${key}: unnumbered words on page ${p}`);
        add({ t: 'b', s: 1, x: basmala });
        return;
      }
      const w = [];
      for (let i = from; i <= to; i++) {
        const k = ayahOfWord[i];
        const x = ayat[k];
        const ak = `${x.s}:${x.a}`;
        if (!index.has(ak)) {
          index.set(ak, keys.length);
          keys.push(ak);
        }
        const vi = index.get(ak);
        w.push([word(i), vi, 0]);
        if (i === x.to) w.push([sign + arNum(x.a), vi, 1]);
      }
      add({ t: 'a', w });
    });
    check(lines.length === (p <= 2 ? 8 : 15), `${key}: page ${p} has ${lines.length} lines`);
    // Full text only for ayat the page cuts (they run on from or onto another page);
    // the others are read from the page's own words.
    const cut = {};
    keys.forEach((ak, vi) => {
      const x = ayat[keyIndex.get(ak)];
      if (x.from >= first && x.to < end) return;
      const ws = [];
      for (let i = x.from; i <= x.to; i++) ws.push(word(i));
      cut[vi] = ws.join(' ');
    });
    const data = {
      p,
      // As printed in the margin: the juz and hizb that start on or before this page.
      juz: countBefore(juzPages, p),
      ...(hizbPages && { hizb: countBefore(hizbPages, p) }),
      k: keys,
      h: keys.map((k) => toHafs.get(k)),
      x: cut,
      l: lines,
    };
    writeFileSync(join(out, `${p}.json`), JSON.stringify(data));
  }

  for (const c of chapters) {
    check(surahPage.get(c.id) === c.pages[0], `${key}: surah ${c.id} starts on page ${surahPage.get(c.id)}, Hafs on ${c.pages[0]}`);
  }

  // index.json, for following a recitation in this narration: per surah, the ayah count,
  // the page each ayah starts on (as an offset from the surah's first page) and each
  // ayah's length in letters (to estimate timings when a recording has none).
  const letters = (k) => {
    let n = 0;
    for (let i = ayat[k].from; i <= ayat[k].to; i++) n += (words[i].normalize('NFD').match(/\p{L}/gu) ?? []).length;
    return n;
  };
  const index = { c: [], p: [], w: [] };
  for (const c of chapters) {
    const ks = ayat.flatMap((x, k) => (x.s === c.id ? [k] : []));
    index.c.push(ks.length);
    index.p.push(ks.map((k) => pageOf(ayat[k].from) - c.pages[0]));
    index.w.push(ks.map(letters));
  }
  check(index.c.reduce((t, n) => t + n, 0) === count, `${key}: index counts`);
  check(index.p.every((ps) => ps.every((d, i) => d >= 0 && (i === 0 || d >= ps[i - 1]))), `${key}: index pages`);
  writeFileSync(join(out, 'index.json'), JSON.stringify(index));

  mkdirSync(join(ROOT, 'public', 'fonts', 'riwayat'), { recursive: true });
  writeFileSync(join(ROOT, 'public', 'fonts', 'riwayat', `${key}.ttf`), fontBytes);
  console.log(`✓ ${key}: ${PAGES} pages, ${ayat.length} ayat, font ${sha.slice(0, 12)}…`);
}
