#!/usr/bin/env node
/**
 * Builds public/data/sahaba/ — «سير الصحابة»: the Companions' part of «صفة الصفوة» by
 * Ibn al-Jawzī (d. 597 AH), from the OpenITI corpus, edited by محمود فاخوري and محمد
 * رواس قلعه جي (دار المعرفة، بيروت، الطبعة الثانية 1399هـ/1979م).
 *
 * Why this book: Ibn al-Jawzī wrote it as a selection of Abū Nuʿaym's «حلية الأولياء»
 * for readers, without its long chains: a report starts «عن فلان قال» and tells the
 * event. The Companions' part has 156 entries (the ten, five classes of men, then the
 * women), 150 of them named. «سير أعلام النبلاء», «الاستيعاب», «أسد الغابة» and
 * «الإصابة» were compared: they keep full chains and scholars' discussion of them.
 * Of the three OpenITI copies of «صفة الصفوة», JK000067 is used: Shamela0012031 (دار
 * الحديث edition) has many typing slips («الخجاب», «بنعوف», «فؤلاء») and ShamAY0033757
 * misses whole pages. JK000067 has almost no punctuation; none is added.
 *
 * Output: index.json (credit, the classes and their entries), <n>.json per entry (n is
 * the entry's number in the book: { n, name, h, b: [block…] }, a block being a
 * paragraph string, { h } for the book's own sub-heading, or { v: [[first, second]…] }
 * for lines of poetry) and search.json ([n, [block index, plain text]…] per entry).
 *
 *   node scripts/build-sahaba.mjs                  (downloads the pinned file)
 *   node scripts/build-sahaba.mjs --file <path>    (reads a local copy)
 *   … --check                                      (lists every quotation of the Quran
 *                                                   that is not the mushaf word for word)
 *
 * Licence: OpenITI, CC BY-NC-SA 4.0. The credit is shown in the section and in Settings.
 *
 * The words are the file's. What changes:
 *   - OpenITI markup goes: `# |` headings, `#` paragraphs, `~~` continuations, `%` between
 *     the halves of a line of poetry, `PageV..P..` and `ms..` markers.
 *   - An entry's name is the book's heading line. `name` is a short label for lists.
 *   - The headings of the classes («فمن الطبقة الأولى» and the line under it) become the
 *     list's sections, and two sentences of the author that close a part («وإذ قد انتهينا
 *     ذكر العشرة…», «هذا آخر المختار ذكرهم…») are left out: they are not about one person.
 *   - Slips of the digitisation are fixed where the right reading is certain (FIXES, GLUED
 *     and WASL below, each counted; --check prints them).
 *   - The Quran: the file marks some quotations (@QB@…@QE@) and not others. Every run of
 *     words that is the mushaf's text, word for word, is looked up (public/data/quran/
 *     search.json, with the spelling rules of build-seerah.mjs) and written as in the
 *     seerah: ﴿the mushaf's words with ۝N﴾⟦surah:from-to⟧. An unmarked run counts as a
 *     quotation when it is long (MIN_WORDS) or follows words that introduce one
 *     («قال الله تعالى», «فنزلت», «فقرأ» …). A marked quotation that is not the mushaf's
 *     text keeps the author's words between ﴿﴾, without a place; --check lists them.
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { skeleton, skeletonOf } from './build-seerah.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public', 'data', 'sahaba');

/** Pinned to the commit that was reviewed (master on 2026-12-14). */
const COMMIT = 'b9d1ba7f5ebe8250b4a3df6f4e54d51eb2806b1f';
const SOURCE = `https://raw.githubusercontent.com/OpenITI/0600AH/${COMMIT}/data/0597IbnJawzi/0597IbnJawzi.SifatSafwa/0597IbnJawzi.SifatSafwa.JK000067-ara2`;
const LICENSE = { license: 'CC BY-NC-SA 4.0', licenseUrl: 'https://creativecommons.org/licenses/by-nc-sa/4.0/deed.ar', text: 'OpenITI' };

function check(cond, msg) {
  if (!cond) {
    console.error(`✗ ${msg}`);
    process.exit(1);
  }
}

// ---- The entries ---------------------------------------------------------------------

/** A short name for each entry, by its number in the book (the heading has the full one). */
export const NAMES = {
  2: 'أبو بكر الصديق',
  3: 'عمر بن الخطاب',
  4: 'عثمان بن عفان',
  5: 'علي بن أبي طالب',
  6: 'طلحة بن عبيد الله',
  7: 'الزبير بن العوام',
  8: 'عبد الرحمن بن عوف',
  9: 'سعد بن أبي وقاص',
  10: 'سعيد بن زيد',
  11: 'أبو عبيدة بن الجراح',
  12: 'حمزة بن عبد المطلب',
  13: 'زيد بن حارثة',
  14: 'سالم مولى أبي حذيفة',
  15: 'عبد الله بن جحش',
  16: 'عتبة بن غزوان',
  17: 'مصعب بن عمير',
  18: 'عمير بن أبي وقاص',
  19: 'عبد الله بن مسعود',
  20: 'المقداد بن عمرو',
  21: 'خباب بن الأرت',
  22: 'صهيب بن سنان',
  23: 'عامر بن فهيرة',
  24: 'بلال بن رباح',
  25: 'أبو سلمة بن عبد الأسد',
  26: 'الأرقم بن أبي الأرقم',
  27: 'عمار بن ياسر',
  28: 'زيد بن الخطاب',
  29: 'عامر بن ربيعة',
  30: 'عثمان بن مظعون',
  31: 'عبد الله بن سهيل بن عمرو',
  32: 'سعد بن معاذ',
  33: 'عاصم بن ثابت',
  34: 'أبو الهيثم بن التيهان',
  35: 'قتادة بن النعمان',
  36: 'عبد الله بن طارق',
  37: 'معن بن عدي',
  38: 'أبو عقيل عبد الرحمن بن عبد الله',
  39: 'سعد بن خيثمة',
  40: 'أبو أيوب الأنصاري',
  41: 'حارثة بن النعمان',
  42: 'معاذ بن عفراء',
  43: 'أبي بن كعب',
  44: 'أبو طلحة زيد بن سهل',
  45: 'سعد بن الربيع',
  46: 'عبد الله بن رواحة',
  47: 'أبو دجانة سماك بن خرشة',
  48: 'عبد الله بن عمرو بن حرام',
  49: 'عمير بن الحمام',
  50: 'قطبة بن عامر',
  51: 'معاذ بن جبل',
  52: 'أسيد بن حضير',
  53: 'سعد بن عبادة',
  54: 'البراء بن معرور',
  55: 'العباس بن عبد المطلب',
  56: 'جعفر بن أبي طالب',
  57: 'أبو سفيان بن الحارث',
  58: 'أسامة بن زيد',
  59: 'سلمان الفارسي',
  60: 'أبو موسى الأشعري',
  61: 'ياسر بن عامر',
  62: 'عبد الله بن عمر',
  63: 'عمرو بن أم مكتوم',
  64: 'أبو ذر جندب بن جنادة',
  65: 'الطفيل بن عمرو الدوسي',
  66: 'ضماد الأزدي',
  67: 'أبو رهم كلثوم بن الحصين',
  68: 'وهب بن قابوس المزني',
  69: 'حنظلة بن أبي عامر',
  70: 'حذيفة بن اليمان',
  71: 'أبو الدحداح',
  72: 'خبيب بن عدي',
  73: 'أنس بن النضر',
  74: 'البراء بن مالك',
  75: 'ثابت بن قيس بن شماس',
  76: 'أبو الدرداء',
  77: 'عمرو بن الجموح',
  78: 'أبو قتادة الحارث بن ربعي',
  79: 'جابر بن عبد الله',
  80: 'زيد بن الدثنة',
  81: 'خالد بن الوليد',
  82: 'عبد الله بن عمرو بن العاص',
  83: 'سعيد بن عامر بن حذيم',
  84: 'أبو جندل بن سهيل',
  85: 'عياض بن غنم',
  86: 'ثوبان مولى رسول الله ﷺ',
  87: 'سفينة مولى رسول الله ﷺ',
  88: 'الحكم بن عمرو',
  89: 'جندع بن ضمرة',
  90: 'واثلة بن الأسقع',
  91: 'معاوية بن معاوية الليثي',
  92: 'ذو البجادين',
  93: 'عبد الله بن مغفل',
  94: 'عمران بن حصين',
  95: 'سلمة بن الأكوع',
  96: 'ربيعة بن كعب الأسلمي',
  97: 'أبو هريرة',
  98: 'العلاء بن الحضرمي',
  99: 'عمير بن سعد',
  100: 'خزيمة بن ثابت',
  101: 'زيد بن ثابت',
  102: 'أبو جهم عبد الله بن الحارث',
  103: 'شداد بن أوس',
  104: 'أنس بن مالك',
  105: 'أبو سعيد الخدري',
  106: 'قيس بن سعد بن عبادة',
  107: 'عبد الله بن سلام',
  108: 'جليبيب',
  109: 'حكيم بن حزام',
  110: 'شيبة بن عثمان',
  111: 'عكرمة بن أبي جهل',
  112: 'سهيل بن عمرو',
  113: 'أبو أمامة الباهلي',
  114: 'لبيد بن ربيعة',
  115: 'تميم الداري',
  116: 'جرير بن عبد الله',
  117: 'حممة',
  118: 'حدير',
  119: 'عبد الله بن عباس',
  120: 'الحسن بن علي',
  121: 'الحسين بن علي',
  122: 'عبد الله بن الزبير',
  123: 'المسور بن مخرمة',
  124: 'رجل من الأنصار',
  125: 'خديجة بنت خويلد',
  126: 'فاطمة بنت رسول الله ﷺ',
  127: 'عائشة بنت أبي بكر',
  128: 'حفصة بنت عمر',
  129: 'أم سلمة',
  130: 'أم حبيبة',
  131: 'زينب بنت جحش',
  132: 'جويرية بنت الحارث',
  133: 'صفية بنت حيي',
  134: 'أم شريك',
  135: 'فاطمة بنت أسد',
  136: 'أم أيمن',
  137: 'أم كلثوم بنت عقبة',
  138: 'الحولاء بنت تويت',
  139: 'أسماء بنت أبي بكر',
  140: 'سمية بنت خباط',
  141: 'فاطمة بنت الخطاب',
  142: 'أم رومان',
  143: 'أم الفضل',
  144: 'أسماء بنت عميس',
  145: 'أم عمارة',
  146: 'أم سليط',
  147: 'أم سليم بنت ملحان',
  148: 'أم حرام بنت ملحان',
  149: 'عفراء بنت عبيد',
  150: 'الربيع بنت معوذ',
  151: 'أم عطية الأنصارية',
  152: 'أم ورقة',
  153: 'امرأة من المهاجرات',
  154: 'امرأة أخرى من المهاجرات',
  155: 'اليمنية',
  156: 'امرأة من الأنصار',
  157: 'أمة لبعض العرب',
};

/** Entries the book leaves unnamed: shown, but not counted as named Companions. */
export const UNNAMED = [124, 153, 154, 155, 156, 157];

/** Headings of entries the file does not number, by how they start. */
const UNNUMBERED = [
  ['أبو بكر الصديق', 2],
  ['أبو حفص عمر بن الخطاب', 3],
  ['أبو عبد الله عثمان بن عفان', 4],
  ['أبو محمد طلحة بن عبيد الله', 6],
  ['أبو عبد الله الزبير بن العوام', 7],
  ['أبو محمد عبد الرحمن بن عوف', 8],
  ['جويرية بنت الحارث', 132],
  ['أم شريك', 134],
];

/**
 * The classes, by the heading that opens each (the first is the heading of the whole
 * part). `t` is the list's label; the note is the book's heading and the line under it.
 */
const GROUPS = [
  { at: 'ذكر المشهورين بالعلم والزهد', t: 'العشرة', from: 2 },
  { at: 'فمن الطبقة الأولى', t: 'الطبقة الأولى', from: 12 },
  { at: 'ومن الطبقة الثانية', t: 'الطبقة الثانية', from: 55 },
  { at: 'ومن الطبقة الثالثة', t: 'الطبقة الثالثة', from: 81 },
  { at: 'ومن الطبقة الرابعة', t: 'الطبقة الرابعة', from: 109 },
  { at: 'ومن الطبقة الخامسة', t: 'الطبقة الخامسة', from: 119 },
  { at: 'ذكر المصطفيات من طبقات الصحابيات', t: 'الصحابيات', from: 125 },
];
const PART_END = 'ذكر المصطفين من التابعين';

/** The author's sentences that close a part, left out (each must be found once). */
const DROP = ['قال الشيخ رحمه الله وإذ قد انتهينا ذكر العشرة', 'هذا آخر المختار ذكرهم من علماء الصحابة'];

// ---- Slips ---------------------------------------------------------------------------

/** [wrong, right, times, why]: certain from the context and the دار الحديث edition. */
export const FIXES = [
  ['اليمامة و 0 البقية', 'اليمامة والبقية', 1, 'a stray «0»; the other edition reads «والبقية»'],
  ['مطيعا لله لاعز وجل', 'مطيعا لله عز وجل', 1, 'a stray «لا»; the other edition reads «لله عز وجل»'],
  ['قال أنشد يالله', 'قال أنشد بالله', 1, '«ي» for «ب»; the same oath reads «أنشد بالله» in the lines around it'],
  ['حليم بن حزام', 'حكيم بن حزام', 1, 'heading: the entry is حكيم بن حزام («أم حكيم بن حزام» in its first line)'],
  ['أبي جهلوأسمه', 'أبي جهل واسمه', 1, 'heading: two words typed together, and a hamza on the wasl alif'],
  ['جابررضي', 'جابر رضي', 1, 'heading: two words typed together'],
  ['ضراررضي', 'ضرار رضي', 1, 'heading: two words typed together'],
  ['منالبيت', 'من البيت', 1, 'two words typed together'],
  ['الذين أساؤؤا', 'الذين أساؤوا', 1, 'a doubled «ؤ» in a quoted verse (النجم 31)'],
  ['إن الذين يكتبون ما أنزلنا', 'إن الذين يكتمون ما أنزلنا', 1, '«ب» for «م» in a quoted verse (البقرة 159); the other edition reads «يكتمون»'],
  // Markup: two lines of poetry on one line of the file; the first ends at «أحسن الرد» (الطويل).
  ['أحسن الرد فعادت كما\n~~كانت', 'أحسن الرد\n# فعادت كما كانت', 1, 'two lines of poetry on one line of the file'],
];

/** Words typed together with «لا», «ما», «يا» or «فلا» before them: a space goes in. */
export const GLUED = {
  لاإله: 'لا إله',
  لايحل: 'لا يحل',
  لايمسك: 'لا يمسك',
  لايسمع: 'لا يسمع',
  لايبغضني: 'لا يبغضني',
  لانكلمه: 'لا نكلمه',
  لانبي: 'لا نبي',
  لاكفن: 'لا كفن',
  لارجعة: 'لا رجعة',
  لاتمتني: 'لا تمتني',
  لاتكسر: 'لا تكسر',
  لاتقم: 'لا تقم',
  لاتقتله: 'لا تقتله',
  لاتفنى: 'لا تفنى',
  لاتغرني: 'لا تغرني',
  لاتعنفيني: 'لا تعنفيني',
  لاتصدقوني: 'لا تصدقوني',
  لاتشرك: 'لا تشرك',
  لاتخرج: 'لا تخرج',
  لاأوثر: 'لا أوثر',
  لاأنزعها: 'لا أنزعها',
  لاأكلم: 'لا أكلم',
  لاأقسم: 'لا أقسم',
  لاأقرأ: 'لا أقرأ',
  لاأفلح: 'لا أفلح',
  لاأعفيك: 'لا أعفيك',
  لاأشفع: 'لا أشفع',
  لاأسمع: 'لا أسمع',
  لاأزكي: 'لا أزكي',
  لاأدري: 'لا أدري',
  لاأجد: 'لا أجد',
  لاأترك: 'لا أترك',
  لاأرض: 'لا أرض',
  لاأقبل: 'لا أقبل',
  لاأؤذن: 'لا أؤذن',
  ولاتقدر: 'ولا تقدر',
  ولاتعملوا: 'ولا تعملوا',
  ولاأكتحل: 'ولا أكتحل',
  ولاأغلقت: 'ولا أغلقت',
  فلايك: 'فلا يك',
  ماعلمت: 'ما علمت',
  ماأدري: 'ما أدري',
  ماأحب: 'ما أحب',
  مانمت: 'ما نمت',
  مانقهت: 'ما نقهت',
  مانزل: 'ما نزل',
  ماكنت: 'ما كنت',
  ماكلمته: 'ما كلمته',
  ماقيل: 'ما قيل',
  ماقالوا: 'ما قالوا',
  ماقال: 'ما قال',
  مافتحت: 'ما فتحت',
  ماعنده: 'ما عنده',
  مارام: 'ما رام',
  ماجشب: 'ما جشب',
  ماتصفون: 'ما تصفون',
  ماتريبون: 'ما تريبون',
  ماانتهى: 'ما انتهى',
  ياعائشة: 'يا عائشة',
  يارسول: 'يا رسول',
  ياأيها: 'يا أيها',
  ياأم: 'يا أم',
  ياأمتاه: 'يا أمتاه',
  ياليتني: 'يا ليتني',
  فياحسن: 'فيا حسن',
  إنهمكانوا: 'إنهم كانوا',
};

/** A hamza written on a wasl alif («إبن» for «ابن»). */
export const WASL = {
  إبن: 'ابن',
  وإبن: 'وابن',
  إبنه: 'ابنه',
  إبنة: 'ابنة',
  إبنها: 'ابنها',
  إبني: 'ابني',
  إبنتك: 'ابنتك',
  لأبنه: 'لابنه',
  لأبنها: 'لابنها',
  أسمه: 'اسمه',
  أسمها: 'اسمها',
  وأسمها: 'واسمها',
  إسم: 'اسم',
  الإثنين: 'الاثنين',
  لإثنى: 'لاثنى',
  الإثني: 'الاثني',
  إثنتين: 'اثنتين',
  الإختلاف: 'الاختلاف',
  إفتح: 'افتح',
  فإعتنقه: 'فاعتنقه',
  إختارني: 'اختارني',
  إلتفت: 'التفت',
  والإعتبار: 'والاعتبار',
  والإستسلام: 'والاستسلام',
  والإستظهار: 'والاستظهار',
  وإجتهاد: 'واجتهاد',
  وإجتهادها: 'واجتهادها',
  إمرأة: 'امرأة',
  إمرأتك: 'امرأتك',
  إختصك: 'اختصك',
  إبتغاؤه: 'ابتغاؤه',
  إستمر: 'استمر',
  بإسترجاعه: 'باسترجاعه',
  إستقر: 'استقر',
  إستطعت: 'استطعت',
  إستولى: 'استولى',
  وإنتاش: 'وانتاش',
  وإدخلي: 'وادخلي',
  فإحتملوا: 'فاحتملوا',
  إرتهن: 'ارتهن',
  الإقتداء: 'الاقتداء',
  إنفرد: 'انفرد',
  إقتصاصا: 'اقتصاصا',
  وإندفر: 'واندفر',
  فإنظر: 'فانظر',
};

/** Applies the slips' fixes to the raw part; returns the counts for the report. */
function fixSlips(text, log) {
  for (const [wrong, right, times, why] of FIXES) {
    const n = text.split(wrong).length - 1;
    check(n === times, `fix «${wrong}»: found ${n} times, expected ${times}`);
    text = text.replaceAll(wrong, right);
    log.push(`${wrong} → ${right} (${n}): ${why}`);
  }
  const counts = new Map();
  text = text.replace(/[ء-ي]+/g, (w) => {
    const to = GLUED[w] ?? WASL[w];
    if (!to) return w;
    counts.set(w, (counts.get(w) ?? 0) + 1);
    return to;
  });
  for (const w of [...Object.keys(GLUED), ...Object.keys(WASL)]) check(counts.has(w), `slip «${w}» not found`);
  log.push(`words typed together, split: ${Object.keys(GLUED).length} words, ${[...counts].filter(([w]) => GLUED[w]).reduce((s, [, n]) => s + n, 0)} places`);
  log.push(`hamza on a wasl alif: ${Object.keys(WASL).length} words, ${[...counts].filter(([w]) => WASL[w]).reduce((s, [, n]) => s + n, 0)} places`);
  return text;
}

// ---- The Quran -----------------------------------------------------------------------

const AYAT = JSON.parse(readFileSync(join(ROOT, 'public/data/quran/search.json'), 'utf8'));
/** The mushaf word by word: [skeleton, text, surah, ayah]. A pause mark stays with the word before it. */
const WORDS = [];
for (const [s, a, text] of AYAT) {
  for (const tok of text.split(/\s+/)) {
    const sk = skeleton(tok);
    const prev = WORDS[WORDS.length - 1];
    if (!sk) {
      if (prev && prev[2] === s && prev[3] === a) prev[1] += ` ${tok}`;
      continue;
    }
    WORDS.push([sk, tok, s, a]);
  }
}
/** Where each three words in a row start in the mushaf. */
const TRI = new Map();
for (let p = 0; p + 2 < WORDS.length; p++) {
  const key = `${WORDS[p][0]} ${WORDS[p + 1][0]} ${WORDS[p + 2][0]}`;
  const list = TRI.get(key);
  if (list) list.push(p);
  else TRI.set(key, [p]);
}
/** The mushaf's skeletons run together, for a marked quotation split into words otherwise («ما لهذا» = «مَالِ هَٰذَا»). */
let QURAN = '';
const WORD_AT = new Map();
const WORD_END = new Map();
WORDS.forEach((w, i) => {
  WORD_AT.set(QURAN.length, i);
  QURAN += w[0];
  WORD_END.set(QURAN.length, i);
});

/** The word's letters: alif and hamza seats kept, so «قال» is not «قُلْ» and «ستجداني» not «سَتَجِدُنِي». */
const MARKS = /[\u0610-\u061A\u064B-\u065F\u06D6-\u06ED\u0640]/g;
const letters = (w, dagger) =>
  w
    .replace(/\u0670/g, dagger)
    .replace(MARKS, '')
    .replace(/[\u0623\u0625\u0622\u0671]/g, '\u0627')
    .replace(/\u0649/g, '\u064A')
    .replace(/\u0629/g, '\u0647')
    .replace(/\u0624/g, '\u0648')
    .replace(/\u0626/g, '\u064A')
    .replace(/[^\u0621-\u064A]|\u0621/g, '');
/** The author's word is the mushaf's, letter for letter (the dagger alif read either way). */
export const sameWord = (author, mushaf) => {
  const a = letters(author, '');
  return a === letters(mushaf, '') || a === letters(mushaf, '\u0627');
};

/**
 * Words an unmarked run may not end on unless the ayah ends there: «يا نار كوني بردا
 * وسلاما على عمار» is the Prophet's ﷺ own sentence, not the verse.
 */
const PARTICLES = new Set(
  ['على', 'في', 'من', 'إلى', 'عن', 'ما', 'لا', 'أن', 'و', 'ثم', 'الذي', 'التي', 'الذين', 'أو', 'قد', 'لم', 'لن', 'هو', 'هي', 'يا', 'إذا', 'لو'].map((w) => letters(w, '')),
);

/** An unmarked run this long is a quotation wherever it stands … */
const MIN_WORDS = 6;
/** … and this long when it starts where an ayah starts. */
const MIN_FROM_START = 5;
/** Shorter runs count only after words that introduce a verse, and from this length. */
const MIN_INTRODUCED = 3;
const INTRO =
  /(?:^|\s)(?:تعالى|وتعالى|قوله|وقوله|فأنزل الله|وأنزل الله|أنزل الله|فأنزل|فنزلت|ونزلت|نزلت|فنزل|فقرأ|وقرأ|قرأ|يقرأ|فتلا|وتلا|تلا|يتلو|الآية|سورة|قال الله|يقول الله|قال ربكم|كتاب الله|كتابه|حتى بلغ|فكتب|اكتب|قراءة)(?: [\u0621-\u064A]+){0,2}$/;
/** Runs that are said, not quoted (the basmala, «إنا لله وإنا إليه راجعون» …), unless introduced. */
const SAYINGS = ['بسم الله الرحمن الرحيم', 'إنا لله وإنا إليه راجعون', 'الحمد لله رب العالمين', 'حسبنا الله ونعم الوكيل'].map((s) =>
  s.split(' ').map(skeleton).join(' '),
);

/** Of several places, the one nearest the last verse in the same surah, else the first in the mushaf. */
const distance = (p, near) => (near && WORDS[p][2] === near[0] ? Math.abs(WORDS[p][3] - near[1]) : 10_000 + p);

/**
 * The longest run of the mushaf starting at token i: { p, len } or null. With `loose`
 * (a marked quotation) the first word may lack the verse's opening «و»/«ف» or have one
 * it does not, as authors quote.
 */
function longestAt(sks, i, near, loose) {
  if (i + 2 >= sks.length) return null;
  const firsts = loose ? [sks[i], `و${sks[i]}`, `ف${sks[i]}`, sks[i].replace(/^[وف]/, '')] : [sks[i]];
  const tail = `${sks[i + 1]} ${sks[i + 2]}`;
  let best = null;
  for (const first of new Set(firsts)) {
    for (const p of TRI.get(`${first} ${tail}`) ?? []) {
      let len = 3;
      while (i + len < sks.length && p + len < WORDS.length && WORDS[p + len][2] === WORDS[p][2] && sks[i + len] === WORDS[p + len][0]) len++;
      if (WORDS[p + len - 1][2] !== WORDS[p][2]) continue;
      const d = distance(p, near);
      if (!best || len > best.len || (len === best.len && d < best.d)) best = { p, len, d };
    }
  }
  return best;
}

/** Where a piece of a marked quotation is, by its skeleton run together: [first, last] word or null. */
function findPiece(text, near) {
  const sk = skeletonOf(text);
  if (sk.length < 3) return null;
  const bare = /^[\u0648\u0641]/.test(sk) ? sk.slice(1) : sk;
  for (const v of new Set([sk, `\u0648${bare}`, `\u0641${bare}`, bare])) {
    let best = null;
    for (let at = QURAN.indexOf(v), n = 0; at >= 0 && n < 400; at = QURAN.indexOf(v, at + 1), n++) {
      const i = WORD_AT.get(at);
      const j = WORD_END.get(at + v.length);
      if (i === undefined || j === undefined || WORDS[i][2] !== WORDS[j][2]) continue;
      if (!best || distance(i, near) < distance(best[0], near)) best = [i, j];
    }
    if (best) return best;
  }
  return null;
}

/**
 * The mushaf's words p…q with «۝N» after each ayah that ends inside the run (and at its
 * end when the run ends with the ayah), and the run's place «⟦surah:from-to⟧».
 */
function verseText(p, q) {
  let text = '';
  for (let k = p; k <= q; k++) {
    text += `${k > p ? ' ' : ''}${WORDS[k][1]}`;
    const next = WORDS[k + 1];
    if (!next || next[3] !== WORDS[k][3] || next[2] !== WORDS[k][2]) text += ` ۝${WORDS[k][3]}`;
  }
  const [, , s, a] = WORDS[p];
  const [, , , b] = WORDS[q];
  return `﴿${text}﴾⟦${s}:${a}${b > a ? `-${b}` : ''}⟧`;
}

/** What may stand between two runs of one marked quotation. */
const LINK = /^(?:إلى|قوله|الآية|الآيات|الآيتين|آخر|الآخر|السورة|ثم|و)$/;

/**
 * The quotations of one paragraph. `marked` = [from, to) token ranges the file marks as
 * Quran. Returns the paragraph with each run found in the mushaf's words.
 */
function placeVerses(tokens, marked, state, stats) {
  const sks = tokens.map(skeleton);
  const startsAyah = (p) => p === 0 || WORDS[p - 1][3] !== WORDS[p][3] || WORDS[p - 1][2] !== WORDS[p][2];
  const runs = [];
  const take = (i, p, len) => {
    state.near = [WORDS[p + len - 1][2], WORDS[p + len - 1][3]];
    return { i, j: i + len, p, q: p + len - 1 };
  };
  let at = 0;
  const spans = [...marked, [tokens.length, tokens.length]];
  for (let m = 0; m < spans.length; m++) {
    const [a, b] = spans[m];
    // Not marked: the author's words must be the mushaf's at both ends of the run.
    for (let i = at; i < a; ) {
      const r = longestAt(sks.slice(0, a), i, state.near, false);
      let len = r && sameWord(tokens[i], WORDS[r.p][1]) ? r.len : 0;
      while (len > 0 && !sameWord(tokens[i + len - 1], WORDS[r.p + len - 1][1])) len--;
      while (len > 0 && PARTICLES.has(letters(tokens[i + len - 1], '')) && WORDS[r.p + len]?.[3] === WORDS[r.p + len - 1][3]) len--;
      const before = tokens.slice(Math.max(0, i - 4), i).join(' ');
      const introduced = INTRO.test(before);
      const saying = SAYINGS.includes(sks.slice(i, i + len).join(' '));
      const letterCount = sks.slice(i, i + len).join('').length;
      const long = len >= MIN_WORDS || (len >= MIN_FROM_START && startsAyah(r.p));
      if (len && !(saying && !introduced) && (long || (introduced && len >= MIN_INTRODUCED && letterCount >= 9))) {
        runs.push(take(i, r.p, len));
        stats.placed++;
        stats.unmarked.push(`${tokens.slice(i, i + len).join(' ')} ⟦${WORDS[r.p][2]}:${WORDS[r.p][3]}⟧ ← «${before}»`);
        i += len;
      } else {
        if (len >= 4 && !saying) stats.short.push(`${tokens.slice(i, i + len).join(' ')} ⟦${WORDS[r.p][2]}:${WORDS[r.p][3]}⟧ ← «${before}»`);
        i++;
      }
    }
    if (a === tokens.length) break;
    // Marked: every word must be the mushaf's, or a link between two runs («إلى قوله»).
    stats.marked++;
    let inside = [];
    for (let i = a; i < b; ) {
      const r = longestAt(sks.slice(0, b), i, state.near, true);
      if (r) {
        inside.push(take(i, r.p, r.len));
        i += r.len;
      } else i++;
    }
    const covered = new Set(inside.flatMap((r) => Array.from({ length: r.j - r.i }, (_, x) => r.i + x)));
    let whole = inside.length > 0;
    for (let x = a; x < b; x++) if (!covered.has(x) && !LINK.test(tokens[x])) whole = false;
    if (!whole) {
      // The words split otherwise than the mushaf's: each piece between links, run together.
      inside = [];
      whole = true;
      for (let i = a; i < b && whole; ) {
        if (LINK.test(tokens[i])) {
          i++;
          continue;
        }
        let j = i;
        while (j < b && !LINK.test(tokens[j])) j++;
        const at2 = findPiece(tokens.slice(i, j).join(' '), state.near);
        if (at2) inside.push(take(i, at2[0], at2[1] - at2[0] + 1) && { i, j, p: at2[0], q: at2[1] });
        else whole = false;
        i = j;
      }
    }
    if (whole && inside.length) {
      stats.found++;
      // The verse may go on after the end mark («…ووجدوا ما عملوا @QE@ حاضرا ولا يظلم ربك أحدا»).
      const last = inside[inside.length - 1];
      const limit = spans[m + 1][0];
      let j = last.j;
      while (j < limit && WORDS[last.q + 1 + j - last.j]?.[2] === WORDS[last.q][2] && sks[j] === WORDS[last.q + 1 + j - last.j][0]) j++;
      while (j > last.j && !sameWord(tokens[j - 1], WORDS[last.q + j - last.j][1])) j--;
      if (j > last.j) {
        stats.continued.push(`${tokens.slice(last.j, j).join(' ')} ⟦${WORDS[last.q][2]}⟧`);
        last.q += j - last.j;
        last.j = j;
        state.near = [WORDS[last.q][2], WORDS[last.q][3]];
      }
      runs.push(...inside);
      at = j;
      continue;
    } else {
      stats.missing.push(tokens.slice(a, b).join(' '));
      runs.push({ i: a, j: b, own: true });
    }
    at = b;
  }
  const out = [];
  let k = 0;
  for (const r of runs) {
    out.push(...tokens.slice(k, r.i));
    out.push(r.own ? `﴿${tokens.slice(r.i, r.j).join(' ')}﴾` : verseText(r.p, r.q));
    k = r.j;
  }
  out.push(...tokens.slice(k));
  return out.join(' ');
}

// ---- Reading the file ----------------------------------------------------------------

const strip = (s) =>
  s
    .replace(/PageV\d+P\d+/g, ' ')
    .replace(/\bms\d+\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** The Companions' part as items: { h } heading, { p } paragraph, { v } a line of poetry. */
function items(src, log) {
  const body = src.replace(/\r/g, '').split('#META#Header#End#')[1];
  check(body, 'no OpenITI header');
  const lines = body.split('\n');
  const from = lines.findIndex((l) => l.startsWith(`# | ${GROUPS[0].at}`));
  const to = lines.findIndex((l) => l.startsWith(`# | ${PART_END}`));
  check(from > 0 && to > from, 'the Companions part was not found');
  const part = fixSlips(lines.slice(from, to).join('\n'), log);
  const out = [];
  for (const line of part.split('\n')) {
    if (line.startsWith('~~')) {
      const text = strip(line.slice(2));
      if (!text) continue;
      const last = out[out.length - 1];
      check(last, `text before the first heading: ${text.slice(0, 60)}`);
      if (last.h !== undefined) last.h += ` ${text}`;
      else if (last.v !== undefined) last.v += ` ${text}`;
      else last.p += ` ${text}`;
    } else if (line.startsWith('# | ')) out.push({ h: strip(line.slice(4)) });
    else if (line.startsWith('# ')) {
      const text = strip(line.slice(2));
      if (!text) continue;
      out.push(/%/.test(text) ? { v: text } : { p: text });
    } else check(!line.trim() || line.trim() === '#', `unknown line: ${line.slice(0, 60)}`);
  }
  // A line of poetry: its two halves (the second may be missing: «ألا كل شيء ما خلا الله باطل %»).
  for (const it of out) {
    if (it.v === undefined) continue;
    const halves = it.v.split('%').map((x) => x.trim());
    check(halves.length === 2, `a line of poetry in ${halves.length} pieces: ${it.v.slice(0, 60)}`);
    it.v = halves[1] ? halves : [halves[0]];
  }
  return out;
}

/** The entry a heading opens, or null for a sub-heading. */
function entryOf(h) {
  const m = h.match(/^(\d+)-?\s+(.+)$/);
  if (m) return { n: Number(m[1]), h: m[2] };
  const u = UNNUMBERED.find(([at]) => h.startsWith(at));
  return u ? { n: u[1], h } : null;
}

/** Quotations marked in the file, as token ranges; the markers go. */
function marks(text) {
  const tokens = [];
  const ranges = [];
  let open = -1;
  for (const t of text.split(' ')) {
    if (t === '@QB@') {
      // «@QB@ لم يكن الذين @QE@ @QB@ كفروا @QE@»: one quotation marked in two.
      const last = ranges[ranges.length - 1];
      if (last && last[1] === tokens.length) open = ranges.pop()[0];
      else open = tokens.length;
    }
    else if (t === '@QE@') {
      if (open >= 0 && tokens.length > open) ranges.push([open, tokens.length]);
      open = -1;
    } else if (t) tokens.push(t);
  }
  return { tokens, ranges };
}

function build(src, stats, log) {
  const list = items(src, log);
  const groups = [];
  const entries = [];
  let group = null;
  let entry = null;
  let pendingNote = false;
  const dropped = new Set();
  const state = { near: null };

  for (const it of list) {
    if (it.h !== undefined) {
      pendingNote = false;
      const g = GROUPS.find((x) => it.h.startsWith(x.at));
      if (g) {
        check(!groups.includes(g), `class «${g.t}» twice`);
        groups.push((group = { ...g, note: it.h, list: [] }));
        pendingNote = true;
        entry = null;
        continue;
      }
      const e = entryOf(it.h);
      if (e) {
        const expected = entries.length ? entries[entries.length - 1].n + 1 : 2;
        check(e.n === expected, `entry ${e.n} after ${expected - 1}`);
        check(group && e.n >= group.from, `entry ${e.n} outside its class`);
        let h = e.h;
        const b = [];
        // «أبو بكر الصديق رضي الله عنه ذكر اسمه ونسبه»: the entry's heading and its first sub-heading on one line.
        const sub = h.match(/^(.+?) (ذكر .+)$/);
        if (sub && e.n === 2) {
          h = sub[1];
          b.push({ h: sub[2] });
          log.push(`heading of 2 split: «${sub[1]}» + «${sub[2]}» (two headings on one line)`);
        }
        entry = { n: e.n, name: NAMES[e.n], h, b };
        state.near = null;
        check(entry.name, `no short name for entry ${e.n}`);
        entries.push(entry);
        group.list.push(entry);
        continue;
      }
      check(entry, `heading outside an entry: ${it.h}`);
      entry.b.push({ h: it.h });
      continue;
    }
    if (it.p !== undefined && pendingNote && (!entry || entry.b.length === 0)) {
      // The line under a class heading belongs to the heading.
      group.note += ` ${it.p}`;
      pendingNote = false;
      continue;
    }
    pendingNote = false;
    if (it.p !== undefined) {
      const d = DROP.find((x) => it.p.startsWith(x));
      if (d) {
        check(!dropped.has(d), `«${d}» twice`);
        dropped.add(d);
        log.push(`left out (closes a part, ${entry.n}): «${it.p}»`);
        continue;
      }
    }
    check(entry, `text outside an entry: ${JSON.stringify(it).slice(0, 80)}`);
    if (it.v) {
      const last = entry.b[entry.b.length - 1];
      if (last?.v) last.v.push(it.v);
      else entry.b.push({ v: [it.v] });
    } else {
      const { tokens, ranges } = marks(it.p);
      entry.b.push(placeVerses(tokens, ranges, state, stats));
    }
  }
  check(dropped.size === DROP.length, 'a sentence to leave out was not found');
  check(groups.length === GROUPS.length, 'a class heading was not found');
  check(entries.length === 156 && entries[entries.length - 1].n === 157, `${entries.length} entries`);
  for (const e of entries) check(e.b.some((b) => typeof b === 'string' && b.length > 20), `entry ${e.n} has no text`);
  return { groups, entries };
}

// ---- Output --------------------------------------------------------------------------

/** The paragraph as it reads: no verse places or ayah numbers (as the app's plainText). */
const plain = (p) =>
  p
    .replace(/⟦[^⟧]*⟧/g, '')
    .replace(/\s?۝\d+/g, '')
    .replace(/[﴿﴾]/g, '');

const wordsIn = (b) =>
  b.reduce((sum, x) => sum + (typeof x === 'string' ? x.split(' ').length : x.v ? x.v.flat().join(' ').split(' ').length : 0), 0);

function write({ groups, entries }) {
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });
  for (const e of entries) writeFileSync(join(OUT, `${e.n}.json`), JSON.stringify(e));
  const index = {
    title: 'سير الصحابة',
    book: 'صفة الصفوة',
    author: 'الإمام أبو الفرج عبد الرحمن بن علي ابن الجوزي (ت 597هـ)',
    edition: 'تحقيق محمود فاخوري ومحمد رواس قلعه جي، دار المعرفة، بيروت، الطبعة الثانية 1399هـ/1979م',
    source: SOURCE,
    ...LICENSE,
    groups: groups.map((g) => ({
      t: g.t,
      note: g.note,
      list: g.list.map((e) => ({ n: e.n, name: e.name, h: e.h, w: wordsIn(e.b), ...(UNNAMED.includes(e.n) ? { u: 1 } : {}) })),
    })),
  };
  writeFileSync(join(OUT, 'index.json'), JSON.stringify(index));
  const search = entries.map((e) => [
    e.n,
    e.b.flatMap((b, i) => (typeof b === 'string' ? [[i, plain(b)]] : b.v ? [[i, b.v.flat().join(' ')]] : [])),
  ]);
  writeFileSync(join(OUT, 'search.json'), JSON.stringify(search));
}

async function read() {
  const i = process.argv.indexOf('--file');
  if (i > 0) return readFileSync(process.argv[i + 1], 'utf8');
  const res = await fetch(SOURCE);
  check(res.ok, `${SOURCE}: HTTP ${res.status}`);
  return res.text();
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const stats = { marked: 0, found: 0, placed: 0, missing: [], unmarked: [], short: [], continued: [] };
  const log = [];
  const book = build(await read(), stats, log);
  write(book);
  const named = book.entries.filter((e) => !UNNAMED.includes(e.n)).length;
  console.log(`✓ سير الصحابة: ${book.entries.length} entries (${named} named) in ${book.groups.length} classes`);
  console.log(`  Quran: ${stats.found} of ${stats.marked} marked quotations found in the mushaf; ${stats.placed} unmarked ones placed`);
  if (process.argv.includes('--check')) {
    for (const l of log) console.log(`   · ${l}`);
    console.log('  marked quotations that are not the mushaf word for word:');
    for (const q of stats.missing) console.log(`   ✗ ${q}`);
    console.log('  unmarked quotations placed:');
    for (const q of stats.unmarked) console.log(`   + ${q}`);
    console.log('  marked quotations that go on after the end mark:');
    for (const q of stats.continued) console.log(`   » ${q}`);
    console.log('  shorter runs of the mushaf left as the author\'s words (not introduced as a verse):');
    for (const q of stats.short) console.log(`   ? ${q}`);
  }
}
