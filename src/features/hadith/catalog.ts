/**
 * The Arabic hadith books offered by hadith-api, with metadata the API does not
 * provide in Arabic, plus «رياض الصالحين», which ships with the app. Counts
 * follow each edition's own numbering (last hadith number); sizes were
 * measured from the served files (gzip / decoded).
 */
export interface BookInfo {
  slug: string;
  name: string;
  /** Short name used in source lines: «رواه البخاري». */
  short: string;
  compiler: string;
  /** Hijri year of the compiler's death. */
  died?: number;
  /** The book's last hadith number. */
  count: number;
  /** Numbers in 1…count with no text in the source (hadith-api@df57907, counted 2026-12-13). */
  missing?: number;
  /** Compressed transfer size in bytes (what the user downloads). */
  gzBytes: number;
  /** Decoded JSON size in bytes, used for the download progress bar. */
  rawBytes: number;
  group: 'six' | 'other';
  /** Second numbering carried in `arabicnumber` (Sahih Muslim). */
  altNumbering?: string;
  /** Text uses Persian forms of yeh/kaf that need converting. */
  persianLetters?: boolean;
  /** Shipped with the app instead of hadith-api: path of its JSON under /data/. */
  local?: string;
  /** Edition and licence, shown under the title (books not from hadith-api). */
  credit?: { edition: string; source: string; sourceUrl: string; license: string; licenseUrl: string };
}

export const BOOKS: BookInfo[] = [
  {
    slug: 'bukhari',
    name: 'صحيح البخاري',
    short: 'البخاري',
    compiler: 'الإمام محمد بن إسماعيل البخاري',
    died: 256,
    count: 7563,
    missing: 9,
    gzBytes: 1_480_928,
    rawBytes: 9_409_647,
    group: 'six',
  },
  {
    slug: 'muslim',
    name: 'صحيح مسلم',
    short: 'مسلم',
    compiler: 'الإمام مسلم بن الحجاج النيسابوري',
    died: 261,
    count: 7563,
    missing: 203,
    gzBytes: 1_133_110,
    rawBytes: 8_329_204,
    group: 'six',
    altNumbering: 'ترقيم محمد فؤاد عبد الباقي',
  },
  {
    slug: 'abudawud',
    name: 'سنن أبي داود',
    short: 'أبو داود',
    compiler: 'الإمام أبو داود سليمان بن الأشعث السجستاني',
    died: 275,
    count: 5274,
    missing: 2,
    gzBytes: 922_097,
    rawBytes: 6_623_115,
    group: 'six',
  },
  {
    slug: 'tirmidhi',
    name: 'جامع الترمذي',
    short: 'الترمذي',
    compiler: 'الإمام محمد بن عيسى الترمذي',
    died: 279,
    count: 3956,
    missing: 67,
    gzBytes: 881_907,
    rawBytes: 6_583_667,
    group: 'six',
  },
  {
    slug: 'nasai',
    name: 'سنن النسائي',
    short: 'النسائي',
    compiler: 'الإمام أحمد بن شعيب النسائي',
    died: 303,
    count: 5758,
    missing: 86,
    gzBytes: 763_502,
    rawBytes: 6_447_219,
    group: 'six',
  },
  {
    slug: 'ibnmajah',
    name: 'سنن ابن ماجه',
    short: 'ابن ماجه',
    compiler: 'الإمام محمد بن يزيد بن ماجه القزويني',
    died: 273,
    count: 4341,
    missing: 5,
    gzBytes: 637_824,
    rawBytes: 4_971_752,
    group: 'six',
  },
  {
    slug: 'malik',
    name: 'موطأ مالك',
    short: 'مالك',
    compiler: 'الإمام مالك بن أنس',
    died: 179,
    count: 1858,
    missing: 29,
    gzBytes: 298_589,
    rawBytes: 2_008_602,
    group: 'other',
  },
  {
    // scripts/build-riyad.mjs → public/data/riyad.json (al-Arnaʾūṭ's numbering).
    slug: 'riyad',
    name: 'رياض الصالحين',
    short: 'رياض الصالحين',
    compiler: 'الإمام النووي',
    died: 676,
    count: 1896,
    gzBytes: 268_184,
    rawBytes: 1_165_098,
    group: 'other',
    local: '/data/riyad.json',
    credit: {
      edition: 'بتحقيق شعيب الأرنؤوط، الطبعة الثالثة (١٤١٩هـ)',
      source: 'OpenITI',
      sourceUrl: 'https://zenodo.org/records/17767721',
      license: 'CC BY-NC-SA 4.0',
      licenseUrl: 'https://creativecommons.org/licenses/by-nc-sa/4.0/deed.ar',
    },
  },
  {
    slug: 'nawawi',
    name: 'الأربعون النووية',
    short: 'الأربعون النووية',
    compiler: 'الإمام يحيى بن شرف النووي',
    died: 676,
    count: 42,
    gzBytes: 9_913,
    rawBytes: 47_261,
    group: 'other',
  },
  {
    slug: 'qudsi',
    name: 'الأحاديث القدسية',
    short: 'الأحاديث القدسية',
    compiler: 'أربعون حديثًا قدسيًا مع تخريجها',
    count: 40,
    gzBytes: 10_626,
    rawBytes: 53_273,
    group: 'other',
  },
  {
    slug: 'dehlawi',
    name: 'الأربعون للدهلوي',
    short: 'الأربعون للدهلوي',
    compiler: 'الإمام شاه ولي الله الدهلوي',
    died: 1176,
    count: 40,
    gzBytes: 1_782,
    rawBytes: 7_183,
    group: 'other',
    persianLetters: true,
  },
];

export function bookBySlug(slug: string | undefined): BookInfo | undefined {
  return BOOKS.find((b) => b.slug === slug);
}

/**
 * Arabic titles of the kutub (sections). The API only has English titles, so
 * these are given for the two Sahihs, whose divisions (as numbered in the API)
 * are well established. Other books fall back to numbered labels.
 */
const BUKHARI = [
  '',
  'بدء الوحي',
  'الإيمان',
  'العلم',
  'الوضوء',
  'الغسل',
  'الحيض',
  'التيمم',
  'الصلاة',
  'مواقيت الصلاة',
  'الأذان',
  'الجمعة',
  'صلاة الخوف',
  'العيدين',
  'الوتر',
  'الاستسقاء',
  'الكسوف',
  'سجود القرآن',
  'تقصير الصلاة',
  'التهجد',
  'فضل الصلاة في مسجد مكة والمدينة',
  'العمل في الصلاة',
  'السهو',
  'الجنائز',
  'الزكاة',
  'الحج',
  'العمرة',
  'المحصر',
  'جزاء الصيد',
  'فضائل المدينة',
  'الصوم',
  'صلاة التراويح',
  'فضل ليلة القدر',
  'الاعتكاف',
  'البيوع',
  'السلم',
  'الشفعة',
  'الإجارة',
  'الحوالات',
  'الكفالة',
  'الوكالة',
  'المزارعة',
  'المساقاة',
  'الاستقراض وأداء الديون والحجر والتفليس',
  'الخصومات',
  'اللقطة',
  'المظالم والغصب',
  'الشركة',
  'الرهن',
  'العتق',
  'المكاتب',
  'الهبة وفضلها',
  'الشهادات',
  'الصلح',
  'الشروط',
  'الوصايا',
  'الجهاد والسير',
  'فرض الخمس',
  'الجزية والموادعة',
  'بدء الخلق',
  'أحاديث الأنبياء',
  'المناقب',
  'فضائل أصحاب النبي ﷺ',
  'مناقب الأنصار',
  'المغازي',
  'تفسير القرآن',
  'فضائل القرآن',
  'النكاح',
  'الطلاق',
  'النفقات',
  'الأطعمة',
  'العقيقة',
  'الذبائح والصيد',
  'الأضاحي',
  'الأشربة',
  'المرضى',
  'الطب',
  'اللباس',
  'الأدب',
  'الاستئذان',
  'الدعوات',
  'الرقاق',
  'القدر',
  'الأيمان والنذور',
  'كفارات الأيمان',
  'الفرائض',
  'الحدود',
  'الديات',
  'استتابة المرتدين والمعاندين وقتالهم',
  'الإكراه',
  'الحيل',
  'التعبير',
  'الفتن',
  'الأحكام',
  'التمني',
  'أخبار الآحاد',
  'الاعتصام بالكتاب والسنة',
  'التوحيد',
];

const MUSLIM = [
  'المقدمة',
  'الإيمان',
  'الطهارة',
  'الحيض',
  'الصلاة',
  'المساجد ومواضع الصلاة',
  'صلاة المسافرين وقصرها',
  'الجمعة',
  'صلاة العيدين',
  'صلاة الاستسقاء',
  'الكسوف',
  'الجنائز',
  'الزكاة',
  'الصيام',
  'الاعتكاف',
  'الحج',
  'النكاح',
  'الرضاع',
  'الطلاق',
  'اللعان',
  'العتق',
  'البيوع',
  'المساقاة',
  'الفرائض',
  'الهبات',
  'الوصية',
  'النذر',
  'الأيمان',
  'القسامة والمحاربين والقصاص والديات',
  'الحدود',
  'الأقضية',
  'اللقطة',
  'الجهاد والسير',
  'الإمارة',
  'الصيد والذبائح وما يؤكل من الحيوان',
  'الأضاحي',
  'الأشربة',
  'اللباس والزينة',
  'الآداب',
  'السلام',
  'الألفاظ من الأدب وغيرها',
  'الشعر',
  'الرؤيا',
  'الفضائل',
  'فضائل الصحابة',
  'البر والصلة والآداب',
  'القدر',
  'العلم',
  'الذكر والدعاء والتوبة والاستغفار',
  'الرقاق',
  'التوبة',
  'صفات المنافقين وأحكامهم',
  'صفة القيامة والجنة والنار',
  'الجنة وصفة نعيمها وأهلها',
  'الفتن وأشراط الساعة',
  'الزهد والرقائق',
  'التفسير',
];

const SECTION_NAMES: Record<string, string[]> = { bukhari: BUKHARI, muslim: MUSLIM };

/** «كتاب الإيمان», or null when no verified Arabic title exists. */
export function sectionTitle(slug: string, section: number): string | null {
  const name = SECTION_NAMES[slug]?.[section];
  if (!name) return null;
  return name === 'المقدمة' ? name : `كتاب ${name}`;
}
