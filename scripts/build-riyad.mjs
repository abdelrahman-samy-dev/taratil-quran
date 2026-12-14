#!/usr/bin/env node
/**
 * Builds public/data/riyad.json — the whole of «رياض الصالحين» by al-Nawawi
 * (d. 676 AH) from the OpenITI corpus: the Shamela text of the edition edited
 * by شعيب الأرنؤوط (مؤسسة الرسالة، الطبعة الثالثة ١٤١٩هـ/١٩٩٨م).
 *   node scripts/build-riyad.mjs                 (downloads the pinned file)
 *   node scripts/build-riyad.mjs --file <path>   (reads a local copy)
 *
 * Licence: OpenITI, CC BY-NC-SA 4.0 (release on Zenodo, record 17767721).
 * The app is free and open source; the credit is shown in the book view and
 * in Settings → «مصادر البيانات».
 *
 * The text is kept exactly as the file has it (it has no tashkeel). Only the
 * OpenITI markup is removed:
 *   `### | …` كتاب, `### || N- …` باب, `### ||| a/n-` hadith header
 *   (a = number inside the باب, n = the edition's running number);
 *   `#` starts a paragraph, `~~` continues it; `PageV01P123` page and
 *   `ms123` milestone markers; `%~%` between the two halves of a verse of
 *   poetry (shown as « … »). Shamela starts every printed page with a new
 *   paragraph, so a paragraph cut by a page marker is joined again when the
 *   text before the marker does not end a sentence (. ؟ ! or a closing quote).
 * Text before a باب's first hadith is al-Nawawi's introduction to the باب
 * (verses and his words) and is kept as the باب's `i`. The author's preface
 * is the intro of the first group. Everything after a hadith header up to the
 * next header (his notes, takhrij, «متفق عليه» …) stays with that hadith.
 *
 * The first part of the book (the preface and أبواب ١–٨٣) has no كتاب title
 * in the file, which marks it only «[مقدمة المؤلف]»; the app labels that group
 * «المقدمات», the name it is known by. The other 18 كتب carry their own titles.
 *
 * Numbering: the edition's running numbers (al-Arnaʾūṭ), 1–1896. sunnah.com
 * numbers this book differently in places; we never mix the two. The file has
 * a few digitisation slips; each was checked in context and corrected only
 * where the surrounding numbers leave no doubt (see CORRECTIONS). The number
 * inside the باب is not shown in the app, so its own slips (e.g. «1/19» for
 * 7/19, «2/612» opening باب 285) are left alone.
 *
 * Text: the file's typing slips are corrected after parsing by the fixes in
 * scripts/data/riyad-fixes.json (see applyFixes). Each one was found by
 * comparing the text word by word with two other digital copies of the book
 * and checked against a printed copy; anything that could be a real
 * difference between editions, or a spelling habit, is left as the file has
 * it.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public', 'data', 'riyad.json');
const FIXES = join(ROOT, 'scripts', 'data', 'riyad-fixes.json');

/** Pinned to the commit that was reviewed (same bytes as master on 2026-12-10). */
const COMMIT = '6dca5e250b9e4405b93c4a5e73cfffdef5d7fef7';
export const SOURCE_URL = `https://raw.githubusercontent.com/OpenITI/0700AH/${COMMIT}/data/0676Nawawi/0676Nawawi.RiyadSalihin/0676Nawawi.RiyadSalihin.Shamela0012014-ara1.mARkdown`;

export const SOURCE = {
  book: 'رياض الصالحين',
  author: 'أبو زكريا محيي الدين يحيى بن شرف النووي',
  editor: 'شعيب الأرنؤوط',
  edition: 'الطبعة الثالثة، 1419هـ/1998م',
  publisher: 'مؤسسة الرسالة، بيروت',
  text: 'OpenITI',
  url: 'https://zenodo.org/records/17767721',
  file: SOURCE_URL,
  license: 'CC BY-NC-SA 4.0',
  licenseUrl: 'https://creativecommons.org/licenses/by-nc-sa/4.0/',
};

/**
 * Running numbers corrected, keyed by the باب and the header as written
 * ("a/n"). Evidence for each:
 *
 * - باب 5 (المراقبة): «2/62» → 61 and «3/63» → 62. The file reads 1/60, 2/62,
 *   3/63, 4/63, 5/64: 61 is missing and 63 appears twice, while al-Nawawi's
 *   own ordinals in the text run الأول، الثاني، الثالث، الرابع without a gap.
 * - باب 13: «19/139» → 135. It sits between 18/134 and 20/136; 135 is
 *   missing and 139 appears again, in its place, as 23/139.
 * - باب 36: «1/989» → 289. Between 8/288 and 2/290; 289 is missing and the
 *   real 989 comes later in the book.
 * - باب 42: «1/241» → 341. Between 5/340 and 2/342; 341 is missing and 241
 *   is already used in باب 27.
 * - باب 248: «3/453», «4/454», «5/55», «6/56» → 1453–1456. Between 2/1452
 *   and 7/1457 the leading digits were dropped; 1453–1456 are missing and
 *   453, 454, 55 and 56 are already used earlier in the book.
 * - باب 285: «2/612» → 1612 and «3/13» → 1613. Between 1/1611 and 1/1614,
 *   same dropped leading digits.
 * - باب 310: «2/1967» → 1697. Between 1/1696 and 3/1698 (transposed digits;
 *   the book ends at 1896).
 *
 * Structure fixes (no number changed, no text moved):
 * - Two hadith headers are written inside the text instead of as headers:
 *   «# 11/501-وعن أبي هريرة …» (باب 56, between 10/500 and 12/502) and
 *   «# 13/1892 وعن أبي سعيد …» (باب 372, between 12/1891 and 14/1893).
 *   They are read as headers, so 501 and 1892 are separate hadiths.
 * - باب 228: a header «228-» (the باب's own number, no running number)
 *   followed by «باب استحباب صوم ستة من أيام من شوال» repeats the باب's
 *   title in the body, with a «...» placeholder before it. It is not a hadith
 *   and is dropped with its placeholder; the title is the باب heading.
 * - «1/975- 1»: the stray «1» after the header is dropped.
 *
 * Nothing was left unresolved: the result is 1–1896 with no gap or repeat.
 */
export const CORRECTIONS = [
  { bab: 5, raw: '2/62', n: 61 },
  { bab: 5, raw: '3/63', n: 62 },
  { bab: 13, raw: '19/139', n: 135 },
  { bab: 36, raw: '1/989', n: 289 },
  { bab: 42, raw: '1/241', n: 341 },
  { bab: 248, raw: '3/453', n: 1453 },
  { bab: 248, raw: '4/454', n: 1454 },
  { bab: 248, raw: '5/55', n: 1455 },
  { bab: 248, raw: '6/56', n: 1456 },
  { bab: 285, raw: '2/612', n: 1612 },
  { bab: 285, raw: '3/13', n: 1613 },
  { bab: 310, raw: '2/1967', n: 1697 },
];

const PAGE = /PageV\d+P\d+/g;
const MILESTONE = /\bms\d+\b/g;
/** Sentence ends: a paragraph ending like this is not joined across a page break. */
const ENDS = /[.؟!?"»”]$/;

function clean(s) {
  return s
    .replace(PAGE, ' ')
    .replace(MILESTONE, ' ')
    .replace(/%~%/g, ' … ')
    .replace(/[ \t ]+/g, ' ')
    .trim();
}

/**
 * A hadith header: "1/681-", "3/ 15-", "3//701-", "2/2 -", "416-5/" (written
 * right to left) or "346-" (no number inside the باب). Returns the running
 * number and the "a/n" key used by CORRECTIONS.
 */
export function parseHeader(h) {
  const s = h.trim();
  let m = s.match(/^(\d+)\s*\/+\s*(\d+)\s*-?/);
  if (m) return { n: Number(m[2]), raw: `${Number(m[1])}/${Number(m[2])}`, inBab: true };
  m = s.match(/^(\d+)\s*-\s*(\d+)\s*\/$/);
  if (m) return { n: Number(m[1]), raw: `${Number(m[2])}/${Number(m[1])}`, inBab: true };
  m = s.match(/^(\d+)\s*-?$/);
  if (m) return { n: Number(m[1]), raw: m[1], inBab: false };
  return null;
}

/** "# 11/501-وعن …" — a header written at the start of a paragraph. */
const INLINE_HEADER = /^(\d+)\s*\/\s*(\d+)\s*-?\s*(?=[؀-ۿ])/;

/**
 * Parses the OpenITI file into
 *   { kutub: [{ t, it?, i?, abwab: [{ n, t, i?, h: [[n, text], …] }] }] }
 * Paragraphs inside a text are separated by "\n".
 * Throws if the numbering is not 1…N without gaps after the corrections.
 */
export function parseRiyad(src, corrections = CORRECTIONS) {
  const lines = src.replace(/\r/g, '').split('\n');
  const start = lines.findIndex((l) => l.startsWith('#META#Header#End'));
  const kutub = [];
  let kitab = null;
  let bab = null;
  /** Paragraph list that receives text (kitab intro, باب intro or hadith); null = skip. */
  let paras = null;
  let pageBreak = false;
  let skipping = false;
  const used = new Set();
  const notes = [];

  const newHadith = (head) => {
    if (!bab) throw new Error(`hadith ${head.raw} before any باب`);
    const fix = corrections.find((c) => c.bab === bab.n && c.raw === head.raw);
    if (fix) used.add(fix);
    const h = { n: fix ? fix.n : head.n, paras: [] };
    bab.h.push(h);
    paras = h.paras;
    skipping = false;
  };

  for (let i = start + 1; i < lines.length; i++) {
    const line = lines[i];
    let m;
    if ((m = line.match(/^### \| (.*)$/))) {
      const title = clean(m[1]);
      kitab =
        title === '[مقدمة المؤلف]'
          ? { t: 'المقدمات', it: 'مقدمة المؤلف', paras: [], abwab: [] }
          : { t: title, paras: [], abwab: [] };
      kutub.push(kitab);
      bab = null;
      paras = kitab.paras;
      pageBreak = skipping = false;
      continue;
    }
    if ((m = line.match(/^### \|\| (\d+)\s*[-–]?\s*(.*)$/))) {
      bab = { n: Number(m[1]), t: clean(m[2]), paras: [], h: [] };
      kitab.abwab.push(bab);
      paras = bab.paras;
      pageBreak = skipping = false;
      continue;
    }
    if ((m = line.match(/^### \|\|\| (.*)$/))) {
      const head = parseHeader(m[1]);
      if (!head) throw new Error(`unreadable hadith header on line ${i + 1}: ${line}`);
      pageBreak = false;
      if (!head.inBab && head.n === bab?.n && !bab.h.length) {
        // باب 228: the باب's title repeated in the body under its own number.
        notes.push(`line ${i + 1}: duplicate title of باب ${bab.n} dropped`);
        paras = null;
        skipping = true;
        continue;
      }
      newHadith(head);
      continue;
    }
    const hadPage = /PageV\d+P\d+/.test(line);
    if (hadPage && !clean(line)) {
      pageBreak = true;
      continue;
    }
    const cont = line.startsWith('~~');
    const para = line.startsWith('#') && !line.startsWith('#META');
    if (!cont && !para) {
      if (line.trim()) throw new Error(`unexpected line ${i + 1}: ${line}`);
      continue;
    }
    let text = clean(line.slice(cont ? 2 : 1));
    if (para && (m = text.match(INLINE_HEADER)) && bab) {
      newHadith({ n: Number(m[2]), raw: `${Number(m[1])}/${Number(m[2])}` });
      notes.push(`line ${i + 1}: header ${m[1]}/${m[2]} written inside the text`);
      text = text.slice(m[0].length);
    }
    if (skipping) {
      if (para && !/^(\.\.\.|باب )/.test(text)) throw new Error(`unexpected text after duplicate title, line ${i + 1}`);
      pageBreak = hadPage;
      continue;
    }
    if (!paras) throw new Error(`text outside any section on line ${i + 1}`);
    if (text === '...' && para && !paras.length) {
      // Shamela's placeholder for an empty intro.
      pageBreak = hadPage;
      continue;
    }
    const last = paras.length - 1;
    if (text) {
      if (cont && last >= 0) paras[last] = `${paras[last]} ${text}`;
      else if (para && pageBreak && last >= 0 && !ENDS.test(paras[last])) paras[last] = `${paras[last]} ${text}`;
      else paras.push(text);
    }
    pageBreak = hadPage;
  }

  // Numbering must now be 1…N with no gap or repeat, and every correction used.
  const unused = corrections.filter((c) => !used.has(c));
  if (unused.length) throw new Error(`corrections not applied: ${JSON.stringify(unused)}`);
  const numbers = kutub.flatMap((k) => k.abwab.flatMap((b) => b.h.map((h) => h.n)));
  numbers.forEach((n, i) => {
    if (n !== i + 1) throw new Error(`numbering breaks at position ${i + 1}: ${numbers[i - 1]} → ${n}`);
  });
  const babs = kutub.flatMap((k) => k.abwab.map((b) => b.n));
  babs.forEach((n, i) => {
    if (n !== i + 1) throw new Error(`باب numbering breaks at position ${i + 1}: ${n}`);
  });

  const join = (p) => p.join('\n');
  return {
    notes,
    kutub: kutub.map((k) => ({
      t: k.t,
      ...(k.it ? { it: k.it } : {}),
      ...(k.paras.length ? { i: join(k.paras) } : {}),
      abwab: k.abwab.map((b) => ({
        n: b.n,
        t: b.t,
        ...(b.paras.length ? { i: join(b.paras) } : {}),
        h: b.h.map((h) => {
          if (!h.paras.length) throw new Error(`hadith ${h.n} has no text`);
          return [h.n, join(h.paras)];
        }),
      })),
    })),
  };
}

/**
 * Applies the text fixes, in order, to the parsed book (in place) and returns
 * it. A fix is { at, from, to, p, why }:
 *   at   where: `h:N` hadith N, `t:N` / `i:N` the title / intro of باب N,
 *        `preface` the author's preface (the intro of the first group);
 *   from the text exactly as the file has it, which must occur exactly once
 *        there (enough of the context is included to make it unique);
 *   to   the corrected text;
 *   p    the page of the printed copy it was checked on: «رياض الصالحين»,
 *        tahqiq د. ماهر ياسين الفحل, دار ابن كثير، الطبعة الأولى 1428هـ/2007م.
 *        Only the wording was compared; nothing else of that edition is used;
 *   why  the kind of slip (letter, joined words, split word, missing word …).
 * Throws when a fix names an unknown place or its `from` is not found exactly
 * once, so a change in the source can never apply a fix in the wrong spot.
 */
export function applyFixes(kutub, fixes) {
  const places = new Map([['preface', [kutub[0], 'i']]]);
  for (const k of kutub) {
    for (const b of k.abwab) {
      places.set(`t:${b.n}`, [b, 't']);
      if (b.i !== undefined) places.set(`i:${b.n}`, [b, 'i']);
      for (const h of b.h) places.set(`h:${h[0]}`, [h, 1]);
    }
  }
  for (const f of fixes) {
    const place = places.get(f.at);
    if (!place || typeof place[0][place[1]] !== 'string') throw new Error(`fix for an unknown place: ${f.at}`);
    const [obj, key] = place;
    const found = obj[key].split(f.from).length - 1;
    if (!f.from || found !== 1) throw new Error(`fix ${f.at} «${f.from}»: found ${found} times, expected once`);
    obj[key] = obj[key].replace(f.from, () => f.to);
    if (!obj[key].trim()) throw new Error(`fix ${f.at} leaves an empty text`);
  }
  return kutub;
}

async function download(url) {
  for (let attempt = 1; ; attempt++) {
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`${r.status} ${url}`);
      return await r.text();
    } catch (e) {
      if (attempt >= 3) throw e;
      await new Promise((res) => setTimeout(res, 1000 * attempt));
    }
  }
}

async function main() {
  const fileArg = process.argv.indexOf('--file');
  const src = fileArg > 0 ? readFileSync(process.argv[fileArg + 1], 'utf8') : await download(SOURCE_URL);
  const { kutub, notes } = parseRiyad(src);
  const fixes = JSON.parse(readFileSync(FIXES, 'utf8'));
  applyFixes(kutub, fixes);
  writeFileSync(OUT, `${JSON.stringify({ source: SOURCE, kutub })}\n`);
  const abwab = kutub.flatMap((k) => k.abwab);
  const hadiths = abwab.flatMap((b) => b.h);
  for (const n of notes) console.log(`  ${n}`);
  console.log(`  ${fixes.length} text fixes applied`);
  console.log(
    `riyad.json: ${kutub.length} groups, ${abwab.length} أبواب (${abwab.filter((b) => !b.h.length).length} without hadith), ` +
      `${hadiths.length} hadith (${hadiths[0][0]}–${hadiths[hadiths.length - 1][0]})`,
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
