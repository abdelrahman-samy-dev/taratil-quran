/**
 * Occasions of the Hijri year and the week, worked out on the device from the
 * Umm al-Qura calendar (the same one the app shows, with the user's ±day
 * adjustment). Pure functions: no network, no notifications.
 */
import { arNum } from '../../lib/arabic';
import type { IconName } from '../../ui/Icon';

export interface HijriYMD {
  y: number;
  /** 1 = Muharram … 12 = Dhu al-Hijjah */
  m: number;
  d: number;
}

export const HIJRI_MONTHS = [
  'المحرم',
  'صفر',
  'ربيع الأول',
  'ربيع الآخر',
  'جمادى الأولى',
  'جمادى الآخرة',
  'رجب',
  'شعبان',
  'رمضان',
  'شوال',
  'ذو القعدة',
  'ذو الحجة',
];

/** The four sacred months (التوبة ٣٦). */
const SACRED = new Set([1, 7, 11, 12]);

const fmt = (() => {
  try {
    return new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'numeric', year: 'numeric' });
  } catch {
    return null;
  }
})();

const DAY = 86_400_000;

export function hijriParts(date: Date, adjustDays = 0): HijriYMD | null {
  if (!fmt) return null;
  const p: Record<string, number> = {};
  for (const part of fmt.formatToParts(new Date(date.getTime() + adjustDays * DAY))) {
    if (part.type === 'day' || part.type === 'month' || part.type === 'year') p[part.type] = Number.parseInt(part.value, 10);
  }
  return p.year && p.month && p.day ? { y: p.year, m: p.month, d: p.day } : null;
}

/** Whole days from `date` until the first day of Hijri month `month` (within ~two months), or null. */
function daysUntilMonth(date: Date, adjustDays: number, month: number): number | null {
  for (let i = 1; i <= 60; i++) {
    const h = hijriParts(new Date(date.getTime() + i * DAY), adjustDays);
    if (h && h.m === month && h.d === 1) return i;
  }
  return null;
}

export type Season = 'ramadan' | 'eid';

export interface OccasionLink {
  href: string;
  label: string;
  icon: IconName;
}

export interface Occasion {
  id: string;
  /** Small line above the title. */
  kicker: string;
  title: string;
  text: string;
  links: OccasionLink[];
  /** Decorations for the home hero while it lasts. */
  season?: Season;
  /** Lower = shown first. */
  rank: number;
}

const days = (n: number) => (n === 1 ? 'يوم واحد' : n === 2 ? 'يومان' : n <= 10 ? `${arNum(n)} أيام` : `${arNum(n)} يومًا`);

/** What today is, in order of importance (at most a few). */
export function occasionsFor(date: Date, adjustDays = 0): Occasion[] {
  const h = hijriParts(date, adjustDays);
  const out: Occasion[] = [];
  if (h) {
    const { d, m, y } = h;
    const month = HIJRI_MONTHS[m - 1];
    const kicker = `${arNum(d)} ${month} ${arNum(y)} هـ`;

    if (m === 9) {
      out.push({
        id: 'ramadan',
        kicker,
        title: 'رمضان مبارك',
        text:
          d >= 21
            ? `اليوم ${arNum(d)} من رمضان، وهي العشر الأواخر: اجتهد فيها بالقيام والقرآن والدعاء.`
            : `اليوم ${arNum(d)} من رمضان. اجعل لك وردًا من القرآن كل يوم حتى تختم.`,
        links: [
          { href: '/werd', label: 'خطة الختمة', icon: 'target' },
          { href: '/azkar/hisn/68', label: 'دعاء الإفطار', icon: 'moon' },
        ],
        season: 'ramadan',
        rank: 1,
      });
    } else if (m === 10 && d <= 3) {
      out.push({
        id: 'eid-fitr',
        kicker,
        title: 'عيد فطر مبارك',
        text: 'تقبّل الله منا ومنكم صالح الأعمال، وأعاده علينا وعليكم بالخير.',
        links: [{ href: '/tasbeeh', label: 'التكبير', icon: 'beads' }],
        season: 'eid',
        rank: 0,
      });
    } else if (m === 12 && d === 9) {
      out.push({
        id: 'arafah',
        kicker,
        title: 'يوم عرفة',
        text: 'خير الدعاء دعاء يوم عرفة، فأكثر فيه من الذكر والدعاء.',
        links: [
          { href: '/azkar/hisn/119', label: 'دعاء يوم عرفة', icon: 'hand' },
          { href: '/tasbeeh', label: 'السبحة', icon: 'beads' },
        ],
        rank: 0,
      });
    } else if (m === 12 && d >= 10 && d <= 13) {
      out.push({
        id: 'eid-adha',
        kicker,
        title: 'عيد أضحى مبارك',
        text: 'تقبّل الله منا ومنكم. وأيام التشريق أيام أكل وشرب وذكر لله.',
        links: [
          { href: '/tasbeeh', label: 'التكبير', icon: 'beads' },
          { href: '/azkar/hisn/127', label: 'ما يقال عند الذبح', icon: 'feather' },
        ],
        season: 'eid',
        rank: 0,
      });
    } else if (m === 12 && d <= 8) {
      out.push({
        id: 'dhulhijjah',
        kicker,
        title: 'العشر من ذي الحجة',
        text: `أيام فاضلة يُكثر فيها من التكبير والتهليل والتحميد، ويوم عرفة بعد ${days(9 - d)}.`,
        links: [{ href: '/tasbeeh', label: 'السبحة', icon: 'beads' }],
        rank: 1,
      });
    } else if (m === 1 && d === 1) {
      out.push({
        id: 'new-year',
        kicker,
        title: 'عام هجري جديد',
        text: `أهلًا بعام ${arNum(y)} هـ، جعله الله عام خير وبركة.`,
        links: [{ href: '/azkar/hisn/67', label: 'دعاء رؤية الهلال', icon: 'moon' }],
        rank: 2,
      });
    } else if (d <= 2) {
      out.push({
        id: 'month',
        kicker,
        title: `أهلًا بشهر ${month}`,
        text: SACRED.has(m) ? `${month} من الأشهر الحُرُم.` : 'هلّ هلال شهر جديد.',
        links: [{ href: '/azkar/hisn/67', label: 'دعاء رؤية الهلال', icon: 'moon' }],
        rank: 2,
      });
    }

    if (m === 8 && d >= 15) {
      const left = daysUntilMonth(date, adjustDays, 9);
      if (left) {
        out.push({
          id: 'ramadan-soon',
          kicker,
          title: left === 1 ? 'رمضان غدًا' : `رمضان بعد ${days(left)}`,
          text: 'استعدّ له بخطة ختمة تناسب وقتك.',
          links: [{ href: '/werd', label: 'خطة الختمة', icon: 'target' }],
          rank: 3,
        });
      }
    }
  }

  if (date.getDay() === 5) {
    out.push({
      id: 'friday',
      kicker: h ? `${arNum(h.d)} ${HIJRI_MONTHS[h.m - 1]}` : '',
      title: 'يوم الجمعة',
      text: 'اقرأ سورة الكهف، وأكثر من الصلاة على النبي ﷺ.',
      links: [{ href: '/mushaf/293', label: 'سورة الكهف', icon: 'book' }],
      rank: 4,
    });
  }

  return out.sort((a, b) => a.rank - b.rank).slice(0, 2);
}

/** Decorations for the hero, if a season is on. */
export function seasonOf(list: Occasion[]): Season | undefined {
  return list.find((o) => o.season)?.season;
}
