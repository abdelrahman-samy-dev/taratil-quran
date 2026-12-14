#!/usr/bin/env node
/**
 * Runs after `vite build` (see the build script in package.json). Search engines get one
 * HTML file per public address, with that page's own title, description, canonical
 * address, breadcrumbs (JSON-LD) and its text, without running the app:
 *
 *   dist/index.html             the home page
 *   dist/<path>/index.html      every other address below (Vercel serves it for /<path>)
 *   dist/listen/mine/index.html, dist/tafsir/tasmee/index.html
 *                               the app's personal pages: the app alone, no text of their own
 *   dist/404.html               the app alone, marked noindex; Vercel serves it with status 404
 *                               for an address with no file here (vercel.json sends each
 *                               section's addresses to their index.html), e.g. /tafsir/115
 *   dist/sitemap.xml            every address here except the personal ones
 *
 * The text sits inside #app in a .seo-page block. index.html hides it (it is shown only
 * without JavaScript), and src/main.tsx empties #app before the app renders, so visitors
 * see the app exactly as before. Titles match what the app itself puts in the tab
 * (tests/e2e/seo.spec.ts checks a sample), so the page means the same before and after
 * the app runs. Runs after the service worker is built, so none of these files is
 * precached.
 *
 *   node scripts/build-seo.mjs            (after `vite build`)
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');
export const SITE = 'https://taratil-quran.vercel.app';
const APP_TITLE = 'تراتيل — المصحف والتلاوة والأذكار';

const json = (p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));
const DIGITS = '٠١٢٣٤٥٦٧٨٩';
const ar = (n) => String(n).replace(/\d/g, (d) => DIGITS[+d]);
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const strip = (s) => String(s).replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '');
/** The first words of a text, for a description, cut at a word. */
const lead = (s, max = 150) => {
  const t = String(s).replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  return `${cut.slice(0, cut.lastIndexOf(' '))}…`;
};
/** «مرة واحدة»، «مرتين»، «٣ مرات»، «٣٣ مرة». */
const times = (n) => (n === 1 ? 'مرة واحدة' : n === 2 ? 'مرتين' : n % 100 >= 3 && n % 100 <= 10 ? `${ar(n)} مرات` : `${ar(n)} مرة`);
const para = (s) => `<p>${esc(s).replace(/\n/g, '<br />')}</p>`;
const link = (href, text) => `<a href="${href}">${esc(text)}</a>`;
const list = (items) => `<ul>${items.map((i) => `<li>${i}</li>`).join('')}</ul>`;

// ── Data ──────────────────────────────────────────────────────────────────────
const chapters = json('src/data/chapters.json');
const meta = json('src/data/quran-meta.json');
const ayat = new Map(json('public/data/quran/search.json').map(([s, a, t]) => [`${s}:${a}`, t]));
const azkar = json('src/data/azkar.json').categories;
const hisn = json('public/data/hisn.json');
const asma = json('public/data/asma.json');
const learn = json('src/data/learn.json');
const sahabaIndex = json('public/data/sahaba/index.json');
const sahabaVideos = json('src/data/sahaba-videos.json').series;
const seerahBooks = [
  { id: 'qisas', tab: 'قصص الأنبياء' },
  { id: 'fusul', tab: 'السيرة النبوية' },
].map((b) => ({ ...b, ix: json(`public/data/seerah/${b.id}/index.json`) }));
const trees = json('src/features/seerah/tree/trees.json');

// Hadith books: the catalogue is TypeScript, so read the few fields needed from its text.
const catalog = readFileSync(join(ROOT, 'src/features/hadith/catalog.ts'), 'utf8');
const hadithBooks = [...catalog.matchAll(/\{\s*(?:\/\/[^\n]*\s*)*slug: '([a-z]+)',\s*name: '([^']+)',[\s\S]*?compiler: '([^']+)',(?:\s*died: (\d+),)?\s*count: (\d+),/g)].map(
  (m) => ({ slug: m[1], name: m[2], compiler: m[3], died: m[4] ? +m[4] : null, count: +m[5] }),
);

const surahOf = (id) => chapters[id - 1];
const placeWord = (c) => (c.place === 'makkah' ? 'مكية' : 'مدنية');
const juzOfPage = (p) => [...meta.juz].reverse().find((j) => j.page <= p).juz;

/** The tab title the app shows: «<page> — تراتيل», or the app's name on the home page. */
const tabTitle = (t) => (t ? `${t} — تراتيل` : APP_TITLE);

// ── Shared pieces of page text ───────────────────────────────────────────────
const SECTIONS = [
  ['/mushaf', 'المصحف'],
  ['/listen', 'الاستماع'],
  ['/tafsir', 'التفسير'],
  ['/learn', 'تعلّم القرآن'],
  ['/search', 'البحث في القرآن'],
  ['/azkar', 'الأذكار'],
  ['/azkar/hisn', 'حصن المسلم'],
  ['/prayer', 'مواقيت الصلاة'],
  ['/qibla', 'اتجاه القبلة'],
  ['/asma', 'أسماء الله الحسنى'],
  ['/hadith', 'الأحاديث النبوية'],
  ['/seerah', 'السيرة وقصص الأنبياء'],
  ['/sahaba', 'سير الصحابة'],
  ['/radio', 'إذاعات القرآن الكريم'],
];
const sectionsNav = `<nav class="seo-sections" aria-label="أقسام تراتيل">${list(SECTIONS.map(([h, t]) => link(h, t)))}</nav>`;
const surahLinks = (href) => list(chapters.map((c) => link(href(c), `سورة ${c.ar}`)));

// ── Pages ────────────────────────────────────────────────────────────────────
/**
 * Each page: path, title (as in the tab, without « — تراتيل»), description, breadcrumbs
 * (name/path pairs after the home page), h1, body HTML, whether it goes in the sitemap, and
 * the canonical path when it is not the page's own.
 */
const pages = [];
const add = (p) => pages.push({ sitemap: true, crumbs: [], ...p });

// Home
add({
  path: '/',
  title: null,
  description:
    'تراتيل: تطبيق إسلامي مجاني ومفتوح المصدر. مصحف المدينة بخط واضح، تلاوات لأكثر من ٢٠٠ قارئ مع تظليل الآية، التفسير، الأذكار، مواقيت الصلاة والقبلة، ويعمل بدون إنترنت.',
  h1: 'تراتيل',
  body:
    `<p>المصحف والتلاوة والتفسير والأذكار ومواقيت الصلاة في تطبيق واحد مجاني بلا إعلانات، يعمل على الهاتف والحاسوب ويُثبَّت كتطبيق.</p>` +
    `<h2>سور القرآن الكريم وتفسيرها</h2>${surahLinks((c) => `/tafsir/${c.id}`)}`,
});

// Mushaf
// The app moves /mushaf on to a page (/mushaf/1 for a new visitor), so that page is the one indexed.
add({
  path: '/mushaf',
  canonical: '/mushaf/1',
  sitemap: false,
  title: 'سورة الفاتحة، صفحة ١',
  description:
    'اقرأ القرآن الكريم في مصحف المدينة النبوية صفحة بصفحة بخط واضح، مع التلاوة والتفسير ومعاني الكلمات، مجانًا وبلا إعلانات.',
  crumbs: [['المصحف', '/mushaf']],
  h1: 'المصحف الشريف',
  body:
    `<h2>السور</h2>${list(chapters.map((c) => link(`/mushaf/${c.pages[0]}`, `سورة ${c.ar} (صفحة ${ar(c.pages[0])})`)))}` +
    `<h2>الأجزاء</h2>${list(meta.juz.map((j) => link(`/mushaf/${j.page}`, `الجزء ${ar(j.juz)}`)))}`,
});
for (let p = 1; p <= 604; p++) {
  const keys = json(`public/data/mushaf/${p}.json`).k;
  const first = surahOf(+keys[0].split(':')[0]);
  const names = [...new Set(keys.map((k) => surahOf(+k.split(':')[0]).ar))];
  let body = '';
  for (const k of keys) {
    const [s, a] = k.split(':').map(Number);
    if (a === 1) body += `<h2>سورة ${esc(surahOf(s).ar)}</h2>`;
    body += `<p>${esc(ayat.get(k))} ﴿${ar(a)}﴾</p>`;
  }
  const nav = [p > 1 && link(`/mushaf/${p - 1}`, `الصفحة ${ar(p - 1)}`), p < 604 && link(`/mushaf/${p + 1}`, `الصفحة ${ar(p + 1)}`)].filter(Boolean);
  add({
    path: `/mushaf/${p}`,
    title: `سورة ${first.ar}، صفحة ${ar(p)}`,
    description: `صفحة ${ar(p)} من مصحف المدينة النبوية، ${names.length === 1 ? 'سورة' : names.length === 2 ? 'سورتا' : 'سور'} ${names.join(' و')}، الجزء ${ar(juzOfPage(p))}: ﴿${lead(strip(ayat.get(keys[0])), 90)}﴾`,
    crumbs: [
      ['المصحف', '/mushaf'],
      [`صفحة ${ar(p)}`, `/mushaf/${p}`],
    ],
    h1: `سورة ${first.ar}، صفحة ${ar(p)}`,
    body: `${body}${list(nav)}`,
  });
}

// Listening, search, and the other tools
const TOOLS = [
  ['/listen', 'الاستماع للقرآن الكريم', 'استمع إلى القرآن الكريم بأصوات أكثر من ٢٠٠ قارئ وبروايات مختلفة، مع تظليل الآية أثناء التلاوة ومتابعتها في المصحف.'],
  ['/search', 'البحث في القرآن', 'ابحث في آيات القرآن الكريم بكلمة أو جزء من آية، وانتقل إلى الآية في المصحف أو في تفسيرها.'],
  ['/prayer', 'مواقيت الصلاة', 'مواقيت الصلاة اليوم حسب مدينتك: الفجر والشروق والظهر والعصر والمغرب والعشاء، مع تنبيه عند الأذان والتاريخ الهجري.'],
  ['/qibla', 'اتجاه القبلة', 'اعرف اتجاه القبلة من مكانك بالبوصلة في هاتفك أو على الخريطة.'],
  ['/tasbeeh', 'السبحة', 'سبحة إلكترونية: عدّاد بلمسة واحدة للتسبيح والتحميد والتكبير والاستغفار.'],
  ['/radio', 'إذاعات القرآن الكريم', 'استمع إلى إذاعات القرآن الكريم بثًّا مباشرًا: إذاعة القرآن الكريم من القاهرة ومن السعودية، وإذاعة الشارقة، والزيتونة، والجزائر، وغيرها.'],
  ['/library', 'المكتبة المرئية', 'المكتبة المرئية في تراتيل: تلاوات ودروس وخطب مختارة.'],
  ['/werd', 'الورد والإنجازات', 'خطة لختم القرآن وخطة للحفظ، مع متابعة الورد اليومي وسلسلة الأيام والإنجازات.'],
];
for (const [path, title, description] of TOOLS) {
  add({ path, title, description, crumbs: [[title, path]], h1: title, body: `<p>${esc(description)}</p>` });
}
add({
  path: '/settings',
  title: 'الإعدادات',
  description: 'إعدادات تراتيل: المظهر والخط والقارئ والتنبيهات.',
  crumbs: [['الإعدادات', '/settings']],
  h1: 'الإعدادات',
  body: '',
  sitemap: false,
});

// Tafsir
const TAFSIRS = 'التفسير الميسر وتفسير السعدي والجلالين وابن كثير والتفسير الوسيط والبغوي والقرطبي والطبري والتحرير والتنوير';
add({
  path: '/tafsir',
  title: 'تفسير سورة الفاتحة',
  description: `تفسير القرآن الكريم آية آية من تسعة تفاسير: ${TAFSIRS}، مع نص السورة وتلاوتها ومعاني كلماتها.`,
  crumbs: [['التفسير', '/tafsir']],
  h1: 'تفسير القرآن الكريم',
  body: `<p>${esc(TAFSIRS)}.</p>${surahLinks((c) => `/tafsir/${c.id}`)}`,
});
for (const c of chapters) {
  const text = Array.from({ length: c.verses }, (_, i) => `<p>${esc(ayat.get(`${c.id}:${i + 1}`))} ﴿${ar(i + 1)}﴾</p>`).join('');
  const prev = c.id > 1 && link(`/tafsir/${c.id - 1}`, `تفسير سورة ${surahOf(c.id - 1).ar}`);
  const next = c.id < 114 && link(`/tafsir/${c.id + 1}`, `تفسير سورة ${surahOf(c.id + 1).ar}`);
  add({
    path: `/tafsir/${c.id}`,
    title: `تفسير سورة ${c.ar}`,
    description: `تفسير سورة ${c.ar} (${placeWord(c)}، آياتها ${ar(c.verses)}) آية آية: التفسير الميسر والسعدي وابن كثير والطبري والقرطبي وغيرها، مع نص السورة وتلاوتها ومعاني كلماتها.`,
    crumbs: [
      ['التفسير', '/tafsir'],
      [`سورة ${c.ar}`, `/tafsir/${c.id}`],
    ],
    h1: `تفسير سورة ${c.ar}`,
    body:
      `<p>سورة ${esc(c.ar)} ${placeWord(c)}، عدد آياتها ${ar(c.verses)}، وترتيبها في المصحف ${ar(c.id)}، ` +
      `وتبدأ في ${link(`/mushaf/${c.pages[0]}`, `الصفحة ${ar(c.pages[0])}`)} من المصحف.</p>${text}${list([prev, next].filter(Boolean))}`,
  });
}

// Azkar
const azkarCat = (cat, path, crumbs) => ({
  path,
  title: cat.title,
  description: `${cat.title} مكتوبة كاملة من الكتاب والسنة، مع عدد مرات كل ذكر وفضله: ${lead(strip(cat.items[0].text), 90)}`,
  crumbs,
  h1: cat.title,
  body: cat.items
    .map((it) => `${para(it.text)}${it.count > 1 ? `<p>(${times(it.count)})</p>` : ''}${it.virtue ? para(it.virtue) : ''}`)
    .join(''),
});
add(azkarCat(azkar[0], '/azkar', [['الأذكار', '/azkar']]));
for (const cat of azkar) {
  add(
    azkarCat(cat, `/azkar/${cat.id}`, [
      ['الأذكار', '/azkar'],
      [cat.title, `/azkar/${cat.id}`],
    ]),
  );
}
add({
  path: '/azkar/hisn',
  title: 'حصن المسلم',
  description: `«حصن المسلم من أذكار الكتاب والسنة» لسعيد بن علي بن وهف القحطاني: أذكار اليوم والليلة والصلاة والسفر والكرب والمرض وغيرها، مع تخريج كل ذكر.`,
  crumbs: [
    ['الأذكار', '/azkar'],
    ['حصن المسلم', '/azkar/hisn'],
  ],
  h1: 'حصن المسلم',
  body: hisn.groups.map((g) => `<h2>${esc(g.title)}</h2>${list(g.chapters.map((id) => link(`/azkar/hisn/${id}`, hisn.chapters[id].title)))}`).join(''),
});
for (const [id, ch] of Object.entries(hisn.chapters)) {
  add({
    path: `/azkar/hisn/${id}`,
    title: ch.title,
    description: `${ch.title} من كتاب «حصن المسلم» للقحطاني، مع تخريج كل ذكر: ${lead(strip(ch.items[0].t.replace(/[()]/g, '')), 90)}`,
    crumbs: [
      ['الأذكار', '/azkar'],
      ['حصن المسلم', '/azkar/hisn'],
      [ch.title, `/azkar/hisn/${id}`],
    ],
    h1: ch.title,
    body: ch.items.map((it) => `${para(it.t)}${it.s ? `<p><small>${esc(it.s)}</small></p>` : ''}`).join(''),
  });
}

// Asma
add({
  path: '/asma',
  title: 'أسماء الله الحسنى',
  description: 'أسماء الله الحسنى مع شرح موجز لكل اسم من كتاب «شأن الدعاء» للإمام أبي سليمان الخطابي.',
  crumbs: [['أسماء الله الحسنى', '/asma']],
  h1: 'أسماء الله الحسنى',
  body: asma.names.map((n) => `<h2>${esc(n.name)}</h2>${para(n.text)}`).join(''),
});

// Hadith
add({
  path: '/hadith',
  title: 'الأحاديث النبوية',
  description: `كتب الحديث النبوي: ${hadithBooks
    .slice(0, 8)
    .map((b) => b.name)
    .join('، ')} وغيرها، مع البحث في أحاديثها.`,
  crumbs: [['الأحاديث', '/hadith']],
  h1: 'الأحاديث النبوية',
  body: list(hadithBooks.map((b) => `${link(`/hadith/${b.slug}`, b.name)}، ${esc(b.compiler)}`)),
});
for (const b of hadithBooks) {
  const by = `${b.compiler}${b.died ? ` (ت ${ar(b.died)}هـ)` : ''}`;
  add({
    path: `/hadith/${b.slug}`,
    title: b.name,
    description: `${b.name}، ${by}: عدد أحاديثه ${ar(b.count)}. اقرأ أحاديثه وابحث فيها في تراتيل.`,
    crumbs: [
      ['الأحاديث', '/hadith'],
      [b.name, `/hadith/${b.slug}`],
    ],
    h1: b.name,
    body: `<p>${esc(by)}. عدد أحاديثه ${ar(b.count)}.</p>`,
  });
}

// Learn
add({
  path: '/learn',
  title: 'تعلّم القرآن',
  description:
    'تعلّم التجويد والقراءات بدروس مرئية مرتبة: شرح المقدمة الجزرية وتحفة الأطفال والمفيد في التجويد، والمصحف المعلّم، وأصول رواية ورش والدوري.',
  crumbs: [['تعلّم القرآن', '/learn']],
  h1: 'تعلّم القرآن',
  body: list(learn.courses.map((c) => `${link(`/learn/${c.key}`, c.title)}، ${esc(c.teacher)}`)),
});
for (const c of learn.courses) {
  add({
    path: `/learn/${c.key}`,
    title: c.title,
    description: `${c.title}، ${c.teacher}: دروس مرئية مرتبة تتابعها درسًا بعد درس${c.note ? `. ${lead(c.note, 90)}` : '.'}`,
    crumbs: [
      ['تعلّم القرآن', '/learn'],
      [c.title, `/learn/${c.key}`],
    ],
    h1: c.title,
    body: `<p>${esc(c.teacher)}</p>${c.note ? para(c.note) : ''}${list(c.episodes.map((e) => esc(e[1])))}`,
  });
}

// Seerah
const bookChapters = (b) => b.ix.parts.flatMap((p) => p.ch);
add({
  path: '/seerah',
  title: 'السيرة وقصص الأنبياء',
  description:
    'السيرة النبوية وقصص الأنبياء من كتب الحافظ ابن كثير: «قصص الأنبياء» من البداية والنهاية، و«الفصول في سيرة الرسول ﷺ»، مع شجرة الأنبياء ونسب النبي ﷺ.',
  crumbs: [['السيرة', '/seerah']],
  h1: 'السيرة وقصص الأنبياء',
  body:
    seerahBooks.map((b) => `<h2>${link(`/seerah/${b.id}`, b.ix.title)}</h2>${list(bookChapters(b).map((c) => link(`/seerah/${b.id}/${c.n}`, c.t)))}`).join('') +
    list([link('/seerah/tree', 'شجرة الأنبياء'), link('/seerah/tree/nasab', 'نسب النبي ﷺ')]),
});
for (const b of seerahBooks) {
  const chs = bookChapters(b);
  add({
    path: `/seerah/${b.id}`,
    title: b.id === 'qisas' ? 'السيرة وقصص الأنبياء' : b.tab,
    description: `«${b.ix.title}» للحافظ ابن كثير: ${lead(b.ix.note, 120)}`,
    crumbs: [
      ['السيرة', '/seerah'],
      [b.tab, `/seerah/${b.id}`],
    ],
    h1: b.ix.title,
    body: `${para(b.ix.note)}<p>${esc(b.ix.author)}</p>${list(chs.map((c) => link(`/seerah/${b.id}/${c.n}`, c.t)))}`,
  });
  chs.forEach((c, i) => {
    const ch = json(`public/data/seerah/${b.id}/${c.n}.json`);
    const text = ch.b.map((x) => (typeof x === 'string' ? para(x) : `<h2>${esc(x.h)}</h2>`)).join('');
    const firstText = ch.b.find((x) => typeof x === 'string') ?? '';
    const nav = [chs[i - 1] && link(`/seerah/${b.id}/${chs[i - 1].n}`, chs[i - 1].t), chs[i + 1] && link(`/seerah/${b.id}/${chs[i + 1].n}`, chs[i + 1].t)].filter(Boolean);
    add({
      path: `/seerah/${b.id}/${c.n}`,
      title: ch.t,
      description: `${ch.t}، من «${b.ix.title}» للحافظ ابن كثير: ${lead(firstText, 110)}`,
      crumbs: [
        ['السيرة', '/seerah'],
        [b.tab, `/seerah/${b.id}`],
        [ch.t, `/seerah/${b.id}/${c.n}`],
      ],
      h1: ch.t,
      body: `${text}${list(nav)}`,
    });
  });
}
const treeNames = (list_) => list_.map((p) => `${p.name}${p.hon ? ` ${p.hon}` : ''}`);
add({
  path: '/seerah/tree',
  title: 'شجرة الأنبياء',
  description: 'شجرة الأنبياء عليهم السلام من آدم عليه السلام: صلة كل نبي بمن قبله، مع ذكر المصدر من كتب ابن كثير.',
  crumbs: [
    ['السيرة', '/seerah'],
    ['شجرة الأنبياء', '/seerah/tree'],
  ],
  h1: 'شجرة الأنبياء',
  body: list(treeNames(trees.prophets.filter((p) => p.prophet)).map(esc)),
});
add({
  path: '/seerah/tree/nasab',
  title: 'نسب النبي ﷺ',
  description: 'نسب النبي محمد ﷺ إلى عدنان، ومن عدنان إلى إسماعيل عليه السلام، مع ذكر الخلاف فيما بعد عدنان ومصادره.',
  crumbs: [
    ['السيرة', '/seerah'],
    ['نسب النبي ﷺ', '/seerah/tree/nasab'],
  ],
  h1: 'نسب النبي ﷺ',
  body: list(treeNames(trees.nasab).map(esc)),
});

// Sahaba
const allSahaba = sahabaIndex.groups.flatMap((g) => g.list);
const women = new Set(sahabaIndex.groups.filter((g) => g.t === 'الصحابيات').flatMap((g) => g.list.map((e) => e.n)));
const isWoman = (e) => women.has(e.n) || / بنت |عنها/.test(e.h);
add({
  path: '/sahaba',
  title: 'سير الصحابة',
  description: `سير الصحابة رضي الله عنهم من كتاب «صفة الصفوة» لابن الجوزي: ${sahabaIndex.groups.map((g) => g.t).join('، ')}.`,
  crumbs: [['سير الصحابة', '/sahaba']],
  h1: 'سير الصحابة',
  body: sahabaIndex.groups.map((g) => `<h2>${esc(g.t)}</h2>${list(g.list.map((e) => link(`/sahaba/${e.n}`, e.name)))}`).join(''),
});
add({
  path: '/sahaba/videos',
  title: 'مرئيات سير الصحابة',
  description: `مرئيات سير الصحابة رضي الله عنهم: ${sahabaVideos.map((s) => `«${s.title}» (${s.teacher})`).join('، ')}.`,
  crumbs: [
    ['سير الصحابة', '/sahaba'],
    ['المرئيات', '/sahaba/videos'],
  ],
  h1: 'مرئيات سير الصحابة',
  body: sahabaVideos.map((s) => `<h2>${esc(s.title)}</h2><p>${esc(s.teacher)}</p>${list(s.episodes.map((e) => esc(e[1])))}`).join(''),
});
allSahaba.forEach((e, i) => {
  const entry = json(`public/data/sahaba/${e.n}.json`);
  const text = entry.b.map((x) => (typeof x === 'string' ? para(x) : `<h2>${esc(x.h)}</h2>`)).join('');
  const firstText = entry.b.find((x) => typeof x === 'string') ?? '';
  const nav = [allSahaba[i - 1] && link(`/sahaba/${allSahaba[i - 1].n}`, allSahaba[i - 1].name), allSahaba[i + 1] && link(`/sahaba/${allSahaba[i + 1].n}`, allSahaba[i + 1].name)].filter(Boolean);
  add({
    path: `/sahaba/${e.n}`,
    title: entry.name,
    description: `${entry.h}: ${isWoman(entry) ? 'سيرتها' : 'سيرته'} من «صفة الصفوة» لابن الجوزي. ${lead(firstText, 100)}`,
    crumbs: [
      ['سير الصحابة', '/sahaba'],
      [entry.name, `/sahaba/${e.n}`],
    ],
    h1: entry.h,
    body: `${text}${list(nav)}`,
  });
});

// ── HTML ─────────────────────────────────────────────────────────────────────
const template = readFileSync(join(DIST, 'index.html'), 'utf8');
const replaceOnce = (html, re, value, what) => {
  if (!re.test(html)) throw new Error(`build-seo: ${what} not found in dist/index.html`);
  return html.replace(re, value);
};
const RE = {
  title: /<title>[^<]*<\/title>/,
  description: /<meta\s+name="description"\s+content="[^"]*"\s*\/>/,
  ogUrl: /\s*<meta property="og:url" content="[^"]*" \/>/,
  canonical: /\s*<link rel="canonical" href="[^"]*" \/>/,
  ogTitle: /<meta property="og:title" content="[^"]*" \/>/,
  ogDescription: /<meta\s+property="og:description"\s+content="[^"]*"\s*\/>/,
  app: /<div id="app"><\/div>/,
  headEnd: /<\/head>/,
};

const ld = (data) => `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;
const WEBSITE = {
  '@context': 'https://schema.org',
  '@type': 'WebSite',
  name: 'تراتيل',
  alternateName: ['Taratil', 'تراتيل — المصحف والتلاوة والأذكار'],
  url: `${SITE}/`,
  inLanguage: 'ar',
  description: pages[0].description,
};

function render(page) {
  const url = page.path === '/' ? `${SITE}/` : `${SITE}${page.canonical ?? page.path}`;
  const title = tabTitle(page.title);
  const crumbs = [['تراتيل', '/'], ...page.crumbs];
  const breadcrumbLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: crumbs.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: `${SITE}${path}` })),
  };
  const crumbsNav =
    page.path === '/'
      ? ''
      : `<nav class="seo-crumbs" aria-label="مسار الصفحة">${crumbs.map(([name, path], i) => (i < crumbs.length - 1 ? link(path, name) : esc(name))).join(' › ')}</nav>`;
  const content = `<div class="seo-page">${crumbsNav}<h1>${esc(page.h1)}</h1><p class="seo-lead">${esc(page.description)}</p>${page.body}${sectionsNav}</div>`;

  let html = template;
  html = replaceOnce(html, RE.title, `<title>${esc(title)}</title>`, 'title');
  html = replaceOnce(html, RE.description, `<meta name="description" content="${esc(page.description)}" />`, 'description');
  html = replaceOnce(html, RE.ogUrl, `\n    <meta property="og:url" content="${url}" />`, 'og:url');
  html = replaceOnce(html, RE.canonical, `\n    <link rel="canonical" href="${url}" />`, 'canonical');
  html = replaceOnce(html, RE.ogTitle, `<meta property="og:title" content="${esc(title)}" />`, 'og:title');
  html = replaceOnce(html, RE.ogDescription, `<meta property="og:description" content="${esc(page.description)}" />`, 'og:description');
  html = replaceOnce(html, RE.headEnd, `${page.path === '/' ? ld(WEBSITE) : ld(breadcrumbLd)}\n  </head>`, '</head>');
  html = replaceOnce(html, RE.app, `<div id="app">${content}</div>`, '#app');
  return html;
}

/** The app with no page of its own: no canonical (the app sets it), the general title. */
function bare(noindex) {
  let html = template;
  html = replaceOnce(html, RE.ogUrl, '', 'og:url');
  html = replaceOnce(html, RE.canonical, '', 'canonical');
  if (noindex) html = replaceOnce(html, RE.headEnd, '<meta name="robots" content="noindex" />\n  </head>', '</head>');
  return html;
}

// Paths must be unique, or one page would overwrite another.
const seen = new Set();
for (const p of pages) {
  if (seen.has(p.path)) throw new Error(`build-seo: ${p.path} twice`);
  seen.add(p.path);
}

for (const page of pages) {
  const file = page.path === '/' ? join(DIST, 'index.html') : join(DIST, page.path.slice(1), 'index.html');
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, render(page));
}
// The personal pages exist for every visitor but say nothing to a search engine.
for (const p of ['listen/mine', 'tafsir/tasmee']) {
  mkdirSync(join(DIST, p), { recursive: true });
  writeFileSync(join(DIST, p, 'index.html'), bare(false));
}
writeFileSync(join(DIST, '404.html'), bare(true));

const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pages
  .filter((p) => p.sitemap)
  .map((p) => `  <url><loc>${SITE}${p.path === '/' ? '/' : p.path}</loc></url>`)
  .join('\n')}
</urlset>
`;
writeFileSync(join(DIST, 'sitemap.xml'), xml);
console.log(`build-seo: ${pages.length} pages, ${pages.filter((p) => p.sitemap).length} in the sitemap, plus the personal pages and 404.html`);
