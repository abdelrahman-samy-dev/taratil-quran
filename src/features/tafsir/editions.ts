import { fetchJSON } from '../../lib/net';
import { chapter } from '../../quran/data';

export interface Edition {
  /** alquran.cloud edition identifier, or our own id for a tafsir_api book. */
  id: string;
  /** Book slug in the tafsir_api dataset (quran.com texts), when not served by alquran.cloud. */
  slug?: string;
  name: string;
  /** Short label for the toolbar. */
  short: string;
  desc: string;
  /** Large per-ayah texts: render fewer ayat per batch. */
  long?: boolean;
  /** Language of the text when not Arabic (BCP 47), with its direction. */
  lang?: string;
  dir?: 'ltr' | 'rtl';
  /** A translation of the meanings (listed apart from the tafsir books). */
  translation?: boolean;
}

/**
 * Arabic tafsir editions. Most are served by alquran.cloud (all verified to respond).
 * Al-Sa'di, Ibn Kathir, al-Tabari and Ibn Ashur come from the tafsir_api dataset
 * (quran.com's texts) on jsDelivr. Ibn Ashur keeps the id `ar.miqbas` (saved choices
 * use it): alquran.cloud's edition of that name holds his text, mislabelled
 * «تنوير المقباس», with 153 ayat missing (all of al-Kahf); tafsir_api's has them all.
 */
export const EDITIONS: Edition[] = [
  { id: 'ar.muyassar', name: 'التفسير الميسر', short: 'الميسر', desc: 'مجمع الملك فهد · مختصر وواضح' },
  { id: 'ar.saddi', slug: 'ar-tafseer-al-saddi', name: 'تفسير السعدي', short: 'السعدي', desc: 'تيسير الكريم الرحمن · واضح ومتوسط' },
  { id: 'ar.jalalayn', name: 'تفسير الجلالين', short: 'الجلالين', desc: 'المحلي والسيوطي · موجز' },
  { id: 'ar.ibnkathir', slug: 'ar-tafsir-ibn-kathir', name: 'تفسير ابن كثير', short: 'ابن كثير', desc: 'تفسير القرآن العظيم · بالمأثور · مفصّل', long: true },
  { id: 'ar.waseet', name: 'التفسير الوسيط', short: 'الوسيط', desc: 'محمد سيد طنطاوي · مفصّل', long: true },
  { id: 'ar.baghawi', name: 'تفسير البغوي', short: 'البغوي', desc: 'معالم التنزيل · مفصّل', long: true },
  { id: 'ar.qurtubi', name: 'تفسير القرطبي', short: 'القرطبي', desc: 'الجامع لأحكام القرآن · مطوّل', long: true },
  { id: 'ar.tabari', slug: 'ar-tafsir-al-tabari', name: 'تفسير الطبري', short: 'الطبري', desc: 'جامع البيان · بالمأثور · مطوّل', long: true },
  { id: 'ar.miqbas', slug: 'ar-tafseer-tahrir-al-tanwir', name: 'التحرير والتنوير', short: 'ابن عاشور', desc: 'الطاهر ابن عاشور · مطوّل', long: true },
  ...translations([
    ['en.sahih', 'en', 'English', 'الإنجليزية', 'صحيح إنترناشونال'],
    ['en.mukhtasar', 'en', 'Mukhtasar', 'المختصر في التفسير (بالإنجليزية)', 'مركز تفسير للدراسات القرآنية', 'en-tafsir-al-mukhtasar'],
    ['en.ibnkathir', 'en', 'Ibn Kathir', 'تفسير ابن كثير (بالإنجليزية، مختصر)', 'مطوّل', 'en-tafisr-ibn-kathir'],
    ['fr.hamidullah', 'fr', 'Français', 'الفرنسية', 'محمد حميد الله'],
    ['ur.jalandhry', 'ur', 'اردو', 'الأردية', 'فتح محمد جالندهري'],
    ['id.indonesian', 'id', 'Indonesia', 'الإندونيسية', 'ترجمة معاني القرآن'],
    ['tr.diyanet', 'tr', 'Türkçe', 'التركية', 'رئاسة الشؤون الدينية'],
    ['ms.basmeih', 'ms', 'Melayu', 'الملايوية', 'عبد الله محمد بسميه'],
    ['bn.bengali', 'bn', 'বাংলা', 'البنغالية', 'محيي الدين خان'],
    ['hi.hindi', 'hi', 'हिन्दी', 'الهندية', 'سهيل فاروق خان وسيف الرحمن ندوي'],
    ['es.cortes', 'es', 'Español', 'الإسبانية', 'خوليو كورتيس'],
    ['de.aburida', 'de', 'Deutsch', 'الألمانية', 'أبو رضا محمد بن أحمد بن رسول'],
    ['ru.kuliev', 'ru', 'Русский', 'الروسية', 'إلمير قولييف'],
    ['it.piccardo', 'it', 'Italiano', 'الإيطالية', 'حمزة روبرتو بيكاردو'],
    ['pt.elhayek', 'pt', 'Português', 'البرتغالية', 'سمير الحايك'],
    ['zh.jian', 'zh', '中文', 'الصينية', 'ما جيان'],
    ['ha.gumi', 'ha', 'Hausa', 'الهوسا', 'أبو بكر محمود جومي'],
    ['sw.barwani', 'sw', 'Kiswahili', 'السواحلية', 'علي محسن البرواني'],
  ]),
];

/** Translations of the meanings: alquran.cloud editions, or tafsir_api books when a slug is given. */
function translations(list: [id: string, lang: string, short: string, name: string, desc: string, slug?: string][]): Edition[] {
  return list.map(([id, lang, short, name, desc, slug]) => ({
    id,
    slug,
    lang,
    dir: lang === 'ur' ? 'rtl' : 'ltr',
    short,
    name,
    desc,
    translation: true,
    long: slug === 'en-tafisr-ibn-kathir',
  }));
}

/** tafsir_api pinned to one commit, so the texts cannot change under the app. */
const TAFSIR_API = 'https://cdn.jsdelivr.net/gh/spa5k/tafsir_api@311a038bf532fa84566ca1bb2cdbeb210da3d5ed/tafsir';

type ApiBook = { ayah: number; text?: string }[];

/**
 * Cleans a tafsir_api text: drops the editors' manuscript notes «[[في أ: …]]» (Ibn Kathir)
 * and the "×" / "*" placeholders used where an ayah is explained together with its neighbour.
 */
export function cleanBookText(raw: string | undefined): string {
  const t = (raw ?? '')
    .replace(/\s*\[\[[^\]]*\]\]/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .trim();
  return /^[×*\s]*$/.test(t) ? '' : t;
}

/** tafsir_api repeats a passage on every ayah it explains together; keep it once, on the first. */
export function keepFirstOfRuns(texts: string[]): string[] {
  let last = '';
  return texts.map((t) => {
    if (t && t === last) return '';
    if (t) last = t;
    return t;
  });
}

export function resolveEdition(id: string | undefined): Edition {
  return EDITIONS.find((e) => e.id === id) ?? EDITIONS[0];
}

interface ApiSurah {
  data?: { ayahs?: { numberInSurah: number; text?: string }[] };
}

const LRU_SIZE = 6;
const cache = new Map<string, string[]>();

/**
 * Tafsir of a whole surah, index 0 = ayah 1. Kept in a small LRU instead of
 * fetchJSON's session memo: a single Qurtubi surah can be several MB.
 * Offline persistence is the service worker's job (api.alquran.cloud is cache-first).
 */
export async function loadTafsir(surah: number, edition: string): Promise<string[]> {
  const key = `${edition}/${surah}`;
  const hit = cache.get(key);
  if (hit) {
    cache.delete(key);
    cache.set(key, hit);
    return hit;
  }
  const slug = EDITIONS.find((e) => e.id === edition)?.slug;
  const out: string[] = [];
  if (slug) {
    const book = await fetchJSON<ApiBook>(`${TAFSIR_API}/${slug}/${surah}.json`, { memo: false, retries: 1, timeout: 60_000 });
    if (!Array.isArray(book) || !book.length) throw new Error('Unexpected tafsir response');
    for (const a of book) if (a.ayah > 0) out[a.ayah - 1] = cleanBookText(a.text);
    out.splice(0, out.length, ...keepFirstOfRuns(Array.from(out, (t) => t ?? '')));
  } else {
    const res = await fetchJSON<ApiSurah>(`https://api.alquran.cloud/v1/surah/${surah}/${edition}`, {
      memo: false,
      retries: 1,
      timeout: 45_000,
    });
    const ayahs = res?.data?.ayahs;
    if (!Array.isArray(ayahs) || !ayahs.length) throw new Error('Unexpected tafsir response');
    for (const a of ayahs) out[a.numberInSurah - 1] = (a.text ?? '').trim();
  }
  const count = chapter(surah).verses;
  out.length = Math.max(out.length, count);
  for (let i = 0; i < out.length; i++) out[i] ??= '';
  cache.set(key, out);
  if (cache.size > LRU_SIZE) cache.delete(cache.keys().next().value as string);
  return out;
}
