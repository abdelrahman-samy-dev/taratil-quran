/**
 * Wide photographs for page banners (16:7 WebP at 800 and 1600 px wide).
 * All freely licensed on Wikimedia Commons; crops and resizes are ours and
 * keep the same licence. Credits are listed in Settings → «مصادر الصور».
 */

export type BannerKey =
  | 'nabawi'
  | 'kiswa'
  | 'azhar'
  | 'domes'
  | 'blue-quran'
  | 'cairo'
  | 'manuscript'
  | 'reading'
  | 'rahl';

export interface Banner {
  /** What the photo shows, in Arabic (used in the credits list). */
  alt: string;
  author: string;
  license: string;
  source: string;
}

export const BANNERS: Record<BannerKey, Banner> = {
  'nabawi': { alt: 'المسجد النبوي في المدينة المنورة', author: 'Wurzelgnohm', license: 'CC0', source: 'https://commons.wikimedia.org/wiki/File:MasjidNabawi.jpg' },
  'kiswa': { alt: 'كسوة الكعبة المشرفة وحزامها المذهّب', author: 'King Eliot', license: 'CC BY-SA 4.0', source: 'https://commons.wikimedia.org/wiki/File:Calligraphy_on_Cover_of_Kaba.jpg' },
  'azhar': { alt: 'مآذن الجامع الأزهر في القاهرة', author: 'R Prazeres', license: 'CC BY-SA 4.0', source: 'https://commons.wikimedia.org/wiki/File:Al-Azhar_Mosque_(R_Prazeres_2019)_DSCF4364.jpg' },
  'domes': { alt: 'قباب جامع محمد علي بقلعة القاهرة', author: 'Jorge Láscar from Melbourne, Australia', license: 'CC BY 2.0', source: 'https://commons.wikimedia.org/wiki/File:Central_dome_surrounded_by_half_domes_-_Mosque_of_Muhammad_Ali_(14799781132).jpg' },
  'blue-quran': { alt: 'ورقة من المصحف الأزرق بالخط الكوفي المذهّب', author: '', license: 'CC BY 2.5', source: 'https://commons.wikimedia.org/wiki/File:Folio_Blue_Quran_Met_2004.88.jpg' },
  'cairo': { alt: 'جامعا السلطان حسن والرفاعي في القاهرة', author: 'Mohammed Moussa', license: 'CC BY-SA 3.0', source: 'https://commons.wikimedia.org/wiki/File:Mosque-Madrassa_of_Sultan_Hassan_3.jpg' },
  'manuscript': { alt: 'مخطوطة برمنغهام، من أقدم مخطوطات المصحف', author: '', license: 'Public domain', source: 'https://commons.wikimedia.org/wiki/File:Birmingham_Quran_manuscript_full.jpg' },
  'reading': { alt: 'قرّاء يتلون القرآن في الجامع الأموي بدمشق', author: 'Erik Albers', license: 'CC0', source: 'https://commons.wikimedia.org/wiki/File:Men_reading_the_Koran_in_Umayyad_Mosque,_Damascus,_Syria.jpg' },
  'rahl': { alt: 'مصحف مخطوط على رحل خشبي', author: '', license: 'CC BY-SA 3.0', source: 'https://commons.wikimedia.org/wiki/File:Quran_rzabasi1.JPG' },
};

const BASE = import.meta.env.BASE_URL;

export function bannerSrc(key: BannerKey, width: 800 | 1600 = 800): string {
  return `${BASE}img/banners/${key}-${width}.webp`;
}

export function bannerSrcSet(key: BannerKey): string {
  return `${bannerSrc(key, 800)} 800w, ${bannerSrc(key, 1600)} 1600w`;
}
