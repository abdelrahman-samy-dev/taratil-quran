import { useSignal } from '@preact/signals';
import { useEffect, useMemo } from 'preact/hooks';
import { lastSession, playSurah, resumeLast, track } from '../../audio/player';
import { findRecitation, loadRecitations } from '../../audio/reciters';
import { arNum } from '../../lib/arabic';
import { shareText } from '../../lib/device';
import { countdown, gregorianDate, hijriDate } from '../../lib/format';
import { chapter, chapterAtPage, juzAtPage, parseKey, surahText } from '../../quran/data';
import { prefs } from '../../state/prefs';
import { lastRead, streak, todayLog, werdTarget } from '../../state/progress';
import { Khatam, StarLattice, StarRule } from '../../ui/art/Ornaments';
import { greetingFor, skyPhase, type SkyPhase } from '../../ui/art/sky';
import { Skyline, skyStyle } from '../../ui/art/Skyline';
import { Icon, type IconName } from '../../ui/Icon';
import { Ring } from '../../ui/kit';
import { timeParts } from '../prayer/calc';
import { migrateLegacyCity, nextPrayerNow, prayerLocation, calcSettings } from '../prayer/prayer-state';
import { startPrayerReminders } from '../prayer/reminders';
import { useNow } from '../prayer/useNow';
import { ayahOfTheDay } from './ayat';
import { AzkarWidget, HadithWidget } from './widgets';
import './home.css';

type Tone = 'lapis' | 'saffron' | 'vermilion' | 'ink';
const QUICK: { path: string; label: string; hint: string; icon: IconName; tone: Tone }[] = [
  { path: '/mushaf', label: 'المصحف', hint: '٦٠٤ صفحات', icon: 'book', tone: 'lapis' },
  { path: '/listen', label: 'الاستماع', hint: 'مئتا قارئ', icon: 'headphones', tone: 'saffron' },
  { path: '/tafsir', label: 'التفسير', hint: 'والتسميع', icon: 'scroll', tone: 'vermilion' },
  { path: '/azkar', label: 'الأذكار', hint: 'صباحًا ومساءً', icon: 'sun', tone: 'ink' },
  { path: '/prayer', label: 'المواقيت', hint: 'حسب مدينتك', icon: 'clock', tone: 'saffron' },
  { path: '/qibla', label: 'القبلة', hint: 'بالبوصلة', icon: 'compass', tone: 'vermilion' },
  { path: '/tasbeeh', label: 'السبحة', hint: 'عدّاد بلمسة', icon: 'beads', tone: 'ink' },
  { path: '/radio', label: 'الإذاعة', hint: 'بث مباشر', icon: 'radio', tone: 'lapis' },
];

function HomeHero() {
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
  const date = new Date(now);

  return (
    <section
      class={`home-hero sky-${phase}${phase === 'morning' || phase === 'noon' || phase === 'golden' ? ' on-light' : ''}`}
      style={skyStyle(phase)}
    >
      <div class="hero-copy">
        <p class="hero-greet hand">{greetingFor(phase)}</p>
        <h1 class="hero-date">{hijriDate(date, prefs.value.hijriAdjust).replace(/ (هـ)$/, '\u00a0$1')}</h1>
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
      </div>
      <Skyline phase={phase} />
      {streak.value > 0 && (
        <a href="/werd" class="streak-pill" title="أيام متتالية من القراءة أو الذكر">
          <Icon name="flame" size={16} />
          <span>{arNum(streak.value)}</span>
          <small>{streak.value === 1 ? 'يوم' : streak.value === 2 ? 'يومان' : streak.value <= 10 ? 'أيام' : 'يومًا'}</small>
        </a>
      )}
    </section>
  );
}

export default function HomePage() {
  const now = new Date();
  const page = lastRead.value.page || 1;
  const c = chapterAtPage(page);
  const read = todayLog.value.pages.length;
  const target = werdTarget.value;
  const key = ayahOfTheDay(now);
  const [s, a] = parseKey(key);
  const ayah = useSignal('');

  useEffect(() => {
    surahText(s)
      .then((d) => (ayah.value = d.v[a - 1] ?? ''))
      .catch(() => {});
    if (lastSession.value) void loadRecitations().catch(() => {});
  }, [key]);

  useEffect(() => {
    // When idle, fetch the reader and the last-read page so "افتح المصحف" opens instantly.
    const idle = (window.requestIdleCallback ?? ((cb: () => void) => setTimeout(cb, 1500))) as (cb: () => void) => number;
    idle(() => void import('../mushaf/PageView').then((m) => m.prefetchPage(lastRead.peek().page || 1)));
  }, []);

  const session = lastSession.value;
  const sessionRec = session ? findRecitation(session.recitation) : undefined;
  const werdDone = read >= target;

  return (
    <div class="home">
      <HomeHero />

      <div class="home-side">
        <section class="read-card">
          <StarLattice size={46} stroke="#d9a032" opacity={0.16} />
          <div class="read-text">
            <span class="read-kicker">تابع القراءة</span>
            <h2 class="read-title">سورة {c.ar}</h2>
            <p class="read-meta">
              صفحة {arNum(page)} · الجزء {arNum(juzAtPage(page))}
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
          سورة {chapter(s).ar} · الآية {arNum(a)}
        </p>
        <div class="home-ayah-actions">
          <button class="chip" onClick={() => playSurah(s, { ayah: a })}>
            <Icon name="headphones" size={14} /> استمع
          </button>
          <a class="chip" href={`/tafsir/${s}?a=${a}`}>
            <Icon name="scroll" size={14} /> التفسير
          </a>
          <button class="chip" onClick={() => shareText(`﴿${ayah.value}﴾ [${chapter(s).ar}: ${arNum(a)}]`)}>
            <Icon name="share" size={14} /> مشاركة
          </button>
        </div>
      </section>

      <HadithWidget />

      <section class="home-sections" aria-labelledby="home-sections-title">
        <h2 class="section-title" id="home-sections-title">
          الأقسام
        </h2>
        <nav class="quick-grid" aria-label="الوصول السريع">
          {QUICK.map((q) => (
            <a key={q.path} href={q.path} class={`quick-item tone-${q.tone}`}>
              <span class="quick-icon">
                <Icon name={q.icon} size={24} />
                <Khatam size={10} class="quick-star" />
              </span>
              <span class="quick-label">{q.label}</span>
              <small class="quick-hint">{q.hint}</small>
            </a>
          ))}
        </nav>
      </section>
    </div>
  );
}
