#!/usr/bin/env node
/**
 * Builds public/data/seerah/ — two books by Ibn Kathir (d. 774 AH) from the OpenITI
 * corpus (Shamela texts), for the «السيرة وقصص الأنبياء» section:
 *   qisas  «قصص الأنبياء»: the stories of the prophets, Adam to ʿĪsā, from «البداية
 *          والنهاية», edited by عبد الله بن عبد المحسن التركي (دار هجر، الأولى 1418هـ).
 *          (A separate «قصص الأنبياء» file, ed. مصطفى عبد الواحد 1968, was read first and
 *          set aside: it is an OCR text with slips inside the quoted verses.)
 *   fusul  «الفصول في سيرة الرسول ﷺ», edited by محمد العيد الخطراوي and محيي الدين
 *          مستو (مؤسسة علوم القرآن، الثالثة 1403هـ).
 * Output: <book>/index.json (credit, parts, chapter titles) and <book>/<n>.json (one
 * chapter: { t, b: [block…] }, a block being a paragraph string or { h } for a heading).
 *
 *   node scripts/build-seerah.mjs                    (downloads the pinned files)
 *   node scripts/build-seerah.mjs --dir <folder>     (reads bidaya.txt and fusul.txt)
 *   … --check                                        (also lists every verse quotation
 *                                                     that is not word for word the Quran)
 *
 * Licence: OpenITI, CC BY-NC-SA 4.0 (release on Zenodo). The app is free and open
 * source; the credit is shown under every chapter and in Settings.
 *
 * Only the author's text is kept. From «الفصول» the last part, «خصائص رسول الله ﷺ»,
 * is left out: it is fiqh (purity, prayer, marriage …), and the app gives no rulings.
 * The words are the file's; what changes is markup and punctuation:
 *   - OpenITI markup: `### |` headings (the editor's square brackets around a title are
 *     dropped), `#` paragraph, `~~` continuation, `PageV..P..` and `ms..` markers.
 *   - The digitisation starts a new paragraph at every printed page; a paragraph that
 *     does not end a sentence is joined to the next one.
 *   - A heading repeated as the first line under it (the file keeps both copies) is
 *     dropped once.
 *   - Quoted verses, {…} in the file, are written ﴿…﴾ followed by their place in the
 *     Quran, ⟦surah:from-to⟧, found here by looking the quotation up in the Quran text
 *     (public/data/quran/search.json). The file's own references after a quotation
 *     («[الفجر: 6]», often repeated at the start of the next paragraph, sometimes with
 *     the wrong number) are dropped where ours is found; kept where it is not.
 *   - « ; » (Shamela's Arabic semicolon) becomes «؛», and a stray «.» after «« goes.
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public', 'data', 'seerah');

/** Pinned to the commit that was reviewed (master on 2026-12-13). */
const COMMIT = '6abbc68e11b268171fdcd86b571ee6e262edce4c';
const BASE = `https://raw.githubusercontent.com/OpenITI/0775AH/${COMMIT}/data/0774IbnKathir`;
const FILES = {
  bidaya: `${BASE}/0774IbnKathir.Bidaya/0774IbnKathir.Bidaya.Shamela0004445-ara1.completed`,
  fusul: `${BASE}/0774IbnKathir.FusulMinSira/0774IbnKathir.FusulMinSira.Shamela0009241-ara1`,
};
const LICENSE = { license: 'CC BY-NC-SA 4.0', licenseUrl: 'https://creativecommons.org/licenses/by-nc-sa/4.0/deed.ar', text: 'OpenITI' };

function check(cond, msg) {
  if (!cond) {
    console.error(`✗ ${msg}`);
    process.exit(1);
  }
}

// ---- Finding a quotation in the Quran ------------------------------------------------

const SURAHS = JSON.parse(readFileSync(join(ROOT, 'src/data/chapters.json'), 'utf8'));
const DIACRITICS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;

/**
 * The letters of a word that every spelling of it shares: no diacritics, alif, hamza or
 * hamza seat, no doubled و/ي, no final ي (the mushaf drops it in «الوادِ», «هدانِ»,
 * «تُعلِّمَنِ»). So «سوءة» = «سوأة», «بقية» = «بقيت», «أئنك» = «أَإِنَّكَ», «مئارب» =
 * «مَآرِب», «شئ» = «شَيْء», «داود» = «دَاوُودَ».
 */
export function skeleton(word) {
  const s = word
    .replace(DIACRITICS, '')
    .replace(/\u064A\u0621/g, '\u0626')
    .replace(/\u0625\u064A/g, '\u0626')
    .replace(/[\u0627\u0623\u0625\u0622\u0671\u0621\u0649\u0626\u0624]/g, '')
    .replace(/\u0629/g, '\u062A')
    .replace(/[^\u0621-\u064A]/g, '')
    .replace(/\u0648\u0648/g, '\u0648')
    .replace(/\u064A\u064A/g, '\u064A');
  const w = s.length > 1 ? s.replace(/\u064A$/, '') : s;
  return NUN_AS_TANWEEN[w] ?? w;
}

/** The two words whose nūn of emphasis the mushaf writes as tanwīn: «وَلَيَكُونًا» (يوسف 32), «لَنَسْفَعًا» (العلق 15). */
const NUN_AS_TANWEEN = { وليكونن: 'وليكون', لنسفعن: 'لنسفع' };

/** A text's word skeletons run together; a leading «يا» counts as its own word («ياأيها»). */
export const skeletonOf = (text) =>
  text
    .replace(/(^|\s)يا(?=[\u0621-\u064A])/g, '$1يا ')
    .split(/\s+/)
    .map(skeleton)
    .join('');

const AYAT = JSON.parse(readFileSync(join(ROOT, 'public/data/quran/search.json'), 'utf8'));
/** The mushaf word by word: [skeleton, text, surah, ayah]. A pause mark stays with the word before it. */
const WORDS = [];
for (const [s, a, text] of AYAT) {
  for (const tok of text.split(/\s+/)) {
    const sk = skeletonOf(tok);
    const prev = WORDS[WORDS.length - 1];
    if (!sk) {
      if (prev && prev[2] === s && prev[3] === a) prev[1] += ` ${tok}`;
      continue;
    }
    WORDS.push([sk, tok, s, a]);
  }
}
let QURAN = '';
const WORD_AT = new Map();
const WORD_END = new Map();
WORDS.forEach((w, i) => {
  WORD_AT.set(QURAN.length, i);
  QURAN += w[0];
  WORD_END.set(QURAN.length, i);
});

/** Word ranges [first, last] where a skeleton is the mushaf's text, word for word. */
function find(sk) {
  const out = [];
  for (let p = QURAN.indexOf(sk); p >= 0 && out.length < 400; p = QURAN.indexOf(sk, p + 1)) {
    const i = WORD_AT.get(p);
    const j = WORD_END.get(p + sk.length);
    if (i !== undefined && j !== undefined) out.push([i, j]);
  }
  return out;
}

/**
 * Where a piece of a quotation is in the mushaf. An author often starts a quotation
 * without the verse's opening «و» or «ف» («خذ بيدك» for «وَخُذْ بِيَدِكَ»), or with
 * one it does not have; the run found then starts at the mushaf's own word.
 */
function places(piece) {
  const sk = skeletonOf(piece);
  if (sk.length < 3) return [];
  const exact = find(sk);
  if (exact.length) return exact;
  const bare = /^[\u0648\u0641]/.test(sk) ? sk.slice(1) : sk;
  for (const v of [`\u0648${bare}`, `\u0641${bare}`, bare]) {
    if (v === sk) continue;
    const at = find(v);
    if (at.length) return at;
  }
  return [];
}

/** What joins the runs of verse inside one quotation. */
const SEP = /(\*|\s-\s|\.\.+|…|\[[^\]]*\]|إلى قوله:?|إلى آخر الآيات?|إلى آخرها|(?<=^|\s)الآيات?(?=\s|$))/;

/**
 * The runs of the mushaf a quotation is made of, in order: { i, j } word ranges, with
 * { sep } for what the author put between them; null when a run is not the mushaf's text
 * word for word. `hint` = [surah, ayah] (the file's reference or the verse before) chooses
 * between places a phrase repeats.
 */
export function locate(quote, hint) {
  const parts = quote.split(SEP);
  // A piece too short to find alone («الر», «الم») is read with the one after it.
  for (let k = 0; k + 2 < parts.length; k += 2) {
    const sk = skeletonOf(parts[k]);
    if (sk && sk.length < 3 && !/^(إلى|الآي)/.test(parts[k + 1].trim())) {
      parts.splice(k, 3, `${parts[k]} ${parts[k + 2]}`);
      k -= 2;
    }
  }
  const runs = [];
  let near = hint;
  for (let k = 0; k < parts.length; k++) {
    const part = parts[k];
    if (k % 2) {
      runs.push({ sep: part.trim() });
      continue;
    }
    if (!skeletonOf(part)) continue;
    const at = places(part);
    if (!at.length) return null;
    const score = ([i]) => {
      const [, , s, a] = WORDS[i];
      return near ? (s === near[0] ? Math.abs(a - near[1]) : 10_000 + Math.abs(s - near[0])) : i;
    };
    const [i, j] = at.reduce((x, y) => (score(y) < score(x) ? y : x));
    runs.push({ i, j });
    near = [WORDS[j][2], WORDS[j][3]];
  }
  return runs.some((r) => r.i !== undefined) ? runs : null;
}

/**
 * The mushaf's words i…j with «۝N» after each ayah that ends inside the run (and at its
 * end when the run ends with the ayah), and the run's place «⟦surah:from-to⟧».
 */
function verseText(i, j) {
  let text = '';
  for (let k = i; k <= j; k++) {
    text += `${k > i ? ' ' : ''}${WORDS[k][1]}`;
    const next = WORDS[k + 1];
    if (!next || next[3] !== WORDS[k][3] || next[2] !== WORDS[k][2]) text += ` ۝${WORDS[k][3]}`;
  }
  const [, , s, a] = WORDS[i];
  const [, , s2, b] = WORDS[j];
  return `﴿${text}﴾⟦${s}:${a}${s2 === s && b > a ? `-${b}` : ''}⟧`;
}

/** A located quotation in the mushaf's words: contiguous runs join, a gap shows the author's link or «…». */
function render(runs) {
  const groups = [];
  let pending = [];
  for (const r of runs) {
    if (r.sep !== undefined) {
      pending.push(r.sep);
      continue;
    }
    const last = groups[groups.length - 1];
    if (last && r.i === last.j + 1) last.j = r.j;
    else groups.push({ i: r.i, j: r.j, before: pending });
    pending = [];
  }
  const link = (seps) => {
    const words = seps.filter((x) => x && !/^(\*|-|\.\.+|…|\[[^\]]*\])$/.test(x));
    return words.length ? ` ${words.join(' ')} ` : ' … ';
  };
  return groups
    .map((g, n) => `${n ? link(g.before) : ''}${verseText(g.i, g.j)}`)
    .join('')
    .concat(pending.some((x) => /^الآي/.test(x)) ? ` ${pending.find((x) => /^الآي/.test(x))}` : '');
}

/** «[الفجر: 6]» or «[الفجر: 6 - 8]» → [surah, ayah]. */
function parseRef(ref) {
  const m = ref.match(/^\[\s*([؀-ۿ ]+?)\s*:\s*(\d+)/);
  if (!m) return null;
  const name = m[1].replace(/^سورة\s+/, '');
  const c = SURAHS.find((x) => x.ar === name || skeletonOf(x.ar) === skeletonOf(name));
  return c ? [c.id, Number(m[2])] : null;
}

const REF = /\[\s*[؀-ۿ ]+\s*:\s*[\d\s\-–,،]+\]/;

// ---- Text --------------------------------------------------------------------------

function tidy(s) {
  return s
    .replace(/«\.\s*/g, '«')
    .replace(/\s+;\s*/g, '؛ ')
    .replace(/\s+([،,.:؛؟!])/g, '$1')
    .replace(/\[\s+/g, '[')
    .replace(/\s+\]/g, ']')
    .replace(/\{\s+/g, '{')
    .replace(/\s+\}/g, '}')
    .replace(/\s+/g, ' ')
    .trim();
}

export function clean(s) {
  return tidy(
    s
      .replace(/PageV\d+P\d+/g, ' ')
      .replace(/\bms\d+\b/g, ' ')
      .replace(/(^|\s)#(?=\s)/g, ' '),
  );
}

const heading = (s) =>
  clean(s)
    .replace(/^\[([^\]]+)\]/, '$1')
    .replace(/[[\]]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/** A paragraph that ends like this ends a sentence. */
const ENDS = /[.؟!?:»}\]*)]$/;

/** The file's body as blocks: { h } for a heading, a string for a paragraph. */
export function blocks(src) {
  const body = src.replace(/\r/g, '').split('#META#Header#End#')[1];
  check(body, 'no OpenITI header');
  const out = [];
  let open = false;
  for (const line of body.split('\n')) {
    let m;
    if ((m = line.match(/^### \|+ (.*)$/))) {
      out.push({ h: heading(m[1]) });
      open = false;
    } else if (line.startsWith('# ') || line.startsWith('~~')) {
      const text = clean(line.slice(2));
      if (!text) continue;
      const last = out[out.length - 1];
      if ((line.startsWith('~~') || open) && typeof last === 'string') out[out.length - 1] = tidy(`${last} ${text}`);
      else {
        // The file keeps a title twice: as the heading and as the line under it.
        if (last?.h && skeletonOf(text) === skeletonOf(last.h)) continue;
        out.push(text);
      }
      open = !ENDS.test(out[out.length - 1]);
    }
  }
  return out;
}

/** Quotations and references in one paragraph; `state.near` carries the last verse found. */
function verses(p, state, stats) {
  // A reference left at the start of a paragraph repeats the one after the last quotation.
  if (state.dropLead) p = p.replace(new RegExp(`^(?:${REF.source}\\s*\\.?\\s*)+`), '');
  state.dropLead = false;
  let out = '';
  let rest = p;
  for (;;) {
    const open = rest.indexOf('{');
    if (open < 0) break;
    const close = rest.indexOf('}', open);
    if (close < 0) break;
    out += rest.slice(0, open);
    const quote = rest.slice(open + 1, close).trim();
    rest = rest.slice(close + 1);
    const refMatch = rest.match(new RegExp(`^\\s*(${REF.source})`));
    const hint = (refMatch && parseRef(refMatch[1])) || state.near;
    const runs = locate(quote, hint);
    stats.quotes++;
    if (runs) {
      stats.found++;
      out += render(runs);
      const last = runs.filter((r) => r.j !== undefined).pop();
      state.near = [WORDS[last.j][2], WORDS[last.j][3]];
      if (refMatch) rest = rest.slice(refMatch[0].length);
      if (!rest.trim()) state.dropLead = true;
    } else {
      // Not the mushaf's words (the author shortened or reworded it): his text, the file's reference.
      stats.missing.push(quote);
      out += `﴿${quote}﴾`;
    }
  }
  return tidy(out + rest);
}

/** Checks the verses of every chapter, in reading order. */
function finish(book, chapterList, stats) {
  const state = { near: null, dropLead: false };
  for (const ch of chapterList) {
    ch.b = ch.b
      .map((b) => (typeof b === 'string' ? verses(b, state, stats) : { h: b.h }))
      .filter((b) => typeof b !== 'string' || b.length > 0);
    check(ch.b.some((b) => typeof b === 'string'), `${book.id}: chapter «${ch.t}» has no text`);
  }
  return book;
}

/** Cuts the blocks into chapters where `plan` says (by heading); `t` is the list's title. */
export function chapters(list, plan) {
  const out = [];
  let ch = null;
  let next = 0;
  for (const b of list) {
    const step = plan[next];
    if (step && b.h?.startsWith(step.at)) {
      next++;
      out.push((ch = { t: step.t, b: [] }));
    }
    check(ch, `text before the first chapter: ${JSON.stringify(b).slice(0, 80)}`);
    ch.b.push(b);
  }
  check(next === plan.length, `heading not found: «${plan[next]?.at}»`);
  return out;
}

// ---- قصص الأنبياء (from «البداية والنهاية») -----------------------------------------

/** The stories, by the heading each starts at, in the book's order. */
export const QISAS = [
  { at: 'باب ما ورد في خلق آدم', t: 'آدم عليه السلام' },
  { at: 'ذكر إدريس عليه السلام', t: 'إدريس عليه السلام' },
  { at: 'قصة نوح عليه السلام', t: 'نوح عليه السلام' },
  { at: 'قصة هود عليه السلام', t: 'هود عليه السلام' },
  { at: 'قصة صالح نبي ثمود', t: 'صالح عليه السلام' },
  { at: 'قصة إبراهيم الخليل', t: 'إبراهيم الخليل عليه السلام' },
  { at: 'ومما وقع في حياة إبراهيم الخليل من الأمور العظيمة', t: 'لوط عليه السلام' },
  { at: 'قصة مدين قوم شعيب', t: 'شعيب عليه السلام' },
  { at: 'باب ذكر ذرية إبراهيم', t: 'إسماعيل وإسحاق عليهما السلام' },
  { at: 'ذكر ما وقع من الأمور العجيبة في حياة إسرائيل', t: 'يعقوب ويوسف عليهما السلام' },
  { at: 'قصة نبي الله أيوب', t: 'أيوب عليه السلام' },
  { at: 'وهذه قصة ذي الكفل', t: 'ذو الكفل' },
  { at: 'باب ذكر أمم أهلكوا بعامة', t: 'أصحاب الرس وأصحاب القرية' },
  { at: 'قصة يونس عليه', t: 'يونس عليه السلام' },
  { at: 'قصة موسى الكليم', t: 'موسى الكليم عليه السلام' },
  { at: 'فصل فيما كان من أمر بني إسرائيل بعد هلاك فرعون', t: 'بنو إسرائيل بعد هلاك فرعون' },
  { at: 'ذكر فضائل موسى عليه السلام', t: 'فضائل موسى ووفاته' },
  { at: 'ذكر نبوة يوشع', t: 'يوشع بن نون عليه السلام' },
  { at: 'ذكر قصتي الخضر وإلياس', t: 'الخضر وإلياس عليهما السلام' },
  { at: 'باب ذكر جماعة من أنبياء بني إسرائيل بعد موسى', t: 'حزقيل واليسع وشمويل' },
  { at: 'قصة داود عليه السلام', t: 'داود عليه السلام' },
  { at: 'قصة سليمان بن داود', t: 'سليمان عليه السلام' },
  { at: 'باب ذكر جماعة من أنبياء بني إسرائيل بعد داود وسليمان', t: 'شعيا وأرميا ودانيال والعزير' },
  { at: 'قصة زكريا ويحيى', t: 'زكريا ويحيى عليهما السلام' },
  { at: 'قصة عيسى بن مريم', t: 'عيسى ابن مريم عليه السلام' },
];
const QISAS_TO = 'كتاب أخبار الماضين من بني إسرائيل';

function qisasBook(src, stats) {
  const list = blocks(src);
  const from = list.findIndex((b) => b.h?.startsWith(QISAS[0].at));
  const to = list.findIndex((b) => b.h?.startsWith(QISAS_TO));
  check(from > 0 && to > from, 'البداية والنهاية: the stories were not found');
  const chs = chapters(list.slice(from, to), QISAS);
  return finish(
    {
      id: 'qisas',
      title: 'قصص الأنبياء',
      author: 'الحافظ أبو الفداء إسماعيل بن كثير (ت 774هـ)',
      edition: 'من كتابه «البداية والنهاية»، تحقيق عبد الله بن عبد المحسن التركي، دار هجر، الطبعة الأولى 1418هـ/1997م',
      note: 'قصص الأنبياء من آدم إلى عيسى عليهم السلام، كما ساقها ابن كثير في أول تاريخه.',
      source: FILES.bidaya,
      ...LICENSE,
      parts: [{ t: '', ch: chs }],
    },
    chs,
    stats,
  );
}

// ---- الفصول في السيرة --------------------------------------------------------------

const FUSUL_PARTS = [
  { at: 'الجزء الأول', t: 'سيرته ﷺ وغزواته' },
  { at: 'الجزء الثاني', t: 'أحواله ﷺ وشمائله' },
];
const FUSUL_TO = 'فصل خصائص رسول الله';

function fusulBook(src, stats) {
  const list = blocks(src);
  const from = list.findIndex((b) => b.h === 'مقدمة المؤلف');
  const to = list.findIndex((b) => b.h?.startsWith(FUSUL_TO));
  check(from >= 0 && to > from, "الفصول: the author's text was not found");
  const parts = [];
  let part = null;
  let ch = null;
  for (const b of list.slice(from, to)) {
    if (typeof b !== 'string') {
      const p = FUSUL_PARTS.find((x) => b.h.startsWith(x.at));
      if (p) {
        parts.push((part = { t: p.t, ch: [] }));
        ch = null;
        continue;
      }
      // «فصل …» opens a chapter; other headings («بعث حمزة», «غزوة العشيرة») are inside one.
      if (b.h === 'مقدمة المؤلف' || b.h.startsWith('فصل')) {
        if (!part) parts.push((part = { t: '', ch: [] }));
        part.ch.push((ch = { t: b.h.replace(/^فصل\s+/, ''), b: [b] }));
        continue;
      }
    }
    check(ch, `الفصول: text outside a chapter: ${JSON.stringify(b).slice(0, 80)}`);
    ch.b.push(b);
  }
  return finish(
    {
      id: 'fusul',
      title: 'الفصول في سيرة الرسول ﷺ',
      author: 'الحافظ أبو الفداء إسماعيل بن كثير (ت 774هـ)',
      edition: 'تحقيق محمد العيد الخطراوي ومحيي الدين مستو، مؤسسة علوم القرآن، الطبعة الثالثة 1403هـ',
      note: 'مختصر في السيرة النبوية والشمائل. تُرك منه القسم الأخير «خصائص رسول الله ﷺ» لأنه مسائل فقهية.',
      source: FILES.fusul,
      ...LICENSE,
      parts,
    },
    parts.flatMap((p) => p.ch),
    stats,
  );
}

// ---- Output ------------------------------------------------------------------------

function write(book) {
  const dir = join(OUT, book.id);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  let n = 0;
  const parts = book.parts.map((p) => ({
    t: p.t,
    ch: p.ch.map((c) => {
      n++;
      writeFileSync(join(dir, `${n}.json`), JSON.stringify({ t: c.t, b: c.b }));
      const words = c.b.reduce((sum, b) => sum + (typeof b === 'string' ? b.split(' ').length : 0), 0);
      return { n, t: c.t, w: words };
    }),
  }));
  const { parts: _parts, ...meta } = book;
  writeFileSync(join(dir, 'index.json'), JSON.stringify({ ...meta, parts }));
  return n;
}

async function read(name) {
  const i = process.argv.indexOf('--dir');
  if (i > 0) return readFileSync(join(process.argv[i + 1], `${name}.txt`), 'utf8');
  const res = await fetch(FILES[name]);
  check(res.ok, `${FILES[name]}: HTTP ${res.status}`);
  return res.text();
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  for (const [name, build] of [
    ['bidaya', qisasBook],
    ['fusul', fusulBook],
  ]) {
    const stats = { quotes: 0, found: 0, missing: [] };
    const book = build(await read(name), stats);
    const n = write(book);
    console.log(`✓ ${book.title}: ${n} chapters; ${stats.found} of ${stats.quotes} verse quotations found in the Quran`);
    if (process.argv.includes('--check')) for (const q of stats.missing) console.log(`   ✗ ${q.slice(0, 140)}`);
  }
}
