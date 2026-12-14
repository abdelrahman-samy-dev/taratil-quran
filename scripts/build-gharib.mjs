#!/usr/bin/env node
/**
 * Builds «غريب القرآن»: the meanings of the uncommon words of each ayah, from three
 * classical books, tied to the words they explain:
 *   public/data/gharib/{1..114}.json   [ayah, from, to, book, meaning][]  (word indices in quran/text)
 *   public/data/gharib/index.json      { source, url, version, books, n: entries per surah, align }
 *   public/data/gharib/search.json     [surah, ayah, words, book, meaning][]  (for the search page)
 *
 * `align` is for the few ayat whose words our text splits otherwise than the mushaf page
 * («بَعۡدَ مَا» is one word on the page, «لَّوۡمَا» two): per ayah key, the text words
 * [from, to] of each word on the page, so a tap on the page finds its meaning.
 *   node scripts/build-gharib.mjs
 *
 * Books (classical, no rights claimed on them):
 *   0  «التبيان في تفسير غريب القرآن» — ابن الهائم (ت ٨١٥ هـ), from Quranpedia's meanings
 *      dump (each ayah's words with their meaning).
 *   1  «نزهة القلوب» — أبو بكر السجستاني (ت ٣٣٠ هـ), from Quranpedia's book dump. Ibn al-Haim
 *      built his book on it (his «زه» marks its passages), so it only fills words
 *      al-Tibyan leaves out.
 *   2  «تفسير غريب القرآن» — ابن قتيبة الدينوري (ت ٢٧٦ هـ), from the OpenITI corpus: the
 *      Shamela text of the edition by أحمد صقر, at a pinned commit (QUTAYBA below). It only
 *      fills words neither book above explains.
 * Left out on purpose: Makhlouf's «كلمات القرآن» and al-Khudayri's «السراج» (rights
 * held by their heirs and publisher); «تذكرة الأريب» of Ibn al-Jawzi (its digital texts,
 * Quranpedia's and OpenITI's alike, drop hamzas and have too many typing errors to show
 * as the Quran's explanation); Zayd ibn Ali's «غريب القرآن» and Abu Ubayda's «مجاز القرآن»
 * in Quranpedia's text (many typing errors in a sample, and the Majaz is mostly grammar);
 * Abu Hayyan's «تحفة الأريب» (in alphabetical order: most words cannot be tied to one ayah).
 *
 * Sources and licences:
 *   - https://quranpedia.net/dumps (books 0 and 1). Licence (in each dump's `license`): free
 *     inside apps and websites; republishing the data as a downloadable dataset (as this
 *     repository does) requires crediting Quranpedia.net with a link and the dump's
 *     version, which index.json, the app and the README give.
 *   - OpenITI (book 2), CC BY-NC-SA 4.0: the app and the README credit the book, its editor,
 *     OpenITI and the licence, and index.json names the file and commit.
 *
 * Every entry is placed on the words it explains in our Hafs text (the same words as
 * the mushaf glyphs, see quran/text). The book quotes the words in plain spelling, so
 * they are compared by consonants only; an entry that is not found in its own ayah is
 * dropped (the dumps misplace some), never moved. (Ibn Qutayba's edition numbers a few
 * ayat one to three off ours: a quotation that is surely the Quran's is looked for in
 * the nearest ayat too, see qutaybaPlace.)
 */
import { gunzipSync } from 'node:zlib';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DUMPS = 'https://quranpedia.net/dumps';
const OUT = join(ROOT, 'public/data/gharib');
const TIBYAN = 327; // book id in meanings.json
const NUZHA = 27760; // tafsir-book dump id
const QUTAYBA = {
  commit: 'fd63638f690c1989966d9cc7612145fca19d878b', // OpenITI/0300AH
  file: 'data/0276IbnQutaybaDinawari/0276IbnQutaybaDinawari.GharibQuran/0276IbnQutaybaDinawari.GharibQuran.Shamela0003259-ara1',
};
const QUTAYBA_RAW = `https://raw.githubusercontent.com/OpenITI/0300AH/${QUTAYBA.commit}/${QUTAYBA.file}`;
const QUTAYBA_PAGE = `https://github.com/OpenITI/0300AH/blob/${QUTAYBA.commit}/${QUTAYBA.file}`;

/**
 * Typing slips in the OpenITI text of Ibn Qutayba, mended before it is read: [the text,
 * the mended text, why]. Found by comparing its words with the book's other digitization
 * (the edition of سعيد اللحام, OpenITI Shamela0023621 and Quranpedia's book 341), which
 * has the mended reading — all but the last, which both have.
 */
const QUTAYBA_FIXES = [
  ['لا يحلمنكم بغض قوم', 'لا يحملنكم بغض قوم', '5:2 «ولا يجرمنكم»: two letters swapped'],
  ['غير مثلا لأنقس', 'غير مثل الأنقس', '6:7, a verse: the alif went over the space (the next line: «أراد: غير مثل النقس»)'],
  ['ويقال: نزع بيننا: إذا أفسد', 'ويقال: نزغ بيننا: إذا أفسد', '7:200 «ينزغنك»: غين typed as عين'],
  ['القوم كانوا أنجيه ... واصطربت', 'القوم كانوا أنجيه ... واضطربت', '12:80, a verse: ضاد typed as صاد'],
  ['أي صلو {بكرة وعشيا}', 'أي صلوا {بكرة وعشيا}', '19:11 «سبحوا»: the final alif dropped'],
  ['لأنه يقاله له يوم', 'لأنه يقال له يوم', '30:27: a stray ه'],
  ['القوس: الذارع؛', 'القوس: الذراع؛', '53:9: two letters swapped (the same line: «قدر ذراعين»)'],
  ['يقال: ضرت في الحكم', 'يقال: ضزت في الحكم', '53:22 «ضيزى» (ضاز يضيز): زاي typed as راء'],
  ['من دونها ماوراءها', 'من دونها ما وراءها', '54:54, a verse: the space between two words lost'],
  ['و"والوجد": المقدرة', 'و"الوجد": المقدرة', '65:6 «وجدكم»: the و written twice (in both digitizations)'],
];

async function dump(name) {
  const res = await fetch(`${DUMPS}/${name}`);
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
  return JSON.parse(gunzipSync(Buffer.from(await res.arrayBuffer())).toString('utf8'));
}

function check(cond, msg) {
  if (!cond) {
    console.error(`✗ ${msg}`);
    process.exit(1);
  }
}

// ---- Matching -------------------------------------------------------------------

const MARKS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;

/** Consonant skeleton: no marks, no long vowels or hamza seats (they differ between the spellings). */
const skeleton = (s) =>
  s
    .replace(MARKS, '')
    .replace(/[ءأإآٱؤئاويى]/g, '')
    .replace(/ة/g, 'ت')
    .replace(/[^ء-ي]/g, '')
    .replace(/ل+/g, 'ل'); // «الليل» is «ٱلَّيۡل» in the mushaf: a run of lams counts as one

/** Letters with the vowels kept: marks dropped, alif and ya forms unified. */
const light = (s) =>
  s
    .replace(MARKS, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[^ء-ي]/g, '');

/** The words of an ayah as the mushaf shows them (the rub' and sajdah signs are not words). */
const words = (v) =>
  v
    .trim()
    .split(/\s+/)
    .filter((w) => !/^[۞۩]$/.test(w));

/** Skeletons of what may come before a word in the ayah but not in the book's quotation. */
const CLITICS = ['', 'ل', 'ول', 'فل', 'بل', 'كل', 'لل', 'و', 'ف', 'ب', 'ك'];

/** How alike two strings are, 0..1 (twice the longest common subsequence over both lengths). */
function likeness(a, b) {
  if (!a || !b) return 0;
  let prev = new Array(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i++) {
    const row = [0];
    for (let j = 1; j <= b.length; j++) row[j] = a[i - 1] === b[j - 1] ? prev[j - 1] + 1 : Math.max(prev[j], row[j - 1]);
    prev = row;
  }
  return (2 * prev[b.length]) / (a.length + b.length);
}

/**
 * [from, to] word indices of `phrase` in the ayah, or null: a run of whole words whose
 * skeletons spell the phrase's (the spellings may split words differently, as in
 * «يا أيها» / «يَٰٓأَيُّهَا», so words are joined before comparing). Of several runs, the
 * one closest with its vowels wins, and it must be close enough: «أماني» and «مِنْ» share
 * a skeleton but are different words.
 */
function locate(ayahWords, phrase) {
  const p = skeleton(phrase);
  const q = light(phrase);
  if (!q) return null;
  if (p.length < 2) {
    // One consonant («إِدًّا», «طُوًى», «أَبَىٰ») says too little: compare the whole word,
    // vowels included, allowing the conjunction before it in the ayah.
    if (/\s/.test(phrase.trim())) return null;
    const i = ayahWords.findIndex((w) => [q, `و${q}`, `ف${q}`].includes(light(w)));
    return i < 0 ? null : [i, i];
  }
  const sk = ayahWords.map(skeleton);
  let best = null;
  let score = 0;
  for (let i = 0; i < sk.length; i++) {
    // The books often quote a word without the article or conjunction it has in the ayah.
    for (const pre of CLITICS) {
      if (!sk[i].startsWith(pre)) continue;
      let run = sk[i].slice(pre.length);
      if (!run || !p.startsWith(run)) continue;
      for (let j = i; run.length <= p.length; ) {
        if (run === p) {
          const like = likeness(light(ayahWords.slice(i, j + 1).join('')), q);
          if (like > score) [best, score] = [[i, j], like];
          break;
        }
        if (++j >= sk.length) break;
        run = (run + sk[j]).replace(/ل+/g, 'ل'); // as the phrase's skeleton is: «أُنزِلَ إِلَيۡكَ» is «نزلك»
      }
    }
  }
  return score >= 0.6 ? best : null;
}

// ---- Cleaning -------------------------------------------------------------------

const AR_LETTER = 'ء-ي';

/** Tidies a meaning: the dumps drop the footnote numbers but keep their spaces and sigla. */
function tidy(s) {
  return s
    .replace(/<br\s*\/?>/g, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/\[\s*زه\s*\]|-\s*زه\s*-|(?<![\u0621-\u064A])زه(?![\u0621-\u064A])/g, ' ') // Ibn al-Haim's «زه» (from Nuzhat al-Qulub)
    .replace(/«\s*[0-9٠-٩]+\s*»/g, ' ') // footnote numbers
    .replace(/[0-9]+/g, '') // and the ones left glued to the text (the books' own numbers are Arabic digits)
    .replace(/\s+/g, ' ')
    .replace(/\s+([.،:؛؟!)\]»])/g, '$1')
    .replace(/([(\[«])\s+/g, '$1')
    .replace(new RegExp(`([.،:؛؟!])(?=[${AR_LETTER}])`, 'g'), '$1 ')
    .replace(/^[\s:،.-]+/, '')
    .trim();
}

/**
 * «انظر ٨٧ من البقرة»: Nuzhat al-Qulub points to where it explained a word first. In the app
 * the meaning stands by the ayah itself, so the pointer is dropped (an entry that is only a
 * pointer is not kept at all).
 */
const XREF = /\s*و?انظر\s+[٠-٩]+\s+من\s+(?:هذه السورة|آل عمران|[^\s.،؛(]+)(?:\s*و\s*[٠-٩]+\s+من\s+(?:هذه السورة|آل عمران|[^\s.،؛(]+))*\s*\.?/g;
/** A lead-in left at the end of a meaning («وأما قوله:», «كقوله عز وجل:») when the quotation after it went to its own entry. */
const TRAIL = /\s*(?:(?:و(?:أما\s+)?)?قوله|كقوله|كما قال|ومعنى|\[ثم قال\])(?:\s+تعالى|\s+عز وجل)?\s*:?\s*$/;

/** Also drops a lead-in or a comma left at the end. */
const dropXref = (m) =>
  tidy(m.replace(XREF, ' ').replace(/\.\(/g, '. ('))
    .replace(TRAIL, '')
    .replace(/\s*[،؛,]+$/, '');

// ---- Books ----------------------------------------------------------------------

/** Short vowels and sukun (the meanings use shaddah alone; the quoted words are vowelled). */
const VOWELLED = /[\u064B-\u0650\u0652]/;

const SURAH_NAMES = JSON.parse(readFileSync(join(ROOT, 'src/data/chapters.json'), 'utf8')).map((c) => c.ar);
const arDigits = (n) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]);

/**
 * al-Tibyan marks ayah numbers in brackets. A number from the current ayah on starts the
 * next headword the meaning runs on into: «… اليهود. والضَّالِّينَ [7]: النصارى …»; split
 * there, the headword being the vowelled words before the number. An earlier ayah's number
 * is a reference inside the meaning («ومنه تُراوِدُ فَتاها عَنْ نَفْسِهِ [30]: أي عبدها»):
 * it stays, written «[يوسف: ٣٠]», and so does the entry's own headword quoted again.
 */
function splitNumbered(e) {
  const out = [];
  let cur = e;
  let text = '';
  let last = 0;
  for (const m of e.meaning.matchAll(/\s*\[(\d+)\]\s*(:?)\s*/g)) {
    text += e.meaning.slice(last, m.index);
    last = m.index + m[0].length;
    const n = Number(m[1]);
    if (n < cur.ayah) {
      text += ` [${SURAH_NAMES[e.surah - 1]}: ${arDigits(n)}]${m[2]} `;
      continue;
    }
    const toks = text.trim().split(/\s+/);
    let h = toks.length;
    while (h > 0 && toks.length - h < 6 && VOWELLED.test(toks[h - 1])) h--;
    // The entry's own headword quoted again inside its meaning: not a new entry.
    if (n === cur.ayah && light(toks.slice(h).join('')) === light(cur.text)) {
      text += ': ';
      continue;
    }
    out.push({ ...cur, meaning: toks.slice(0, h).join(' ') });
    cur = { ...e, ayah: n, text: toks.slice(h).join(' ') };
    text = '';
  }
  out.push({ ...cur, meaning: text + e.meaning.slice(last) });
  return out;
}

/** al-Tibyan: { surah, ayah, words: [{ text, meaning }] } per ayah. */
function tibyan(meanings) {
  const out = [];
  for (const a of meanings.data) {
    for (const b of a.meanings) {
      if (b.book_info.id !== TIBYAN) continue;
      for (const w of b.words) {
        for (const e of splitNumbered({ surah: a.surah, ayah: a.ayah, text: w.text, meaning: w.meaning })) {
          out.push({ ...e, meaning: tidy(e.meaning) });
        }
      }
    }
  }
  return out;
}

/** The words that bring in an example quotation at the end of a meaning. */
const EXAMPLE = /(?:^|\s)(?:(?:و?منه|و?قوله(?:\s+تعالى|\s+عز وجل)?|نحو|مثل)\s*|(?:كقوله|كما قال)(?:\s+تعالى|\s+عز وجل)?\s*:?\s*)$/;

/** A quoted headword ﴿…﴾ (with the reference when it quotes another ayah), or «(word):». */
const HEAD = /<span class="book-ayah[^"]*">﴿([^﴾]*)﴾<\/span>(\s*<span class="surah-ref">([^<]*)<\/span>)?|\(([^()<>]{1,30})\)(?=\s*:)/g;

/** «وقوله:» left at the end of a meaning when the quotation after it is the next headword. */
const LEAD_IN = /\s*و?قوله(?:\s+تعالى)?\s*:\s*$/;

/**
 * Nuzhat al-Qulub: HTML passages, «﴿words﴾: meaning» or «(word): meaning». A passage may
 * explain words of several ayat, and the dump then gives each of those ayat the whole
 * passage: it is read once, over its run of ayat, and each headword goes to the ayah it
 * is in (the book follows the mushaf order, so the search goes on from the last one).
 * A quotation followed by its reference (another ayah) stays inside the meaning.
 */
function nuzha(book, texts) {
  const runs = [];
  const open = new Map(); // surah|passage → its run, while the next ayah may continue it
  for (const a of book.ayahs) {
    for (const c of a.content) {
      const html = c.text.replace(/<br\s*\/?>/g, ' ').trim();
      const id = `${a.surah}|${html}`;
      const run = open.get(id);
      if (run && run.ayat[run.ayat.length - 1] === a.ayah - 1) run.ayat.push(a.ayah);
      else if (!run || run.ayat[run.ayat.length - 1] !== a.ayah) {
        const r = { surah: a.surah, ayat: [a.ayah], html };
        runs.push(r);
        open.set(id, r);
      }
    }
  }

  const out = [];
  for (const { surah, ayat, html } of runs) {
    const wss = ayat.map((n) => words(texts[surah][n - 1]));
    /** The first ayah of the run, from the `from`th, that has the phrase; -1 if none. */
    const where = (phrase, from) => {
      for (let i = from; i < ayat.length; i++) if (locate(wss[i], phrase)) return i;
      return -1;
    };
    /** Any ayah of the surah that has the phrase (a passage now and then goes back to an earlier one), or 0. */
    const elsewhere = (phrase) => {
      for (let n = 1; n <= texts[surah].length; n++) if (locate(words(texts[surah][n - 1]), phrase)) return n;
      return 0;
    };
    /**
     * A head in parentheses names words of the ayah, but may run on into the next ayah
     * («(الخنس الجواري الكنس)») or name them in another order («(عسعس الليل)»): then
     * its first words that are in an ayah.
     */
    const parenHead = (phrase, from) => {
      const ws = phrase.trim().split(/\s+/);
      for (let n = ws.length; n > 0; n--) {
        const head = ws.slice(0, n).join(' ');
        const i = where(head, from);
        if (i >= 0) return { i, head };
      }
      return null;
    };
    const pieces = []; // [{ head, body, i, ayah }]
    let cur = null;
    const push = (t) => {
      if (cur) cur.body += t;
    };
    const start = (head, i, ayah = ayat[i]) => {
      if (cur) cur.body = cur.body.replace(LEAD_IN, '');
      pieces.push((cur = { head, body: '', i, ayah }));
    };
    // A paren head at the very start: "(بوار): أي هلاك."
    const paren = /^\(([^)]{1,40})\)/.exec(html);
    let pos = 0;
    if (paren) {
      const h = parenHead(paren[1], 0);
      start(h ? h.head : paren[1], h ? h.i : 0);
      pos = paren[0].length;
    }
    HEAD.lastIndex = pos;
    for (let m = HEAD.exec(html); m; m = HEAD.exec(html)) {
      push(html.slice(pos, m.index));
      pos = m.index + m[0].length;
      const from = cur ? cur.i : 0;
      if (m[4] !== undefined) {
        const h = parenHead(m[4], from);
        if (h) start(h.head, h.i);
        else push(m[0]);
        continue;
      }
      const quote = m[1].trim();
      // «ومنه ﴿…﴾», «كقوله ﴿…﴾»: an example inside the meaning, not the next headword.
      const example = cur && (EXAMPLE.test(cur.body) || light(quote) === light(cur.head));
      const i = m[2] || example ? -1 : where(quote, from);
      const other = m[2] || example || i >= 0 ? 0 : elsewhere(quote);
      if (i >= 0) start(quote, i);
      else if (other) start(quote, from, other);
      else push(`﴿${quote}﴾${m[3] ? ` ${m[3]}` : ''}`);
    }
    push(html.slice(pos));
    for (const p of pieces) out.push({ surah, ayah: p.ayah, text: p.head, meaning: tidy(p.body) });
  }
  return out;
}

/** Ibn Qutayba's names of the surahs that differ from ours (src/data/chapters.json). */
const QUTAYBA_SURAHS = { الحمد: 1, 'بني إسرائيل': 17, المؤمن: 40, الدهر: 76, الانشراح: 94, اللهب: 111 };

/** A paragraph that opens with a quotation: «{…}», «و (…)», «وقوله: {…}», «ثم قال: {…}», «[قوله: {…}». */
const QUOTE_LEAD = /^\[?\s*(?:و\s*)?(?:(?:و?قوله|ثم قال|وقال|قال|وكذلك(?:\s+قوله)?|وكذا)(?:\s+(?:تعالى|عز وجل|جل وعز|سبحانه))?\s*:?\s*)?(?:\{([^{}]+)\}|\(([^()]+)\))\s*/;
/** A second headword inside a paragraph: «… و (الوابل) : أشد المطر». */
const QUOTE_MID = /(?<=^|\s)و\s*(?:\{([^{}]+)\}|\(([^()]+)\))\s*:/g;
/** A meaning that only points to the author's «تأويل مشكل القرآن» or to an earlier place explains nothing here. */
const POINTER = /^(?:وهذا |هذا |وقد |قد )?(?:مفسر|مبين|مبينة|ذكرناه|ذكرته|ذكرتها|بينت معنى هذه الآية)(?:\s+(?:فيما تقدم|في\s.*))?\.?$/;
/**
 * Not a meaning but the quotation run on: «{ورحمة} لكم», «{وهم لا يشعرون} بها», and a
 * particle glossed by one word («{في} خلق {السماوات والأرض}»).
 */
const RUN_ON = /^(?:لكم|لهم|له|لها|به|بها|بهم|عليه|عليها|عليهم|منه|منها|فيه|فيها)\.?$/;

/**
 * The edition's square brackets mark words its editor added; a few lost their partner in
 * the digital text («{فليملل وليه بالعدل} أي] : ولي الحق»): those are dropped.
 */
function unbracket(s) {
  const drop = new Set();
  const open = [];
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '[') open.push(i);
    else if (s[i] === ']') {
      if (open.length) open.pop();
      else drop.add(i);
    }
  }
  for (const i of open) drop.add(i);
  return s
    .split('')
    .filter((_, i) => !drop.has(i))
    .join('');
}

/** «الصيب» for «كَصَيِّبٖ»: Ibn Qutayba often names a word with the article the ayah has not. */
const noArticle = (h) => h.replace(/^(و?)ال(?=\S{2,})/, '$1');

/** Where `head` is in the given ayat of the surah, as or without the article: { ayah, at } or null. */
function qutaybaFind(texts, surah, ayat, head) {
  for (const h of new Set([head, noArticle(head)])) {
    for (const a of ayat) {
      const v = texts[surah][a - 1];
      const at = v ? locate(words(v), h) : null;
      if (at) return { ayah: a, at };
    }
  }
  return null;
}

/**
 * The ayah and words a headword quotes. The book heads its entries with ayah numbers; a
 * few are one to three off ours (or a group's paragraphs run on into the next ayat), so
 * a quotation in braces, the edition's mark of the Quran's words, is looked for in the
 * nearest ayat too, and so is a quotation of several words in parentheses. A single word
 * in parentheses may be the author's own («(أحدهما)»), so it must be in the numbered ayat
 * themselves. A quotation over several ayat («فجعلناهن أبكارا * عربا أترابا») explains
 * its last words.
 */
function qutaybaPlace(texts, surah, ayat, head, braced) {
  const h = head
    .split('*')
    .pop()
    .replace(/\[[^\]]*\]/g, ' ')
    .trim();
  if (!h) return null;
  const here = qutaybaFind(texts, surah, ayat, h);
  if (here || !(braced || /\s/.test(h))) return here;
  const lo = Math.min(...ayat);
  const hi = Math.max(...ayat);
  for (let d = 1; d <= 3; d++) {
    const near = qutaybaFind(texts, surah, [hi + d, lo - d].filter((a) => a >= 1 && a <= texts[surah].length), h);
    if (near) return { ...near, near: true };
  }
  return null;
}

/**
 * Ibn Qutayba, «تفسير غريب القرآن», OpenITI mARkdown: «### | سورة البقرة» and «### | 7- »
 * (or «17-18- ») head each surah and ayah; «# » starts a paragraph and «~~» runs one on;
 * «PageV01P038» and «ms014» mark pages. A paragraph may begin with its own ayah numbers
 * («# 6 و7- {ذو مرة}»; a refrain with all its places: «# 16، 18، 21، 30- {فكيف كان عذابي
 * ونذر}»). The quoted words are in braces (the Quran's words) or parentheses, followed by
 * the meaning; a paragraph with no quotation of its ayah (more on the word, a verse of
 * poetry, another ayah quoted) runs on the meaning before it. The author's introduction
 * and his chapters on the Names and on words that recur come before the surahs and are
 * left out, as is the closing narration after the last surah.
 */
function qutayba(raw, texts) {
  const lines = raw.split(/\r?\n/);
  const start = lines.findIndex((l) => /^### \| سورة الحمد/.test(l));
  check(start > 0, 'Ibn Qutayba: no «سورة الحمد»');
  const blocks = []; // { surah, ayat, all, paras }
  let surah = 0;
  let block = null;
  for (const line of lines.slice(start)) {
    // Page marks, and the footnote numbers (the edition's footnotes are not in the text).
    const l = line.replace(/PageV\d+P\d+|\bms\d+\b|\(\s*\d+\s*\)/g, ' ').trimEnd();
    let m;
    if ((m = /^### \| سورة (.+)$/.exec(l))) {
      const name = m[1].trim();
      const s = QUTAYBA_SURAHS[name] ?? SURAH_NAMES.findIndex((n, i) => i >= surah && light(n) === light(name)) + 1;
      check(s > surah, `Ibn Qutayba: surah «${name}» after ${surah}`);
      surah = s;
      block = null;
    } else if ((m = /^### \| ([0-9][0-9\s-]*)$/.exec(l))) {
      const ns = m[1].split('-').map(Number).filter(Boolean);
      const ayat = [];
      for (let a = Math.min(...ns); a <= Math.max(...ns); a++) ayat.push(a);
      blocks.push((block = { surah, ayat, all: false, paras: [] }));
    } else if (/^###/.test(l)) block = null;
    else if (!block) continue;
    else if (surah === 114 && /^# (?:\(قال أبو محمد\)|والحمد لله وحده)/.test(l)) break;
    else if ((m = /^# (\d+(?:\s*[و،]\s*\d+)*)\s*-?\s*(?=[{(])/.exec(l))) {
      blocks.push((block = { surah, ayat: m[1].split(/\s*[و،]\s*/).map(Number), all: true, paras: [l.slice(m[0].length)] }));
    } else if (l.startsWith('# ') || (l.startsWith('~~') && !block.paras.length)) block.paras.push(l.slice(2));
    else if (l.startsWith('~~')) block.paras[block.paras.length - 1] += ` ${l.slice(2)}`;
  }
  check(surah === 114, 'Ibn Qutayba: the surahs did not all come');

  const out = [];
  const stats = { quoted: 0, placed: 0, near: 0 };
  for (const b of blocks) {
    let cur = null;
    for (const p of b.paras) {
      const m = QUOTE_LEAD.exec(p);
      const head = m && (m[1] ?? m[2]).trim();
      // A refrain the paragraph numbers with all its ayat goes on each of them that has it.
      const places = !m
        ? []
        : b.all && b.ayat.length > 1
          ? b.ayat.map((a) => qutaybaPlace(texts, b.surah, [a], head, false)).filter(Boolean)
          : [qutaybaPlace(texts, b.surah, b.ayat, head, m[1] !== undefined)].filter(Boolean);
      if (m && m[1] !== undefined) stats.quoted++;
      if (places.length) {
        if (m[1] !== undefined) stats.placed++;
        if (places[0].near) stats.near++;
        // «[{فما وهنوا} أي ضعفوا]»: the editor's brackets stay round what is left of them.
        const body = p.slice(m[0].length);
        out.push((cur = { surah: b.surah, places, text: head, body: m[0].startsWith('[') ? `[${body.replace(/^[\s؛:،]+/, '')}` : body }));
      } else if (cur) cur.body += ` ${p}`;
    }
  }

  // Split «… و (الوابل) : أشد المطر» off as its own entry when the word is in the ayah.
  const entries = [];
  for (const e of out) {
    let from = 0;
    let cur = e;
    for (const m of e.body.matchAll(QUOTE_MID)) {
      const head = (m[1] ?? m[2]).trim();
      if (e.places.length > 1 || light(head) === light(cur.text)) continue;
      const at = qutaybaFind(texts, e.surah, [e.places[0].ayah], head);
      if (!at) continue;
      entries.push({ ...cur, body: e.body.slice(from, m.index) });
      cur = { surah: e.surah, places: [at], text: head };
      from = m.index + m[0].length;
    }
    entries.push({ ...cur, body: e.body.slice(from) });
  }

  const result = [];
  for (const e of entries) {
    const meaning = unbracket(
      e.body
        .replace(/\{([^{}]*)\}/g, (_, q) => `﴿${q.replace(/\s+/g, ' ').trim()}﴾`) // the Quran's words, as the other books mark them
        .replace(/\*\s*\*\s*\*/g, ' ') // section marks
        .replace(/;/g, '؛')
        .replace(/,/g, '،') // a few verses are punctuated with Latin marks
        .replace(/^[\s؛!؟]+/, ''), // «{أفعيينا بالخلق الأول} !؟ أي …»: the quotation's own marks
    );
    for (const { ayah, at } of e.places) result.push({ surah: e.surah, ayah, at, text: e.text, meaning });
  }
  return { entries: result, stats };
}

// ---- Build ----------------------------------------------------------------------

const texts = {};
for (let s = 1; s <= 114; s++) texts[s] = JSON.parse(readFileSync(join(ROOT, `public/data/quran/text/${s}.json`), 'utf8')).v;

// ---- The page's words ------------------------------------------------------------

/** Words of each ayah on the mushaf page (public/data/mushaf), ayah-number signs left out. */
const pageWords = {};
for (let p = 1; p <= 604; p++) {
  const pg = JSON.parse(readFileSync(join(ROOT, `public/data/mushaf/${p}.json`), 'utf8'));
  for (const l of pg.l) if (l.t === 'a') for (const [, vi, end] of l.w) if (!end) pageWords[pg.k[vi]] = (pageWords[pg.k[vi]] ?? 0) + 1;
}

/** For an ayah whose words the page splits otherwise: the text words [from, to] under each page word. */
async function alignAyah(key) {
  const res = await fetch(`https://api.quran.com/api/v4/verses/by_key/${key}?words=true&word_fields=text_qpc_hafs`);
  check(res.ok, `${key}: HTTP ${res.status}`);
  const page = (await res.json()).verse.words.filter((w) => w.char_type_name === 'word').map((w) => w.text_qpc_hafs.replace(/\s+/g, ''));
  const [s, a] = key.split(':').map(Number);
  const text = words(texts[s][a - 1]);
  check(page.length === pageWords[key], `${key}: ${page.length} words from the API, ${pageWords[key]} on the page`);
  check(page.join('') === text.join(''), `${key}: the page's words do not spell the text's`);
  const ends = (ws) => {
    let n = 0;
    return ws.map((w) => (n += w.length));
  };
  const pe = ends(page);
  const te = ends(text);
  return pe.map((end, i) => [te.findIndex((e) => e > (i ? pe[i - 1] : 0)), te.findIndex((e) => e >= end)]);
}

const align = {};
for (let s = 1; s <= 114; s++) {
  for (let a = 1; a <= texts[s].length; a++) {
    const key = `${s}:${a}`;
    if (words(texts[s][a - 1]).length !== pageWords[key]) align[key] = await alignAyah(key);
  }
}
console.log(`ayat split otherwise on the page: ${Object.keys(align).join(' ')}`);

const meanings = await dump('meanings.json.gz');
const nuzhaBook = await dump(`tafsir-book-${NUZHA}.json.gz`);
const version = meanings.license.version;
const nuzhaVersion = nuzhaBook.license.version;

const qutaybaRes = await fetch(QUTAYBA_RAW);
check(qutaybaRes.ok, `Ibn Qutayba: HTTP ${qutaybaRes.status}`);
let qutaybaText = await qutaybaRes.text();
for (const [from, to, why] of QUTAYBA_FIXES) {
  check(qutaybaText.split(from).length === 2, `Ibn Qutayba: «${from}» is not in the text once (${why})`);
  qutaybaText = qutaybaText.replace(from, to);
}

const per = Array.from({ length: 115 }, () => []);
const stats = { tibyan: [0, 0], nuzha: [0, 0, 0], qutayba: [0, 0, 0] };
/** One meaning per book and word: a second one for the same words joins the first. */
const add = (s, e) => {
  const same = per[s].find((x) => x[0] === e[0] && x[1] === e[1] && x[2] === e[2] && x[3] === e[3]);
  if (!same) per[s].push(e);
  else if (!same[4].includes(e[4])) same[4] = `${same[4]} ${e[4]}`;
};

for (const e of tibyan(meanings)) {
  stats.tibyan[0]++;
  const verse = texts[e.surah][e.ayah - 1];
  const at = e.meaning && verse ? locate(words(verse), e.text) : null;
  if (!at) continue;
  stats.tibyan[1]++;
  add(e.surah, [e.ayah, at[0], at[1], 0, dropXref(e.meaning)]);
}

for (const e of nuzha(nuzhaBook, texts)) {
  stats.nuzha[0]++;
  // Cross-references («انظر ٩٨ من التوبة») explain nothing here.
  if (!e.meaning || /^انظر(\s|$)/.test(e.meaning)) continue;
  const at = locate(words(texts[e.surah][e.ayah - 1]), e.text);
  if (!at) continue;
  stats.nuzha[1]++;
  const covered = per[e.surah].some(([a, f, t, b]) => b === 0 && a === e.ayah && f <= at[1] && at[0] <= t);
  if (covered) continue;
  stats.nuzha[2]++;
  add(e.surah, [e.ayah, at[0], at[1], 1, dropXref(e.meaning)]);
}

const q = qutayba(qutaybaText, texts);
for (const e of q.entries) {
  stats.qutayba[0]++;
  const meaning = dropXref(e.meaning);
  const particle = skeleton(e.text).length < 2 && !/\s/.test(meaning);
  if (!meaning || POINTER.test(meaning) || RUN_ON.test(meaning) || particle) continue;
  stats.qutayba[1]++;
  const covered = per[e.surah].some(([a, f, t, b]) => b < 2 && a === e.ayah && f <= e.at[1] && e.at[0] <= t);
  if (covered) continue;
  stats.qutayba[2]++;
  add(e.surah, [e.ayah, e.at[0], e.at[1], 2, meaning]);
}

console.log(`التبيان: ${stats.tibyan[1]} of ${stats.tibyan[0]} placed`);
console.log(`نزهة القلوب: ${stats.nuzha[1]} of ${stats.nuzha[0]} placed, ${stats.nuzha[2]} on words al-Tibyan leaves out`);
console.log(
  `تفسير غريب القرآن: ${q.stats.placed} of ${q.stats.quoted} quotations in braces placed (${q.stats.near} in an ayah next to the numbered one); ` +
    `${stats.qutayba[1]} entries with a meaning, ${stats.qutayba[2]} on words the other books leave out`,
);
check(stats.tibyan[1] / stats.tibyan[0] > 0.95, 'al-Tibyan: fewer than 95% of entries placed');
check(stats.nuzha[1] / stats.nuzha[0] > 0.85, 'Nuzhat al-Qulub: fewer than 85% of entries placed');
check(q.stats.placed / q.stats.quoted > 0.95, 'Ibn Qutayba: fewer than 95% of quotations placed');

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
const n = [];
const search = [];
let ayat = 0;
for (let s = 1; s <= 114; s++) {
  const list = per[s].sort((x, y) => x[0] - y[0] || x[1] - y[1] || x[3] - y[3]);
  for (const [a, f, t] of list) check(f <= t && t < words(texts[s][a - 1]).length, `${s}:${a} word range`);
  ayat += new Set(list.map((e) => e[0])).size;
  n.push(list.length);
  writeFileSync(join(OUT, `${s}.json`), JSON.stringify(list));
  for (const [a, f, t, b, m] of list) search.push([s, a, words(texts[s][a - 1]).slice(f, t + 1).join(' '), b, m]);
}
writeFileSync(
  join(OUT, 'index.json'),
  JSON.stringify({
    source: 'الموسوعة القرآنية quranpedia.net',
    url: 'https://quranpedia.net',
    version: { meanings: version, nuzha: nuzhaVersion },
    books: [
      { name: 'التبيان في تفسير غريب القرآن', author: 'ابن الهائم', died: 815 },
      { name: 'نزهة القلوب', author: 'أبو بكر السجستاني', died: 330 },
      {
        name: 'تفسير غريب القرآن',
        author: 'ابن قتيبة',
        died: 276,
        editor: 'أحمد صقر',
        source: 'OpenITI',
        url: QUTAYBA_PAGE,
        license: 'CC BY-NC-SA 4.0',
      },
    ],
    n,
    align,
  }),
);
writeFileSync(join(OUT, 'search.json'), JSON.stringify(search));
console.log(
  `✓ ${n.reduce((x, y) => x + y, 0)} meanings on ${ayat} ayat (Quranpedia ${version} / ${nuzhaVersion}, OpenITI ${QUTAYBA.commit.slice(0, 7)})`,
);
