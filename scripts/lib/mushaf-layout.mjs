/**
 * Lays out the Madinah mushaf page by page from the Quran.com API words
 * (`/verses/by_chapter?words=true`), for any print the API describes: each word
 * carries its page and line in that print. Used by build-quran-data.mjs (1421
 * print, `code_v2`) and build-mushaf-1405.mjs (1405 print, `code_v1`).
 *
 * `verses`: every verse of the Quran in order, as the API returns them.
 * `code`:   the word field that holds the glyph (`code_v2` or `code_v1`).
 * Returns the pages ({ p, juz, hizb, rub, k: verse keys, l: lines }) and, per verse
 * key, { page, juz, hizb, rub, sajdah }. Throws when a page does not come out whole.
 */
export function layoutPages(verses, code) {
  const verseInfo = new Map(); // key -> { page, juz, hizb, rub, sajdah }
  const byPage = Array.from({ length: 605 }, () => ({ keys: [], words: [] }));
  for (const v of verses) {
    verseInfo.set(v.verse_key, {
      page: v.page_number,
      juz: v.juz_number,
      hizb: v.hizb_number,
      rub: v.rub_el_hizb_number,
      sajdah: v.sajdah_number != null,
    });
    for (const w of v.words) {
      const bucket = byPage[w.page_number];
      if (bucket.keys[bucket.keys.length - 1] !== v.verse_key) bucket.keys.push(v.verse_key);
      bucket.words.push({ ...w, vi: bucket.keys.length - 1, key: v.verse_key });
    }
  }
  const pages = [];
  for (let p = 1; p <= 604; p++) {
    const keys = byPage[p].keys;
    const lines = new Map(); // line -> words
    for (const w of byPage[p].words) {
      const t = w.char_type_name === 'end' ? 1 : 0; // 1 = ayah-number marker
      if (!w[code]) throw new Error(`page ${p}: a word of ${w.key} has no ${code}`);
      if (!lines.has(w.line_number)) lines.set(w.line_number, []);
      lines.get(w.line_number).push([w[code], w.vi, t]);
    }

    // Lines with no words are surah headers / basmala. Work out which.
    const used = [...lines.keys()].sort((a, b) => a - b);
    const maxLine = p <= 2 ? Math.max(...used) : 15;
    const firstVerseOfLine = (ln) => keys[lines.get(ln)[0][1]];
    const out = [];
    const pendingEmpty = [];
    const flushEmpty = (nextSurah, trailing = false) => {
      // Fill empty lines that precede a surah start: [header, basmala] pattern.
      const n = pendingEmpty.length;
      if (!n) return;
      const needsBasmala = nextSurah !== 1 && nextSurah !== 9;
      pendingEmpty.forEach((ln, i) => {
        if (trailing) {
          out.push({ n: ln, t: i === 0 || !needsBasmala ? 's' : 'b', s: nextSurah });
          return;
        }
        const isLast = i === n - 1;
        if (needsBasmala && isLast && n >= 2) out.push({ n: ln, t: 'b', s: nextSurah });
        else if (needsBasmala && n === 1) out.push({ n: ln, t: 'b', s: nextSurah });
        else out.push({ n: ln, t: 's', s: nextSurah });
      });
      pendingEmpty.length = 0;
    };
    for (let ln = 1; ln <= maxLine; ln++) {
      if (!lines.has(ln)) {
        pendingEmpty.push(ln);
        continue;
      }
      const [s, a] = firstVerseOfLine(ln).split(':').map(Number);
      if (pendingEmpty.length) flushEmpty(a === 1 ? s : s);
      out.push({ n: ln, t: 'a', w: lines.get(ln) });
    }
    if (pendingEmpty.length) {
      // Trailing empty lines: header (+ basmala) of the surah that starts on the next page.
      const lastKey = keys[keys.length - 1];
      const nextSurah = Number(lastKey.split(':')[0]) + 1;
      flushEmpty(nextSurah, true);
    }
    if (p > 2 && out.length !== 15) throw new Error(`page ${p}: ${out.length} lines`);
    const first = verseInfo.get(keys[0]);
    pages.push({ p, juz: first.juz, hizb: first.hizb, rub: first.rub, k: keys, l: out });
  }
  return { pages, verseInfo };
}

/** First and last page of each surah (1..114), from the pages' verse keys. */
export function surahPages(pages) {
  const out = [];
  for (const pg of pages) {
    for (const key of pg.k) {
      const s = Number(key.split(':')[0]);
      out[s - 1] ??= [pg.p, pg.p];
      out[s - 1][1] = pg.p;
    }
  }
  return out;
}
