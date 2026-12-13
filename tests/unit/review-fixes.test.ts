/**
 * Fixes from the review of December 2026: hadith text clean-up, library titles,
 * search (mushaf spelling, words without «ال»), tasbeeh targets, the memorisation
 * day in the streak, dead radio stations, city results and the tab title.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanText } from '../../src/features/hadith/clean';
import { BOOKS } from '../../src/features/hadith/catalog';
import { bookCount } from '../../src/features/hadith/format';
import { shortTitle, VIDEOS } from '../../src/features/library/library-data';
import { normalizeArabic } from '../../src/lib/arabic';
import { buildIndex, highlight, normalizeWithMap, searchIndex, type Entry, type Row } from '../../src/features/search/engine';
import { DEFAULT_CONFIG, config, configure, count, flush } from '../../src/features/tasbeeh/tasbeeh-state';
import { log, setHifzDay, streak, today, todayLog } from '../../src/state/progress';
import { DEAD_STATIONS, fromApi } from '../../src/features/radio/stations';
import { searchCities } from '../../src/features/prayer/geo';
import { APP_TITLE, titleFor } from '../../src/lib/title';
import { dailyLoad } from '../../src/features/werd/HifzCard';
import { SCOPES } from '../../src/features/werd/hifz';
import searchRaw from '../../public/data/quran/search.json?raw';

describe('hadith text', () => {
  it('turns the source <br> into a line break and drops other tags', () => {
    expect(cleanText('الْقَلْبُ .<br>[رَوَاهُ الْبُخَارِيُّ]')).toBe('الْقَلْبُ .\n[رَوَاهُ الْبُخَارِيُّ]');
    expect(cleanText('أ <BR/> ب <b>ج</b>')).toBe('أ\nب ج');
  });

  it('drops footnote marks whose notes the source leaves out', () => {
    expect(cleanText('عَلَى إِثْرِ سَمَاءٍ (1) كَانَتْ')).toBe('عَلَى إِثْرِ سَمَاءٍ كَانَتْ');
    expect(cleanText('غَيْرِي(1)، تَرَكْتُهُ')).toBe('غَيْرِي، تَرَكْتُهُ');
  });

  it('drops direction marks and doubled spaces', () => {
    expect(cleanText('\u200fقال  رسول\u200e الله')).toBe('قال رسول الله');
  });

  it('says how many numbers of a book have no text in the source', () => {
    const muslim = BOOKS.find((b) => b.slug === 'muslim')!;
    expect(bookCount(muslim)).toBe('٧٥٦٣ حديثًا، منها ٢٠٣ بلا نص في المصدر');
    const nawawi = BOOKS.find((b) => b.slug === 'nawawi')!;
    expect(bookCount(nawawi)).toBe('٤٢ حديثًا');
  });
});

describe('library titles', () => {
  it('drops the English copy and quality tags, keeps the Arabic as published', () => {
    expect(shortTitle('سورة يوسف - القارئ عبدالباسط عبدالصمد | Surah Yusuf - Qari Abdulbasit Abdussamad | ᴴᴰ')).toBe(
      'سورة يوسف - القارئ عبدالباسط عبدالصمد',
    );
    expect(shortTitle('Surah Al-Baqarah Mishary Rashed Alafasy سورة البقرة 1422هـ 2001م الشيخ مشاري راشد العفاسي')).toBe(
      'سورة البقرة 1422هـ 2001م الشيخ مشاري راشد العفاسي',
    );
    expect(shortTitle('شرح كتاب التجويد المصور || الحلقة ( 1 ) || مقدمة في علم التجويد || د. أيمن سويد')).toBe(
      'شرح كتاب التجويد المصور · الحلقة ( 1 ) · مقدمة في علم التجويد · د. أيمن سويد',
    );
  });

  it('never empties a title, and no shown title is mostly Latin', () => {
    expect(shortTitle('Quran')).toBe('Quran');
    for (const v of VIDEOS) {
      expect(v.title.trim()).not.toBe('');
      const latin = (v.title.match(/[A-Za-z]/g) ?? []).length;
      const arabic = (v.title.match(/[\u0621-\u064A]/g) ?? []).length;
      expect(arabic).toBeGreaterThanOrEqual(latin);
    }
  });
});

describe('search', () => {
  let index: Entry[];
  beforeEach(async () => {
    index ??= await buildIndex(JSON.parse(searchRaw) as Row[], 0);
  });

  it('reads the mushaf spelling «ءا» as «آ»', () => {
    expect(normalizeArabic('ءَامَنُوا')).toBe(normalizeArabic('آمَنُوا'));
    expect(searchIndex(index, 'ءامنوا')!.exact.length).toBe(searchIndex(index, 'آمنوا')!.exact.length);
    expect(searchIndex(index, 'ءامنوا')!.exact.length).toBeGreaterThan(200);
    const { norm, map } = normalizeWithMap('ءَامَنُوا');
    expect(norm).toBe('امنوا');
    expect(map).toHaveLength(norm.length);
  });

  it('adds other forms of a word given with «ال»', () => {
    const r = searchIndex(index, 'الصبر')!;
    expect(r.exact.length).toBeGreaterThan(0);
    expect(r.stems).toEqual(['صبر']);
    expect(r.forms.length).toBeGreaterThan(30);
    for (const i of r.exact) expect(r.forms).not.toContain(i);
    // «الله» is not cut to «له».
    expect(searchIndex(index, 'الله')!.forms).toEqual([]);
  });

  it('highlights the forms through their stem', () => {
    const segs = highlight('وَٱصْبِرْ وَمَا صَبْرُكَ إِلَّا بِٱللَّهِ', ['صبر']);
    expect(segs.filter((s) => s.m).map((s) => s.t)).toEqual(['وَٱصْبِرْ', 'صَبْرُكَ']);
  });
});

describe('tasbeeh target', () => {
  beforeEach(() => {
    config.value = { ...DEFAULT_CONFIG, target: 33 };
    count.value = 0;
    flush();
  });

  it('keeps counting the session when only the target changes', () => {
    count.value = 12;
    expect(configure({ target: 100 })).toBeNull();
    expect(count.value).toBe(12);
    expect(config.value.target).toBe(100);
  });

  it('still starts a new session for another dhikr', () => {
    count.value = 12;
    const prev = configure({ preset: 'hamd' });
    expect(prev).toMatchObject({ count: 12 });
    expect(count.value).toBe(0);
  });
});

describe('memorisation in the streak', () => {
  beforeEach(() => {
    today.value = '2026-12-13';
    log.value = {};
  });

  it('a day with memorisation is an active day, and an undo takes it back', () => {
    log.value = { '2026-12-12': { pages: [1], azkar: [], listen: 0 } };
    expect(streak.value).toBe(1);
    setHifzDay(true);
    expect(todayLog.value.hifz).toBe(1);
    expect(streak.value).toBe(2);
    setHifzDay(false);
    expect(todayLog.value.hifz).toBeUndefined();
    expect(streak.value).toBe(1);
  });

  it('says what a full day of the plan weighs', () => {
    // Half a page new, five days of near review, two pages of far review: 5 pages.
    expect(dailyLoad(7.5, 30)).toBe(75);
  });

  it('names the two-juz scope plainly', () => {
    expect(SCOPES.find((s) => s.id === 'amma-tabarak')!.label).toBe('جزء عمّ وجزء تبارك');
  });
});

describe('radio', () => {
  it('leaves out the stations whose stream is gone', () => {
    const Q = 'https://backup.qurango.net/radio/';
    const list = fromApi([
      { id: 94, name: 'مفتاح السلطني', url: `${Q}muftah_alsaltany` },
      { id: 109084, name: 'نورين محمد صديق', url: `${Q}nourin_siddig` },
      { id: 79, name: 'مشاري العفاسي', url: `${Q}mishary_alafasi` },
    ]);
    expect(list.map((s) => s.id)).toEqual(['mp3q-79']);
    expect(DEAD_STATIONS.size).toBe(2);
  });
});

describe('city search', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('lists a place once, hamlets after places of unknown size', async () => {
    const place = (id: number, admin2: string, population?: number) => ({
      id,
      name: 'المنصورة',
      latitude: 14,
      longitude: 45,
      country: 'اليمن',
      country_code: 'YE',
      admin1: 'محافظة البيضاء',
      admin2,
      population,
    });
    const results = [
      place(1, 'أ', 3),
      place(2, 'ب', 44),
      place(3, 'ج', 12),
      { id: 4, name: 'المنصورة', latitude: 12.8, longitude: 45, country: 'اليمن', country_code: 'YE', admin1: 'عدن' },
      { id: 5, name: 'منصورة', latitude: 31, longitude: 31.4, country: 'مصر', country_code: 'EG', admin1: 'الدقهلية', population: 480000 },
    ];
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ results }), { headers: { 'content-type': 'application/json' } })),
    );
    const list = await searchCities('المنصورة');
    expect(list.map((r) => r.id)).toEqual([5, 4, 1]);
  });
});

describe('tab title', () => {
  it('names the page, or the app on the home page', () => {
    expect(titleFor('التفسير والتسميع')).toBe('التفسير والتسميع — تراتيل');
    expect(titleFor(null)).toBe(APP_TITLE);
  });
});
