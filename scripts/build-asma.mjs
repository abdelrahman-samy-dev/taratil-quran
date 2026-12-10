#!/usr/bin/env node
/**
 * Builds public/data/asma.json — «أسماء الله الحسنى» with a short explanation of
 * each name in the words of Abū Sulaymān al-Khaṭṭābī (d. 388 AH), from his book
 * «شأن الدعاء», chapter «تفسير هذه الأسماء» (the list of the Tirmidhi narration
 * through al-Walīd ibn Muslim: الله plus 99 names, numbered 1–100 in the book).
 *
 *   node scripts/build-asma.mjs            (downloads the OpenITI text)
 *   node scripts/build-asma.mjs <file>     (or reads a local copy of it)
 *
 * Source: OpenITI corpus (release 2025.1.9, https://zenodo.org/records/17767721),
 * licence CC BY-NC-SA 4.0. The app credits the book, OpenITI and the licence.
 *
 * The explanations are verbatim: for every name the table CUTS below picks one
 * contiguous piece of al-Khaṭṭābī's entry (cut only at sentence or clause ends).
 * Nothing is paraphrased, reordered or added. The only changes to the text are
 * the removal of the edition's markup (see cleanBlock) — so every explanation is
 * a substring of scripts/data/khattabi-asma.txt, which this script also writes
 * and tests/unit/asma.test.ts checks.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public', 'data', 'asma.json');
const CLEAN_OUT = join(ROOT, 'scripts', 'data', 'khattabi-asma.txt');

const FILE =
  '0388AbuSulaymanKhattabi/0388AbuSulaymanKhattabi.ShanDuca/0388AbuSulaymanKhattabi.ShanDuca.Shamela0095700-ara1';
const SOURCE_URL = `https://raw.githubusercontent.com/OpenITI/0400AH/master/data/${FILE}`;
const SOURCE_PAGE = `https://github.com/OpenITI/0400AH/blob/master/data/${FILE}`;

/** The names in al-Khaṭṭābī's order (1 = الله), with standard full tashkeel. */
const NAMES = [
  'اللَّهُ',
  'الرَّحْمَنُ',
  'الرَّحِيمُ',
  'المَلِكُ',
  'القُدُّوسُ',
  'السَّلَامُ',
  'المُؤْمِنُ',
  'المُهَيْمِنُ',
  'العَزِيزُ',
  'الجَبَّارُ',
  'المُتَكَبِّرُ',
  'الخَالِقُ',
  'البَارِئُ',
  'المُصَوِّرُ',
  'الغَفَّارُ',
  'القَهَّارُ',
  'الوَهَّابُ',
  'الرَّزَّاقُ',
  'الفَتَّاحُ',
  'العَلِيمُ',
  'القَابِضُ',
  'البَاسِطُ',
  'الخَافِضُ',
  'الرَّافِعُ',
  'المُعِزُّ',
  'المُذِلُّ',
  'السَّمِيعُ',
  'البَصِيرُ',
  'الحَكَمُ',
  'العَدْلُ',
  'اللَّطِيفُ',
  'الخَبِيرُ',
  'الحَلِيمُ',
  'العَظِيمُ',
  'الغَفُورُ',
  'الشَّكُورُ',
  'العَلِيُّ',
  'الكَبِيرُ',
  'الحَفِيظُ',
  'المُقِيتُ',
  'الحَسِيبُ',
  'الجَلِيلُ',
  'الكَرِيمُ',
  'الرَّقِيبُ',
  'المُجِيبُ',
  'الوَاسِعُ',
  'الحَكِيمُ',
  'الوَدُودُ',
  'المَجِيدُ',
  'البَاعِثُ',
  'الشَّهِيدُ',
  'الحَقُّ',
  'الوَكِيلُ',
  'القَوِيُّ',
  'المَتِينُ',
  'الوَلِيُّ',
  'الحَمِيدُ',
  'المُحْصِي',
  'المُبْدِئُ',
  'المُعِيدُ',
  'المُحْيِي',
  'المُمِيتُ',
  'الحَيُّ',
  'القَيُّومُ',
  'الوَاجِدُ',
  'المَاجِدُ',
  'الوَاحِدُ',
  'الأَحَدُ',
  'الصَّمَدُ',
  'القَادِرُ',
  'المُقْتَدِرُ',
  'المُقَدِّمُ',
  'المُؤَخِّرُ',
  'الأَوَّلُ',
  'الآخِرُ',
  'الظَّاهِرُ',
  'البَاطِنُ',
  'الوَالِي',
  'المُتَعَالِي',
  'البَرُّ',
  'التَّوَّابُ',
  'المُنْتَقِمُ',
  'العَفُوُّ',
  'الرَّؤُوفُ',
  'مَالِكُ المُلْكِ',
  'ذُو الجَلَالِ وَالإِكْرَامِ',
  'المُقْسِطُ',
  'الجَامِعُ',
  'الغَنِيُّ',
  'المُغْنِي',
  'المَانِعُ',
  'الضَّارُّ',
  'النَّافِعُ',
  'النُّورُ',
  'الهَادِي',
  'البَدِيعُ',
  'البَاقِي',
  'الوَارِثُ',
  'الرَّشِيدُ',
  'الصَّبُورُ',
];

/**
 * Cut points, by the book's number: [from, to] — the explanation starts at the
 * first `from` in the entry and ends after the first `to` that follows. A number
 * instead of a pair means "the same text as that name": al-Khaṭṭābī explains
 * some pairs together (القابض الباسط، المعز المذل، المقدم المؤخر، الضار النافع).
 * Entries 2–3, 21–22, 23–24, 25–26, 59–60, 61–62, 72–73 and 92–93 share one
 * heading in the book; entry 16 (القهار) has a page marker inside its heading.
 */
const CUTS = {
  1: ['أشهر أسماء الرب', 'شعار الإيمان'], // skips «قد قلنا فيما تقدم: إنة» (a back-reference, with a misprint)
  2: ['ذو الرحمة الشاملة', 'والطالح.'],
  3: ['وأما الرحيم:', 'بالمؤمنين رحيما)'],
  4: ['هو التام الملك', 'المملوكات.'],
  5: ['هو الطاهر من العيوب', 'والقدس: الطهارة.'],
  6: ['هو الذي سلم من كل عيب', 'سلم الخلق من ظلمه'], // after the grammar of «ذو السلام»
  7: ['أصل الإيمان في اللغة', 'الحسنة في الآخرة.'],
  8: ['هو الشهيد،', 'من قول أو فعل'],
  9: ['هو المنيع', 'لا يغلب.'],
  10: ['هو الذي جبر الخلق', 'من أمره ونهيه'],
  11: ['هو المتعالي', 'فيقصمهم'],
  12: ['هو المبدع للخلق', 'على غير مثال سبق.'],
  13: ['هو الخالق.', 'الخلق يبرؤهم.'],
  14: ['هو الذي أنشأ خلقه', 'ليتعارفوا بها.'],
  15: ['هو الذي يغفر ذنوب عباده', 'تكررت المغفرة.'],
  16: ['هو الذي قهر الجبابرة', 'كلهم بالموت.'],
  17: ['هو الذي يجود بالعطاء', 'من الموهوب له'],
  18: ['هو المتكفل بالرزق', 'ولا وليا دون عدو'],
  19: ['هو الحاكم بين عباده', 'إذا فصل بينهما.'],
  20: ['هو العالم بالسرائر', 'علم الخلق.'],
  21: ['هو الذي يوسع الرزق', 'على النظر لعبده'],
  22: 21,
  23: ['هو الذي يخفض الجبارين', 'الفراعنة المتكبرين.'],
  24: ['هو الذي رفع أولياءه', 'ويجعل العاقبة لهم'],
  25: ['يعز من يشاء ويذل من يشاء،', 'ولا معز لمن أذله.'],
  26: 25,
  27: ['وهو الذي يسمع السر والنجوى.', 'والنطق، والسكوت'], // after «بمعنى السامع» and its grammar
  28: ['هو المبصر.', 'هو المبصر.'],
  29: ['الحكم الحاكم،', 'ورد إليه فيه الأمر.'],
  30: ['هو الذي لا يميل به الهوى', 'فيجور في الحكم.'],
  31: ['هو البر بعباده', 'من حيث لا يحتسبون.'],
  32: ['هو العالم بكنه', 'المطلع على حقيقته.'],
  33: ['هو ذو الصفح', 'هو الصفوح مع القدرة.'],
  34: ['هو ذو العظمة والجلال', 'من زيادة الأجزاء'],
  35: ['هو الذي تكثر منه المغفرة.', 'هو الذي تكثر منه المغفرة.'],
  36: ['هو الذي يشكر اليسير', 'باليسير من الشكر.'],
  37: ['هو العالي القاهر.', 'هو العالي القاهر.'],
  38: ['هو الموصوف بالجلال', 'عن شبه المخلوقين.'],
  39: ['هو الحافظ.', 'فلا تزول ولا تدثر.'],
  40: ['هو المقتدر.', 'قال: مقتدرا.'],
  41: ['هو المكافيء.', 'حتى قلت: حسبي.'],
  42: ['هو من الجلال،', 'وعظم الشأن'], // stops before «يصغر لونه» (a misprint)
  43: ['قال بعض أهل اللغة:', 'الكثير الخير.'],
  44: ['قال الزجاج:', 'لا يغيب عنه شيء'],
  45: ['هو الذي يجيب المضطر', 'الملهوف إذا ناداه.'],
  46: ['هو الغني الذي وسع', 'جميع خلقه.'],
  47: ['هو المحكم لخلق الأشياء.', 'هو المحكم لخلق الأشياء.'],
  48: ['مودود في قلوب أوليائه', 'عوائده عندهم'], // after the grammar of فعول
  49: ['هو الواسع الكرم', 'في كلامهم: السعة.'],
  50: ['هو الذي يبعث الخلق', 'الذين أحسنوا بالحسنى.'],
  51: ['هو الذي لا يغيب عنه شيء.', 'لا يعزب عنه شيء.'],
  52: ['هو المتحقق كونه', 'وكونه فهو حق'],
  53: ['قال الفراء:', 'بالأمر الموكول إليه'],
  54: ['القوي قد يكون', 'في حال من الأحوال.'],
  55: ['الشديد القوي', 'ولا يمسه لغوب.'],
  56: ['هو الناصر.', 'عباده المؤمنين.'],
  57: ['هو المحمود', 'وفي الشدة والرخاء'],
  58: ['هو الذي أحصى كل شيء', 'كل شيء بعلمه'], // stops before «يعجزة» (a misprint)
  59: ['الذي أبدأ الأشياء', 'فأوجدها عن عدم.'],
  60: ['هو الذي يعيد الخلق', 'بعد الموت إلى الحياة'],
  61: ['هو الذي يحيي النطفة', 'القلوب بنور المعرفة'],
  62: ['هو الذي يميت الأحياء', 'الأصحاء الأقوياء'],
  63: ['هو الذي لم يزل موجودا', 'الموت بعد الحياة.'],
  64: ['هو القائم الدائم', 'بلا زوال'],
  65: ['هو الغني الذي لا يفتقر', 'والجدة: الغنى'],
  66: ['وقد تقدم تفسير', 'في الكلام: السعة.'], // it refers back to المجيد (49)
  67: ['هو الفرد الذي لم يزل وحده', 'لم يكن معه آخر.'],
  68: ['والفرق بين الواحد،', 'لا يشاركه فيه أحد'], // after the grammar of وحد; «بالمغنى» is as printed (likely «بالمعنى»)
  69: ['هو السيد،', 'في الحوائج والنوازل'],
  70: ['ووصف الله نفسه', 'عجز ولا فتور'], // after the grammar of قدر
  71: ['هو التام القدرة', 'بمنعة وقوة'],
  72: ['هو المنزل الأشياء منازلها', 'ويؤخر ما شاء'],
  73: 72,
  74: ['هو السابق للأشياء', 'ولا شيء قبله ولا معه'],
  75: ['هو الباقي بعد فناء الخلق،', 'ما له الابتداء'],
  76: ['هو الظاهر بحججه', 'فوق كل شيء بقدرته'],
  77: ['هو المحتجب', 'توهم الكيفية'],
  78: ['هو المالك للأشياء', 'ويجري عليها حكمه'],
  79: ['هو المتنزه', 'العالي فوق خلقه.'],
  80: ['هو العطوف', 'عليهم برزقه'],
  81: ['هو الذي يتوب على عبده', 'تكرر القبول'],
  82: ['هو الذي يبالغ في العقوبة', 'لمن شاء'],
  83: ['والعفو: الصفح', 'مجازاة المسيء'], // after «وزنه فعول»
  84: ['هو الرحيم العاطف', 'أبلغ الرحمة وأرقها.'],
  85: ['معناه أن الملك بيده', 'يؤتيه من يشاء'],
  86: ['والمعنى: أن الله', 'أن يجل ويكرم'], // after the grammar; stops before «يحجد» (a misprint)
  87: ['هو العادل في حكمه', 'ولا يجور.'],
  88: ['هو الذي يجمع الخلائق', 'الذين أحسنوا بالحسنى.'],
  89: ['هو الذي استغنى', 'وهم إليه فقراء.'],
  90: ['هو الذي جبر مفاقر الخلق', 'عمن سواه'],
  91: ['هو الناصر الذي يمنع أولياءه', 'على عدوهم'],
  92: ['وهذان الاسمان', 'وضر من شاء'],
  93: 92,
  94: ['هو الذي بنوره', 'ذو الغواية'],
  95: ['هو الذي من بهداه', 'بنور توحيده'],
  96: ['هو الذي خلق الخلق', 'لا على مثال سبق'],
  97: ['هو الذي لا تعترض', 'ولا محدود'],
  98: ['هو الباقي بعد فناء الخلق،', 'بعد موتهم'],
  99: ['هو الذي أرشد الخلق', 'إلى مصالحهم'],
  100: ['هو الذي لا يعاجل العصاة', 'لوقت معلوم.'],
};

/** Same letters-only key as src/lib/arabic.ts normalizeArabic (kept in step by hand). */
const normalize = (s) =>
  s
    .replace(/[ؐ-ًؚ-ٰٟۖ-ۭـ]/g, '')
    .replace(/[إأآٱا]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * Removes the edition's markup from one entry and joins its lines:
 * page and milestone markers, footnote marks «(3)», the editor's hadith numbers
 * «[16]» and Qur'an references «[الأعراف/ 180]», and the square brackets the
 * editor puts around words supplied from other manuscripts (the words stay).
 * The old print convention of an undotted ya before hamza («شىء») and in «فى»
 * is written with the dotted ya. Apart from the misprints in MISPRINTS,
 * nothing else is changed.
 */

/**
 * Misprints in the digitised edition, corrected only with evidence from
 * another copy of the same words.
 * - 68 الأحد: «المنفرد بالمغنى» → «بالمعنى». al-Khattabi's sentence is quoted
 *   with «المنفرد بالمعنى لا يشاركه فيه أحد» in الموسوعة العقدية (dorar.net/aqeeda/877),
 *   and the pair «بالذات … بالمعنى» needs it.
 */
const MISPRINTS = [['المنفرد بالمغنى لا يشاركه', 'المنفرد بالمعنى لا يشاركه']];

function cleanBlock(lines) {
  const text = lines
    .map((l) => l.replace(/^(#|~~)\s?/, ''))
    .join(' ')
    .replace(/PageV\d+P\d+/g, ' ')
    .replace(/\bms\d+\b/g, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\[[^[\]]*\/\s*[\d\s-]+\]/g, ' ') // Qur'an references
    .replace(/\[\d+\]/g, ' ') // the editor's hadith numbers
    .replace(/\[و\]\s*(?:\(\d+\)\s*)?/g, 'و') // a supplied «و» belongs to the next word
    .replace(/[[\]]/g, '')
    .replace(/(-[^-\s][^-]{0,30}?)\s*\(\d+\)\s*-/g, '$1-') // «-سبحانه (4) -» → «-سبحانه-»
    .replace(/(^|\s)و\s*\(\d+\)\s+(?=[^\sو])/g, '$1و') // «و (4) الرحيم» → «والرحيم»
    .replace(/\s*\(\d+\)/g, '') // footnote marks
    .replace(/ىء/g, 'يء')
    .replace(/(^|[\s(])فى(?=[\s،.؛:]|$)/g, '$1في')
    .replace(/\s+/g, ' ')
    .replace(/ ([،؛:!؟])/g, '$1')
    .replace(/ \.(?!\.)/g, '.')
    .trim();
  return MISPRINTS.reduce((t, [from, to]) => t.replace(from, to), text);
}

/** The chapter «تفسير هذه الأسماء» as cleaned entries: { nums: [2, 3], text }. */
function parseEntries(raw) {
  const lines = raw.replace(/\r\n?/g, '\n').split('\n');
  const start = lines.findIndex((l, i) => /^### \| 1 -/.test(l) && lines[i - 1]?.includes('تفسير هذه الأسماء'));
  const end = lines.findIndex((l, i) => i > start && l.includes('فهذا تفسير الأسماء'));
  if (start < 0 || end < 0) throw new Error('chapter «تفسير هذه الأسماء» not found');
  const blocks = [];
  for (const line of lines.slice(start, end)) {
    const head = line.match(/^### \| (.*)$/);
    if (head) {
      const nums = head[1]
        .replace(/ms\d+/g, '')
        .match(/\d+/g)
        .map(Number);
      blocks.push({ nums, lines: [] });
    } else if (line.trim()) {
      blocks.at(-1).lines.push(line);
    }
  }
  const entries = blocks.map((b) => ({ nums: b.nums, text: cleanBlock(b.lines) }));
  const all = entries.flatMap((e) => e.nums);
  if (all.length !== 100 || all.some((n, i) => n !== i + 1)) throw new Error(`expected entries 1–100, got ${all.join(',')}`);
  return entries;
}

/** One verbatim piece of the entry, cut at the given markers, with boundary checks. */
function cut(n, entry, [from, to]) {
  const a = entry.text.indexOf(from);
  if (a < 0) throw new Error(`${n}: start «${from}» not found`);
  const b = entry.text.indexOf(to, a);
  if (b < 0) throw new Error(`${n}: end «${to}» not found after the start`);
  const z = b + to.length;
  const text = entry.text.slice(a, z);
  if (a > 0 && !/[\s:،.؛-]/.test(entry.text[a - 1])) throw new Error(`${n}: starts inside a word`);
  if (z < entry.text.length && !/[\s،.؛:(]/.test(entry.text[z])) throw new Error(`${n}: ends inside a word`);
  if (/[،؛:]$/.test(text)) throw new Error(`${n}: ends on a dangling «${text.at(-1)}»`);
  if ((text.match(/\(/g) ?? []).length !== (text.match(/\)/g) ?? []).length) throw new Error(`${n}: unbalanced brackets`);
  if ((text.match(/"/g) ?? []).length % 2) throw new Error(`${n}: unbalanced quotes`);
  return text;
}

async function readSource() {
  const local = process.argv[2];
  if (local) return readFileSync(local, 'utf8');
  const r = await fetch(SOURCE_URL);
  if (!r.ok) throw new Error(`${r.status} ${SOURCE_URL}`);
  return r.text();
}

async function main() {
  const entries = parseEntries(await readSource());
  const entryOf = (n) => entries.find((e) => e.nums.includes(n));
  if (NAMES.length !== 100) throw new Error(`NAMES has ${NAMES.length} entries`);

  const names = NAMES.map((name, i) => {
    const n = i + 1;
    const entry = entryOf(n);
    // The name (letters only) must head its entry in the book.
    if (!normalize(entry.text.slice(0, 60)).includes(normalize(name))) throw new Error(`${n}: «${name}» does not head its entry`);
    const rule = CUTS[n];
    const shared = typeof rule === 'number' ? rule : null;
    const text = cut(n, entry, shared ? CUTS[shared] : rule);
    if (text.length > 400) throw new Error(`${n}: ${text.length} characters`);
    const partner = shared ?? Number(Object.keys(CUTS).find((k) => CUTS[k] === n));
    return partner ? { n, name, text, with: partner } : { n, name, text };
  });

  const data = {
    source: {
      book: 'شأن الدعاء',
      author: 'أبو سليمان الخطابي',
      died: 388,
      chapter: 'تفسير هذه الأسماء',
      corpus: 'OpenITI',
      url: SOURCE_PAGE,
      release: 'https://zenodo.org/records/17767721',
      license: 'CC BY-NC-SA 4.0',
      licenseUrl: 'https://creativecommons.org/licenses/by-nc-sa/4.0/deed.ar',
    },
    names,
  };
  writeFileSync(OUT, `${JSON.stringify(data, null, 1)}\n`);

  mkdirSync(dirname(CLEAN_OUT), { recursive: true });
  const header = [
    '# أبو سليمان الخطابي (ت ٣٨٨هـ)، «شأن الدعاء»، باب «تفسير هذه الأسماء» (١–١٠٠).',
    `# The OpenITI text (${SOURCE_PAGE}),`,
    '# licence CC BY-NC-SA 4.0, with the edition markup removed by scripts/build-asma.mjs.',
    '# One entry per line: [book number(s)] text. public/data/asma.json quotes only from these lines.',
  ];
  writeFileSync(CLEAN_OUT, `${[...header, ...entries.map((e) => `[${e.nums.join('-')}] ${e.text}`)].join('\n')}\n`);

  const longest = names.reduce((m, x) => (x.text.length > m.text.length ? x : m));
  console.log(`asma.json: ${names.length} names; longest explanation ${longest.text.length} chars (${longest.n})`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
