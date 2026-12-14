#!/usr/bin/env node
/**
 * Builds src/data/learn.json — the «تعلّم» section: tajweed courses for Hafs, lessons on
 * the other narrations' usul, and recordings of the mutun, all embedded from YouTube.
 *
 *   node scripts/build-learn.mjs
 *
 * Every course is a playlist on its teacher's or institution's own channel (listed
 * below with the channel it was checked on). The script reads each playlist's page,
 * keeps the videos in order, and checks every video with YouTube's oEmbed endpoint:
 * a video that is private, deleted or does not allow embedding is dropped and
 * reported. Titles are YouTube's; the app shows them as they are.
 *
 * Rules (the owner's): trusted teachers and official channels only, lessons only
 * (no fatwa or Q&A playlists), no music, no political content.
 */
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'src', 'data', 'learn.json');

const SWAID = { teacher: 'د. أيمن رشدي سويد', channel: 'القناة الرسمية للدكتور أيمن سويد' };
const ARADI = { teacher: 'الشيخ عدنان العرضي', channel: 'مقرأة الملك خالد بالرياض' };
const HUSARY = { teacher: 'الشيخ محمود خليل الحصري', channel: 'قناة المجد للقرآن الكريم' };
const HAMED = { teacher: 'الشيخ علاء حامد', channel: 'القناة الرسمية للشيخ علاء حامد' };

/** group: tajweed = learning Hafs; riwayat = the other narrations. */
const COURSES = [
  {
    key: 'jazariyya-swaid',
    group: 'tajweed',
    title: 'شرح المقدمة الجزرية',
    ...SWAID,
    playlist: 'PLJi21Zen45zSkoXvMkb5mp70H7FSSnpEc',
    note: 'شرح منظومة ابن الجزري في التجويد بيتًا بيتًا، مع التطبيق على التلاوة.',
  },
  {
    key: 'musawwar-swaid',
    group: 'tajweed',
    title: 'شرح كتاب التجويد المصوّر',
    ...SWAID,
    playlist: 'PLJi21Zen45zQ-p3e38-Wb94LhDKIZ7sac',
    note: 'أحكام التجويد لرواية حفص من البداية، بالرسوم والأمثلة.',
  },
  {
    key: 'mufid-swaid',
    group: 'tajweed',
    title: 'شرح منظومة المفيد في التجويد',
    ...SWAID,
    playlist: 'PLJi21Zen45zQ1s5r8ANaBG98rpGXD0GRV',
    note: 'شرح منظومة «المفيد في التجويد» للطيبي.',
  },
  {
    key: 'tuhfa-azhar',
    group: 'tajweed',
    title: 'شرح متن تحفة الأطفال',
    teacher: 'الجامع الأزهر',
    channel: 'القناة الرسمية للجامع الأزهر',
    playlist: 'PL8S7WK9TPug7L4BJdu4IxeXXZ1sEPNrnR',
    note: 'البرنامج التجويدي لشرح متن تحفة الأطفال والغلمان للجمزوري.',
  },
  {
    key: 'tajweed-hamed',
    group: 'tajweed',
    title: 'تعلّم التجويد بطريقة عملية مبسّطة',
    ...HAMED,
    playlist: 'PL1i_D1Vw3d5PrPubon8D1z9Cl3Hl8jJsX',
    note: 'ستة لقاءات تقرّب التجويد إلى المبتدئ بطريقة عملية، ليقرأ القرآن كما أُنزل.',
  },
  {
    key: 'jazariyya-aradi',
    group: 'tajweed',
    title: 'شرح المقدمة الجزرية',
    ...ARADI,
    playlist: 'PLSY19X_iYpq6PfRB9sQPguLQidoaGF5k4',
    note: 'شرح ثانٍ للجزرية في مقرأة الملك خالد.',
  },
  {
    key: 'muallim-hafs',
    group: 'tajweed',
    title: 'المصحف المعلّم برواية حفص',
    ...HUSARY,
    playlist: 'PL7itay8SQqIrp1N0U9PZgPqK3-4l4ZITj',
    note: 'يقرأ الشيخ ويترك وقتًا يردّد فيه المتعلّم بعده.',
  },
  {
    key: 'warsh-aradi',
    group: 'riwayat',
    title: 'أصول رواية ورش',
    ...ARADI,
    playlist: 'PLSY19X_iYpq4dR1dh4QtOV9Z4Z5Ay7Jx1',
    note: 'مجالس في أصول رواية ورش عن نافع من طريق الأزرق.',
  },
  {
    key: 'duri-aradi',
    group: 'riwayat',
    title: 'أصول رواية الدوري',
    ...ARADI,
    playlist: 'PLSY19X_iYpq4OE8FybFdNZLHncHe7-9aM',
    note: 'دروس في أصول رواية الدوري عن أبي عمرو.',
  },
  {
    key: 'sabaa-aradi',
    group: 'riwayat',
    title: 'تطبيقات على القرّاء السبعة إفرادًا',
    ...ARADI,
    playlist: 'PLSY19X_iYpq6XKcbg_GPGIm6S5eAMf1SY',
    note: 'قراءة تطبيقية لكل قارئ من السبعة على حدة: نافع وابن كثير وأبي عمرو وابن عامر وعاصم وحمزة والكسائي.',
  },
  {
    key: 'muallim-warsh',
    group: 'riwayat',
    title: 'المصحف المعلّم برواية ورش',
    ...HUSARY,
    playlist: 'PL7itay8SQqIrbqWxQ0m1KrSqQ7N4xsh6k',
    note: 'يقرأ الشيخ برواية ورش ويترك وقتًا للترديد.',
  },
];

/** The mutun chanted by Dr. Ayman Swaid on his official channel (single videos). */
const MUTUN = [
  { key: 'jazariyya', title: 'المقدمة الجزرية', author: 'ابن الجزري', id: 'HO8s32ijyh0', note: 'في التجويد، وهي عمدة المبتدئ بعد التحفة.' },
  { key: 'mufid', title: 'المفيد في التجويد', author: 'الطيبي', id: 'tT465MQIg50', note: 'منظومة في أحكام التجويد.' },
  { key: 'shatibiyya', title: 'حرز الأماني (الشاطبية)', author: 'الشاطبي', id: 'qgfIt2dJzDs', note: 'في القراءات السبع.' },
  { key: 'durra', title: 'الدرة المضية', author: 'ابن الجزري', id: '6jL6TngxbWw', note: 'في القراءات الثلاث المتممة للعشر.' },
  { key: 'tayyiba', title: 'طيبة النشر', author: 'ابن الجزري', id: 'XIPKLT-Apmo', note: 'في القراءات العشر الكبرى.' },
];

/**
 * The topic of each lesson, cut from its YouTube title (which repeats the course and
 * the teacher every time). Each rule was checked against that course's titles; a
 * title it does not fit keeps the whole title.
 */
const tidy = (t) =>
  t
    .replace(/\s+/g, ' ')
    .replace(/[\s.,،|]+$/, '')
    .trim();
/**
 * «شرح منظومة الجزرية || الحلقة ( 19 ) باب صفات الحروف … || د. أيمن سويد», with one or two
 * bars between the parts: drop the course name, the teacher and «الحلقة (n)».
 */
const swaid = (t) =>
  t
    .split(/\|{1,2}/)
    .slice(1)
    .map((p) => p.replace(/الحلقة\s*(?:\([^)]*\)|\d+)/, '').replace(/^[\s\u0640ـ]+/, '').trim())
    .filter((p) => p && !p.includes('أيمن سويد'))
    .join(' ـ ');
const ORDINAL = [, 'الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس', 'السادس', 'السابع', 'الثامن', 'التاسع', 'العاشر'];
const LABEL = {
  'jazariyya-swaid': swaid,
  'musawwar-swaid': swaid,
  'mufid-swaid': swaid,
  // «المحاضرة الأولى | شرح برنامج التجويدي …»
  'tuhfa-azhar': (t) => t.split('|')[0],
  // «تعلم التجويد بطريقة عملية مبسطة ( 1 ) ❤️ _ دورة ( تعلم التجويد ) _ … _ م علاء حامد»:
  // the titles carry only the lesson's number, so the label is that number in words.
  'tajweed-hamed': (t) => {
    const n = Number(t.match(/مبسطة\s*\(\s*(\d+)\s*\)/)?.[1]);
    const word = ORDINAL[n];
    return word && `الدرس ${word}${/الدرس الأخير/.test(t) ? ' والأخير' : ''}`;
  },
  // «(1) مقدمة النظم [ الأبيات1-8 ] شرح المقدمة الجزرية. للشيخ …»
  'jazariyya-aradi': (t) => t.match(/^\(\s*\d+\s*\)\s*(.+?)\s*\.?\s*شرح المقدمة الجزرية/)?.[1],
  // «01 - المصحف المعلم - … - الجزء الأول»
  'muallim-hafs': (t) => t.split(' - ').pop(),
  // «أصول رواية ورش(1)|المقدمة وباب الإستعاذة والبسملة.فضيلة الشيخ …»
  'warsh-aradi': (t) => t.split('|')[1]?.split(/\.\s*(?:فضيلة|الشيخ)/)[0],
  // «(1) مقدمة - التعريف بالإمام والراوي| دورة أصول رواية الدوري …»
  'duri-aradi': (t) => t.split('|')[0].replace(/^\(\d+\)\s*/, ''),
  // «أصول رواية قالون | الشيخ عدنان العرضي - السبت …»
  'sabaa-aradi': (t) => t.split('|')[0],
  // «المصحف المعلم | الجزء الأول | برواية ورش عن نافع | …»
  'muallim-warsh': (t) => t.split('|')[1],
};
const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
/**
 * The channels write a tatweel (ـ) as a dash and use Latin digits. In the app's font a
 * lone tatweel shows as a dot, so: «ـ 2 ـ» becomes «(٢)», a lone tatweel becomes an en
 * dash, brackets lose their inner spaces, and digits become Arabic-Indic.
 */
const polish = (l) =>
  l
    .replace(/\s*ـ\s*(\d+)\s*ـ/g, ' ($1)')
    .replace(/(^|\s)ـ+(?=\s|$)/g, '$1–')
    .replace(/^[\s–]+|[\s–]+$/g, '')
    .replace(/\s*\.\s*(?=الأبيات|البيت)/g, '، ')
    .replace(/(\S)(الأبيات|البيت)/g, '$1 $2')
    .replace(/(الأبيات|البيت)(\[|\d)/g, '$1 $2')
    .replace(/([([])\s+/g, '$1')
    .replace(/\s+([)\]])/g, '$1')
    .replace(/(\d)\s*-\s*(\d)/g, '$1-$2')
    .replace(/([^\s([])\(/g, '$1 (')
    .replace(/\s+:\s+/g, ': ')
    .replace(/\s+/g, ' ')
    .replace(/\d/g, (d) => AR_DIGITS[d])
    .trim();
const labelOf = (key, title) => {
  const l = LABEL[key]?.(title);
  return polish(l && tidy(l).length > 2 ? tidy(l) : tidy(title));
};

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36';

async function playlist(id) {
  const res = await fetch(`https://www.youtube.com/playlist?list=${id}&hl=ar`, {
    headers: { 'User-Agent': UA, 'Accept-Language': 'ar,en;q=0.5', Cookie: 'CONSENT=YES+1' },
  });
  if (!res.ok) throw new Error(`playlist ${id}: HTTP ${res.status}`);
  const html = await res.text();
  const m = html.match(/var ytInitialData = (\{.*?\});<\/script>/s);
  if (!m) throw new Error(`playlist ${id}: no data`);
  const items = [];
  (function walk(o) {
    if (!o || typeof o !== 'object') return;
    if (o.playlistVideoRenderer) {
      const v = o.playlistVideoRenderer;
      items.push({ id: v.videoId, title: v.title?.runs?.map((r) => r.text).join('') ?? '', duration: v.lengthText?.simpleText ?? '' });
      return;
    }
    if (o.lockupViewModel) {
      const l = o.lockupViewModel;
      const s = JSON.stringify(l);
      items.push({
        id: l.contentId,
        title: l.metadata?.lockupMetadataViewModel?.title?.content ?? '',
        duration: s.match(/"text":"(\d{1,2}(?::\d{2}){1,2})"/)?.[1] ?? '',
      });
      return;
    }
    for (const k in o) walk(o[k]);
  })(JSON.parse(m[1]).contents);
  return items;
}

async function embeddable(id) {
  const res = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`, {
    headers: { 'User-Agent': UA },
  });
  return res.ok;
}

async function checkAll(list, conc = 6) {
  const ok = new Map();
  let i = 0;
  await Promise.all(
    Array.from({ length: conc }, async () => {
      while (i < list.length) {
        const id = list[i++];
        ok.set(id, await embeddable(id));
      }
    }),
  );
  return ok;
}

const courses = [];
for (const c of COURSES) {
  const items = await playlist(c.playlist);
  const seen = new Set();
  const unique = items.filter((v) => v.id && !seen.has(v.id) && seen.add(v.id));
  const ok = await checkAll(unique.map((v) => v.id));
  const dropped = unique.filter((v) => !ok.get(v.id));
  // [video id, short label, YouTube title, duration]
  const episodes = unique.filter((v) => ok.get(v.id)).map((v) => [v.id, labelOf(c.key, v.title), tidy(v.title), v.duration]);
  if (!episodes.length) throw new Error(`${c.key}: no playable videos`);
  const { playlist: pl, ...meta } = c;
  courses.push({ ...meta, playlist: pl, episodes });
  console.log(
    `✓ ${c.key}: ${episodes.length} lessons` +
      (items.length !== unique.length ? ` (${items.length - unique.length} repeated)` : '') +
      (dropped.length ? ` — dropped: ${dropped.map((v) => `${v.id} «${v.title}»`).join(', ')}` : ''),
  );
}

const mutunOk = await checkAll(MUTUN.map((m) => m.id));
for (const m of MUTUN) if (!mutunOk.get(m.id)) throw new Error(`matn ${m.key}: ${m.id} is not embeddable`);
console.log(`✓ mutun: ${MUTUN.length} recordings`);

writeFileSync(OUT, `${JSON.stringify({ courses, mutun: MUTUN }, null, 1)}\n`);
console.log(`→ ${OUT}`);
