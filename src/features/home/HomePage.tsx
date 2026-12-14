import { useSignal } from '@preact/signals';
import { useEffect, useMemo } from 'preact/hooks';
import { lastSession, playSurah, resumeLast, track } from '../../audio/player';
import { findRecitation, loadRecitations } from '../../audio/reciters';
import type { BannerKey } from '../../data/banners';
import { arNum } from '../../lib/arabic';
import { shareText } from '../../lib/device';
import { countdown, gregorianDate, hijriDate } from '../../lib/format';
import { chapter, juzAtPage, parseKey, surahText } from '../../quran/data';
import { chapterAtPage } from '../../quran/layout';
import { prefs } from '../../state/prefs';
import { lastRead, streak, todayLog, werdTarget } from '../../state/progress';
import { ArchLattice, Khatam, StarRule } from '../../ui/art/Ornaments';
import { GREETING, skyPhase, type SkyPhase } from '../../ui/art/sky';
import { Skyline, skyStyle } from '../../ui/art/Skyline';
import { SHELVES } from '../../audio/featured';
import { Timeline } from '../../audio/Timeline';
import { NAV, NAV_GROUPS } from '../../layout/nav';
import { Icon } from '../../ui/Icon';
import { BannerImage, Ring } from '../../ui/kit';
import { deviceTimeZone, timeParts } from '../prayer/calc';
import { migrateLegacyCity, nextPrayerNow, prayerLocation, calcSettings } from '../prayer/prayer-state';
import { startPrayerReminders } from '../prayer/reminders';
import { useNow } from '../prayer/useNow';
import { ayahOfTheDay } from './ayat';
import { OccasionCards, SeasonDecor } from './OccasionCards';
import { occasionsFor, seasonOf, type Season } from './occasions';
import { AzkarWidget, HadithWidget } from './widgets';
import './home.css';

const TONES = ['lapis', 'saffron', 'vermilion', 'ink'] as const;

/** Every section of the app, grouped as in the sidebar (home and settings left out). */
const SECTIONS = NAV_GROUPS.map((g) => ({
  ...g,
  items: NAV.filter((n) => n.group === g.id && n.path !== '/' && n.path !== '/settings'),
}));

/** Ayah of the day, with a short explanation from al-Muyassar so the card reads as a lesson. */
function HomeAyah() {
  const key = ayahOfTheDay(new Date());
  const [s, a] = parseKey(key);
  const ayah = useSignal('');
  const tafsir = useSignal('');

  useEffect(() => {
    surahText(s)
      .then((d) => (ayah.value = d.v[a - 1] ?? ''))
      .catch(() => {});
    const idle = (window.requestIdleCallback ?? ((cb: () => void) => setTimeout(cb, 1200))) as (cb: () => void) => number;
    idle(() =>
      void import('../tafsir/editions')
        .then((m) => m.loadTafsir(s, 'ar.muyassar'))
        .then((t) => (tafsir.value = t[a - 1] ?? ''))
        .catch(() => {}),
    );
  }, [key]);

  return (
    <section class="home-ayah" aria-labelledby="home-ayah-title">
      <header class="home-ayah-head">
        <StarRule />
        <h2 id="home-ayah-title">آية اليوم</h2>
        <StarRule />
      </header>
      <p class="quran-text home-ayah-text">
        {ayah.value ? (
          <>
            {ayah.value} <span class="ayah-num">{arNum(a)}</span>
          </>
        ) : (
          <span class="skeleton-line" style={{ display: 'block', height: '1.4em' }} />
        )}
      </p>
      <p class="home-ayah-ref">
        سورة {chapter(s).ar}، الآية {arNum(a)}
      </p>
      {tafsir.value && (
        <p class="home-ayah-tafsir">
          <span class="tag">التفسير الميسر</span> {tafsir.value}
        </p>
      )}
      <div class="home-ayah-actions">
        <button class="chip" onClick={() => playSurah(s, { ayah: a, riwaya: 'hafs' })}>
          <Icon name="headphones" size={14} /> استمع
        </button>
        <a class="chip" href={`/tafsir/${s}?a=${a}`}>
          <Icon name="scroll" size={14} /> التفسير كاملًا
        </a>
        <button class="chip" onClick={() => shareText(`﴿${ayah.value}﴾ [${chapter(s).ar}: ${arNum(a)}]`)}>
          <Icon name="share" size={14} /> مشاركة
        </button>
      </div>
    </section>
  );
}

/** Photo banners into the main sections. The first one is the large tile on wide screens. */
const HIGHLIGHTS: { href: string; banner: BannerKey; kicker?: string; title: string; sub: string }[] = [
  { href: '/learn', banner: 'rahl', kicker: 'جديد', title: 'تعلّم القرآن', sub: 'تجويد رواية حفص مع د. أيمن سويد، وأصول الروايات، والمتون' },
  { href: '/library', banner: 'reading', title: 'المكتبة المرئية', sub: 'تلاوات مصورة ودروس وبودكاست وخطب مختارة' },
  { href: '/listen', banner: 'azhar', title: 'دولة التلاوة المصرية', sub: 'رفعت والحصري والمنشاوي وعبد الباسط' },
  { href: '/azkar/ruqyah', banner: 'blue-quran', title: 'الرقية الشرعية', sub: 'آيات وأدعية الشفاء الثابتة' },
  { href: '/radio', banner: 'cairo', title: 'إذاعات القرآن', sub: 'بث مباشر على مدار الساعة' },
  { href: '/qibla', banner: 'kiswa', title: 'اتجاه القبلة', sub: 'بالبوصلة أو على الخريطة' },
];

function Highlights() {
  return (
    <section class="home-banners" aria-label="مختارات">
      {HIGHLIGHTS.map((h, i) => (
        <a key={h.href} class="hb" href={h.href}>
          <BannerImage name={h.banner} sizes={i === 0 ? '(min-width: 1024px) 420px, 84vw' : '(min-width: 1024px) 260px, 84vw'} />
          <span class="hb-text">
            {h.kicker && <span class="hb-kicker">{h.kicker}</span>}
            <span class="hb-title">{h.title}</span>
            <span class="hb-sub">{h.sub}</span>
          </span>
        </a>
      ))}
    </section>
  );
}

/** Today, or (in development only) the day given as ?date=YYYY-MM-DD, to preview occasions. */
function today(): Date {
  if (import.meta.env.DEV) {
    const d = new URLSearchParams(location.search).get('date');
    if (d && /^\d{4}-\d{2}-\d{2}$/.test(d)) return new Date(`${d}T12:00:00`);
  }
  return new Date();
}

function HomeHero({ season }: { season?: Season }) {
  const now = useNow(1000);
  const loc = prayerLocation.value;
  const settings = calcSettings.value;
  const minute = Math.floor(now / 60_000);

  useEffect(() => {
    void migrateLegacyCity();
    startPrayerReminders();
  }, []);

  const cached = useMemo(() => nextPrayerNow(new Date(now)), [minute, loc, settings]);
  const next = cached.time.getTime() <= now ? nextPrayerNow(new Date(now)) : cached;
  const left = Math.max(0, (next.time.getTime() - now) / 1000);
  const forced = import.meta.env.DEV ? (new URLSearchParams(location.search).get('sky') as SkyPhase | null) : null;
  const phase = forced ?? skyPhase(next.key, left / 60);
  const t = timeParts(next.time, loc.tz, prefs.value.hour12);
  // The place keeps another clock than this device (e.g. Berlin seen from Cairo): say so.
  const devT = timeParts(next.time, deviceTimeZone(), prefs.value.hour12);
  const mine = devT.time !== t.time || devT.period !== t.period ? devT : null;
  const date = new Date(now);

  return (
    <section
      class={`home-hero sky-${phase}${phase === 'morning' || phase === 'noon' || phase === 'golden' ? ' on-light' : ''}${season ? ' has-season' : ''}`}
      style={skyStyle(phase)}
    >
      {season && <SeasonDecor season={season} />}
      <div class="hero-copy">
        {/* The page's heading names the app; the date below is shown large but is not the heading. */}
        <h1 class="sr-only">تراتيل</h1>
        {/* The streak sits in the greeting's row, so a long greeting wraps instead of hiding it. */}
        <div class="hero-greet-row">
          <p class="hero-greet hand">{GREETING}</p>
          {streak.value > 0 && (
            <a href="/werd" class="streak-pill" title="أيام متتالية من القراءة أو الذكر">
              <Icon name="flame" size={16} />
              <span>{arNum(streak.value)}</span>
              <small>{streak.value === 1 ? 'يوم' : streak.value === 2 ? 'يومان' : streak.value <= 10 ? 'أيام' : 'يومًا'}</small>
            </a>
          )}
        </div>
        <p class="hero-date">{hijriDate(date, prefs.value.hijriAdjust).replace(/ (هـ)$/, '\u00a0$1')}</p>
        <p class="hero-sub">{gregorianDate(date)}</p>
        <a href="/prayer" class="hero-prayer">
          <span class="hero-prayer-name">
            <small>{next.tomorrow ? 'غدًا' : 'الصلاة القادمة'}</small>
            {next.label}
            <span class="hero-prayer-time">
              {t.time}
              {t.period && <small> {t.period}</small>}
            </span>
          </span>
          <span class="hero-prayer-left">
            <small>بعد</small>
            <span role="timer">{Number.isFinite(left) ? countdown(left) : '—'}</span>
          </span>
        </a>
        <p class="hero-place">
          <Icon name="mapPin" size={13} /> {loc.name}
        </p>
        {mine && (
          <p class="hero-place-tz">
            <span>بتوقيت {loc.name}</span>، <span>يوافق {mine.time} {mine.period} بتوقيت جهازك</span>
          </p>
        )}
      </div>
      <Skyline phase={phase} />
    </section>
  );
}

export default function HomePage() {
  const page = lastRead.value.page || 1;
  const c = chapterAtPage(page);
  const read = todayLog.value.pages.length;
  const target = werdTarget.value;
  useEffect(() => {
    if (lastSession.value) void loadRecitations().catch(() => {});
  }, []);

  useEffect(() => {
    // When idle, fetch the reader and the last-read page so "افتح المصحف" opens instantly.
    const idle = (window.requestIdleCallback ?? ((cb: () => void) => setTimeout(cb, 1500))) as (cb: () => void) => number;
    idle(() => void import('../mushaf/PageView').then((m) => m.prefetchPage(lastRead.peek().page || 1)));
  }, []);

  const session = lastSession.value;
  const sessionRec = session ? findRecitation(session.recitation) : undefined;
  const werdDone = read >= target;
  const hijriAdjust = prefs.value.hijriAdjust;
  const occasions = useMemo(() => occasionsFor(today(), hijriAdjust), [hijriAdjust]);

  return (
    <div class={`home${occasions.length ? ' has-occasions' : ''}`}>
      <HomeHero season={seasonOf(occasions)} />

      <div class="home-side">
        <section class="read-card">
          <ArchLattice scale={1.2} stroke="#d9a032" opacity={0.2} />
          <div class="read-text">
            <span class="read-kicker">تابع القراءة</span>
            <h2 class="read-title">سورة {c.ar}</h2>
            <p class="read-meta">
              صفحة {arNum(page)}، الجزء {arNum(juzAtPage(page))}
            </p>
            <div class="read-actions">
              <a class="btn btn-saffron" href={`/mushaf/${page}`}>
                <Icon name="book" size={18} /> افتح المصحف
              </a>
              <a class="btn btn-on-deep" href="/werd">
                وردي
              </a>
            </div>
          </div>
          <a href="/werd" class="read-ring" title={`ورد اليوم: ${arNum(read)} من ${arNum(target)} صفحات`}>
            <Ring value={read} max={target} size={104} stroke={8}>
              <span class="ring-num">
                {werdDone ? <Icon name="check" size={28} /> : read ? arNum(read) : <small class="ring-start">ابدأ</small>}
              </span>
            </Ring>
            <span class="read-ring-label">{werdDone ? 'أتممت ورد اليوم' : `ورد اليوم ${arNum(target)} صفحات`}</span>
          </a>
        </section>

        {session && !track.value && (
          <button class="home-card card resume" onClick={resumeLast}>
            <span class="home-card-icon tone-saffron">
              <Icon name="play" size={18} />
            </span>
            <span class="home-card-text">
              <span class="home-card-label">تابع الاستماع</span>
              <span class="home-card-title">سورة {chapter(session.surah).ar}</span>
              {sessionRec && <span class="home-card-sub">{sessionRec.name}</span>}
            </span>
            <Icon name="chevronLeft" size={20} />
          </button>
        )}

        <AzkarWidget />
      </div>

      <OccasionCards list={occasions} />

      <Highlights />

      <HomeAyah />

      <div class="home-reciters">
        <Timeline shelf={SHELVES[0]} compact />
        <a class="home-reciters-more" href="/listen">
          كل القرّاء والسور <Icon name="chevronLeft" size={16} />
        </a>
      </div>

      <HadithWidget />

      <section class="home-sections" aria-labelledby="home-sections-title">
        <h2 class="section-title" id="home-sections-title">
          أقسام تراتيل
        </h2>
        {SECTIONS.map((g, gi) => (
          <div key={g.id} class="quick-group">
            <h3 class="quick-group-title">{g.label}</h3>
            <nav class="quick-grid" aria-label={g.label}>
              {g.items.map((q, i) => (
                <a key={q.path} href={q.path} class={`quick-item tone-${TONES[(gi + i) % TONES.length]}`}>
                  <span class="quick-icon">
                    <Icon name={q.icon} size={24} />
                    <Khatam size={10} class="quick-star" />
                  </span>
                  <span class="quick-label">{q.short ?? q.label}</span>
                  {q.blurb && <small class="quick-hint">{q.blurb}</small>}
                </a>
              ))}
            </nav>
          </div>
        ))}
      </section>
    </div>
  );
}
