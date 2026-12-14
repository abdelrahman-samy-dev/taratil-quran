import type { IconName } from '../ui/Icon';

export type NavGroup = 'quran' | 'worship' | 'more';

export interface NavItem {
  path: string;
  label: string;
  /** The tab title when it says more than the label (what search results show). */
  title?: string;
  short?: string;
  icon: IconName;
  group: NavGroup;
  /** One line for the "all sections" sheet and the home grid. */
  blurb?: string;
  /** Shown in the mobile bottom bar. */
  primary?: boolean;
}

export const NAV_GROUPS: { id: NavGroup; label: string }[] = [
  { id: 'quran', label: 'القرآن' },
  { id: 'worship', label: 'العبادات' },
  { id: 'more', label: 'المكتبة' },
];

export const NAV: NavItem[] = [
  { path: '/', label: 'الرئيسية', icon: 'home', group: 'quran', primary: true },
  { path: '/mushaf', label: 'المصحف', icon: 'book', group: 'quran', primary: true, blurb: 'مصحف المدينة صفحة بصفحة' },
  {
    path: '/listen',
    label: 'الاستماع',
    title: 'الاستماع للقرآن الكريم',
    short: 'استماع',
    icon: 'headphones',
    group: 'quran',
    primary: true,
    blurb: 'أكثر من مئتي قارئ',
  },
  { path: '/tafsir', label: 'التفسير والتسميع', short: 'التفسير', icon: 'scroll', group: 'quran', blurb: 'التفسير ووضع الحفظ' },
  { path: '/learn', label: 'تعلّم القرآن', short: 'تعلّم', icon: 'award', group: 'quran', blurb: 'التجويد والروايات والمتون' },
  { path: '/search', label: 'البحث في القرآن', short: 'البحث', icon: 'search', group: 'quran', blurb: 'ابحث بكلمة من آية' },
  { path: '/azkar', label: 'الأذكار', short: 'أذكار', icon: 'sun', group: 'worship', primary: true, blurb: 'الصباح والمساء وغيرها' },
  { path: '/azkar/hisn', label: 'حصن المسلم', icon: 'fortress', group: 'worship', blurb: 'أذكار كل الأحوال' },
  {
    path: '/azkar/ruqyah',
    label: 'الرقية الشرعية',
    short: 'الرقية',
    icon: 'shield',
    group: 'worship',
    blurb: 'آيات وأدعية الشفاء',
  },
  { path: '/prayer', label: 'مواقيت الصلاة', short: 'المواقيت', icon: 'clock', group: 'worship', blurb: 'حسب مدينتك' },
  { path: '/qibla', label: 'اتجاه القبلة', short: 'القبلة', icon: 'compass', group: 'worship', blurb: 'بالبوصلة أو الخريطة' },
  { path: '/tasbeeh', label: 'السبحة', icon: 'beads', group: 'worship', blurb: 'عدّاد بلمسة' },
  {
    path: '/asma',
    label: 'أسماء الله الحسنى',
    short: 'الأسماء الحسنى',
    icon: 'feather',
    group: 'worship',
    blurb: 'بشرح موجز لكل اسم',
  },
  { path: '/werd', label: 'الورد والإنجازات', short: 'الورد', icon: 'target', group: 'worship', blurb: 'خطة الختمة وخطة الحفظ' },
  { path: '/radio', label: 'إذاعات القرآن', title: 'إذاعات القرآن الكريم', short: 'الإذاعة', icon: 'radio', group: 'more', blurb: 'بث مباشر' },
  { path: '/library', label: 'المكتبة المرئية', short: 'المرئيات', icon: 'play', group: 'more', blurb: 'تلاوات ودروس وخطب' },
  { path: '/hadith', label: 'الأحاديث', title: 'الأحاديث النبوية', icon: 'library', group: 'more', blurb: 'كتب السنة' },
  {
    path: '/seerah',
    label: 'السيرة وقصص الأنبياء',
    short: 'السيرة',
    icon: 'palm',
    group: 'more',
    blurb: 'من كتب ابن كثير',
  },
  {
    path: '/sahaba',
    label: 'سير الصحابة',
    short: 'الصحابة',
    icon: 'users',
    group: 'more',
    blurb: 'من صفة الصفوة لابن الجوزي',
  },
  { path: '/settings', label: 'الإعدادات', icon: 'settings', group: 'more' },
];

const matches = (path: string, current: string) =>
  path === '/' ? current === '/' : current === path || current.startsWith(`${path}/`);

/** Active when the route matches and no longer nav path (e.g. /azkar/ruqyah over /azkar) matches too. */
export function isActive(path: string, current: string): boolean {
  if (!matches(path, current)) return false;
  return !NAV.some((n) => n.path.length > path.length && n.path.startsWith(path) && matches(n.path, current));
}
