/**
 * تسميع over more than one surah (/tafsir/tasmee?r=…): the ayat of a range stay
 * hidden and are revealed in order, carrying on from one surah to the next.
 * Without a range it opens a short form to pick the surahs.
 */
import { useSignal } from '@preact/signals';
import { useCallback, useEffect, useMemo, useRef } from 'preact/hooks';
import { useLocation, useRoute } from 'preact-iso';
import { currentAyah, track } from '../../audio/player';
import { arNum } from '../../lib/arabic';
import { usePageTitle } from '../../lib/title';
import { persisted } from '../../lib/storage';
import { BASMALA, chapter, chapters, surahText, type SurahText } from '../../quran/data';
import { Icon } from '../../ui/Icon';
import { ErrorState, Progress, Skeleton } from '../../ui/kit';
import { HifzCard } from '../tafsir/AyahCards';
import { hintFirstWord, scrollToAyah } from '../tafsir/shared';
import { nextHidden } from '../tafsir/text';
import { countAyat, countSurahs } from '../werd/hifz';
import {
  ayahAt,
  formatRange,
  parseRange,
  partStarts,
  rangeTitle,
  rangeTotal,
  surahCount,
  surahRun,
  type Part,
} from './range';
import '../tafsir/tafsir.css';
import './tasmee.css';

/** The last تسميع, so a long one carries on after leaving the page. */
interface Saved {
  r: string;
  /** Revealed positions (1-based). */
  seen: number[];
  /** Last position revealed. */
  last: number;
}

const saved = persisted<Saved | null>('tasmee', null);

const BATCH = 40;

export default function TasmeePage() {
  const { query } = useRoute();
  const parts = useMemo(() => parseRange(query.r), [query.r]);
  if (!parts) return <TasmeeSetup bad={!!query.r} from={Number(query.from)} to={Number(query.to)} />;
  const r = formatRange(parts);
  return <TasmeeRange key={r} r={r} parts={parts} />;
}

/* ── Picking the surahs ──────────────────────────────────────────────────── */

const QUICK = [
  { label: 'جزء عمّ', first: 114, last: 78 },
  { label: 'جزء تبارك', first: 67, last: 77 },
] as const;

function TasmeeSetup({ bad, from, to }: { bad: boolean; from: number; to: number }) {
  usePageTitle('تسميع أكثر من سورة');
  const { route } = useLocation();
  const valid = (n: number) => Number.isInteger(n) && n >= 1 && n <= 114;
  const first = useSignal(valid(from) ? from : 114);
  const last = useSignal(valid(to) ? to : valid(from) ? (from < 114 ? from + 1 : from - 1) : 112);
  const parts = surahRun(first.value, last.value);
  const total = rangeTotal(parts);
  const resume = saved.value && parseRange(saved.value.r);
  const resumeTotal = resume ? rangeTotal(resume) : 0;
  const unfinished = resume && saved.value!.seen.length > 0 && saved.value!.seen.length < resumeTotal;

  useEffect(() => window.scrollTo(0, 0), []);

  const select = (label: string, value: number, set: (v: number) => void) => (
    <label class="tz-select">
      <span>{label}</span>
      <select class="input" value={value} onChange={(e) => set(Number(e.currentTarget.value))}>
        {chapters.map((c) => (
          <option key={c.id} value={c.id}>
            {arNum(c.id)}. {c.ar}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <div class="tf-page tz-page">
      <h1 class="sr-only">تسميع أكثر من سورة</h1>
      <section class="card tz-setup" aria-labelledby="tz-setup-title">
        <header class="tz-setup-head">
          <span class="tz-setup-icon" aria-hidden="true">
            <Icon name="eyeOff" size={20} />
          </span>
          <div>
            <h2 id="tz-setup-title">تسميع أكثر من سورة</h2>
            <p class="hint">تُخفى الآيات وتقرؤها من حفظك آية بعد آية، وتنتقل من السورة إلى التي تليها حتى آخر ما اخترت.</p>
          </div>
        </header>

        {bad && (
          <p class="tz-bad" role="alert">
            <Icon name="info" size={16} /> الرابط لا يحدد سورًا صحيحة، فاختر السور من جديد.
          </p>
        )}

        {unfinished && (
          <a class="tz-resume" href={`/tafsir/tasmee?r=${saved.value!.r}`}>
            <span class="tz-resume-kicker">تابع تسميعك</span>
            <span class="tz-resume-title">{rangeTitle(resume)}</span>
            <span class="tz-resume-meta">
              كشفت {arNum(saved.value!.seen.length)} من {arNum(resumeTotal)}
            </span>
            <Icon name="chevronLeft" size={20} />
          </a>
        )}

        <div class="tz-quick" role="group" aria-label="اختيار سريع">
          {QUICK.map((q) => (
            <button
              key={q.label}
              class={`chip${first.value === q.first && last.value === q.last ? ' active' : ''}`}
              aria-pressed={first.value === q.first && last.value === q.last}
              onClick={() => {
                first.value = q.first;
                last.value = q.last;
              }}
            >
              {q.label}
            </button>
          ))}
        </div>

        <div class="tz-pick">
          {select('أبدأ بسورة', first.value, (v) => (first.value = v))}
          {select('وأنتهي بسورة', last.value, (v) => (last.value = v))}
        </div>

        <p class="tz-preview">
          <Icon name="info" size={18} />
          <span>
            {countSurahs(parts.length)} · {countAyat(total)}
            {parts.length > 1 && (
              <>
                ، تبدأ بسورة {chapter(first.value).ar} وتنتهي بسورة {chapter(last.value).ar}
                {first.value > last.value ? '، من آخر المصحف إلى أوله' : ''}
              </>
            )}
            .
          </span>
        </p>

        <button class="btn btn-block" onClick={() => route(`/tafsir/tasmee?r=${formatRange(parts)}`)}>
          <Icon name="eyeOff" size={18} /> ابدأ التسميع
        </button>
      </section>
    </div>
  );
}

/* ── The range ───────────────────────────────────────────────────────────── */

function TasmeeRange({ r, parts }: { r: string; parts: Part[] }) {
  const title = rangeTitle(parts);
  usePageTitle(`تسميع: ${title}`);
  const total = rangeTotal(parts);
  const starts = useMemo(() => partStarts(parts), [parts]);
  const at = useCallback((pos: number) => ayahAt(parts, starts, pos), [parts, starts]);

  // Carry on from the last time, when it was this same range.
  const restored = useMemo(() => {
    const s = saved.peek();
    if (!s || s.r !== r) return null;
    const seen = s.seen.filter((n) => Number.isInteger(n) && n >= 1 && n <= total);
    return { seen: new Set(seen), last: Math.min(total, Math.max(0, s.last || 0)) };
  }, [r, total]);
  const resumeAt = restored && restored.seen.size < total ? restored.last : 0;
  const first = resumeAt ? Math.max(1, resumeAt - 2) : 1;

  const start = useSignal(first);
  const end = useSignal(Math.min(total, first + BATCH - 1));
  const revealed = useSignal<ReadonlySet<number>>(restored?.seen ?? new Set());
  const lastRevealed = useRef(restored ? restored.last : 0);
  const pending = useRef<{ n: number; block: ScrollLogicalPosition; smooth: boolean } | null>(
    resumeAt ? { n: resumeAt, block: 'center', smooth: false } : null,
  );
  const sentinel = useRef<HTMLDivElement>(null);

  const texts = useSignal<ReadonlyMap<number, SurahText>>(new Map());
  const failed = useSignal(false);
  const attempt = useSignal(0);

  useEffect(() => {
    if (!resumeAt) window.scrollTo(0, 0);
  }, []);

  const save = (seen: ReadonlySet<number>, last: number) => {
    saved.value = { r, seen: [...seen].sort((a, b) => a - b), last };
  };

  // Load the surahs the rendered window needs.
  useEffect(() => {
    const need = new Set<number>();
    for (let i = 0; i < parts.length; i++) {
      const from = starts[i];
      const to = from + parts[i].a2 - parts[i].a1;
      if (to >= start.value && from <= end.value) need.add(parts[i].s);
    }
    const missing = [...need].filter((s) => !texts.value.has(s));
    if (!missing.length) return;
    let live = true;
    failed.value = false;
    Promise.all(missing.map((s) => surahText(s)))
      .then((list) => {
        if (!live) return;
        const m = new Map(texts.value);
        for (const t of list) m.set(t.id, t);
        texts.value = m;
      })
      .catch(() => live && (failed.value = true));
    return () => {
      live = false;
    };
  }, [start.value, end.value, attempt.value]);

  // Grow the window when the sentinel nears the viewport. The sentinel is only
  // there once the window's surahs have loaded, so this runs again after each load.
  useEffect(() => {
    const el = sentinel.current;
    if (!el || end.value >= total) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) end.value = Math.min(total, end.value + BATCH);
      },
      { rootMargin: '0px 0px 1400px 0px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [end.value, texts.value, total]);

  // Scroll to a requested ayah once it is rendered.
  useEffect(() => {
    const p = pending.current;
    if (!p) return;
    const el = document.getElementById(`tz-${p.n}`);
    if (!el) return;
    pending.current = null;
    requestAnimationFrame(() => scrollToAyah(el, p.block === 'center', p.smooth));
  });

  const onToggle = useCallback((n: number) => {
    const s = new Set(revealed.value);
    if (s.has(n)) s.delete(n);
    else {
      s.add(n);
      lastRevealed.current = n;
    }
    revealed.value = s;
    save(s, lastRevealed.current);
  }, []);

  const showAt = (n: number, block: ScrollLogicalPosition) => {
    if (n < start.value) start.value = n;
    if (n > end.value) end.value = Math.min(total, n + 5);
    pending.current = { n, block, smooth: true };
  };

  const revealNext = () => {
    const n = nextHidden(total, revealed.value, lastRevealed.current);
    if (!n) return;
    const s = new Set(revealed.value).add(n);
    revealed.value = s;
    lastRevealed.current = n;
    save(s, n);
    showAt(n, 'center');
  };

  const hideAll = () => {
    revealed.value = new Set();
    lastRevealed.current = 0;
    save(revealed.value, 0);
    start.value = 1;
    end.value = Math.max(end.value, Math.min(total, BATCH));
    showAt(1, 'start');
  };

  // The text here is Hafs: follow only a recitation in Hafs.
  const t = track.value;
  const playingSurah = t?.kind === 'surah' && t.riwaya === 'hafs' ? t.surah : 0;
  const playingAyah = playingSurah ? currentAyah.value : 0;
  const count = revealed.value.size;
  const done = count >= total;

  // Rendered rows, stopping at the first surah still loading.
  const rows: preact.ComponentChildren[] = [];
  let waiting = false;
  for (let pos = start.value; pos <= Math.min(end.value, total); pos++) {
    const { i, s, a } = at(pos);
    const text = texts.value.get(s);
    if (!text) {
      waiting = true;
      break;
    }
    const p = parts[i];
    const c = chapter(s);
    if (a === p.a1 || pos === start.value) {
      rows.push(
        <header key={`h${pos}`} class="tz-surah">
          <h2 class="tz-surah-name display">سورة {c.ar}</h2>
          <span class="tz-surah-meta">
            {p.a1 === 1 && p.a2 === c.verses
              ? countAyat(c.verses)
              : p.a1 === p.a2
                ? `الآية ${arNum(p.a1)}`
                : `الآيات ${arNum(p.a1)}–${arNum(p.a2)}`}
          </span>
        </header>,
      );
      if (a === 1 && c.bismillah) {
        rows.push(
          <p key={`b${pos}`} class="tf-basmala quran-text" aria-label="بسم الله الرحمن الرحيم">
            {BASMALA}
          </p>,
        );
      }
    }
    rows.push(
      <HifzCard
        key={pos}
        at={pos}
        n={a}
        surahName={parts.length > 1 ? c.ar : undefined}
        verse={text.v[a - 1]}
        revealed={revealed.value.has(pos)}
        hint={hintFirstWord.value}
        onToggle={onToggle}
        playing={playingSurah === s && playingAyah === a}
        flash={false}
      />,
    );
  }

  const n = surahCount(parts);
  const setupHref = `/tafsir/tasmee?from=${parts[0].s}&to=${parts[parts.length - 1].s}`;

  return (
    <div class="tf-page tz-page">
      <h1 class="sr-only">تسميع: {title}</h1>
      <section class="tf-hero tz-hero" aria-label="نطاق التسميع">
        <span class="tf-kicker">تسميع</span>
        <p class="tz-title display">{title}</p>
        <span class="tf-meta">
          {n > 1 ? `${countSurahs(n)} · ` : ''}
          {countAyat(total)}
        </span>
        <a class="chip tz-change" href={setupHref}>
          <Icon name="list" size={16} /> اختر سورًا أخرى
        </a>
      </section>

      <div class="tf-bar">
        <div class="tf-hifz-row tz-row">
          <span class="tf-count" aria-live="polite">
            <strong>{arNum(count)}</strong>
            <span class="muted"> / {arNum(total)}</span>
            <span class="sr-only"> آية مكشوفة</span>
          </span>
          <Progress value={count} max={total} label="الآيات المكشوفة" />
          <button
            class={`chip tf-hint${hintFirstWord.value ? ' active' : ''}`}
            onClick={() => (hintFirstWord.value = !hintFirstWord.value)}
            aria-pressed={hintFirstWord.value}
            title="إظهار الكلمة الأولى من كل آية"
          >
            الكلمة الأولى
          </button>
          <button class="icon-btn tf-reset" onClick={hideAll} aria-label="إخفاء كل الآيات" title="ابدأ من جديد">
            <Icon name="refresh" size={18} />
          </button>
          <button class="btn tf-next" onClick={revealNext} disabled={done}>
            <Icon name="eye" size={18} />
            <span>أظهر التالية</span>
          </button>
        </div>
      </div>

      {count === 0 && (
        <p class="hint tf-hifz-help">
          اقرأ من حفظك، ثم اضغط على الآية لتتحقّق منها، أو استعمل «أظهر التالية». وإذا انتهت السورة انتقلت إلى التي بعدها.
        </p>
      )}
      {start.value > 1 && (
        <button
          class="btn btn-ghost btn-block tf-earlier"
          onClick={() => (start.value = Math.max(1, start.value - BATCH))}
        >
          <Icon name="chevronDown" size={18} class="flip" />
          عرض الآيات السابقة
        </button>
      )}

      <div class="tf-list hifz tz-list">{rows}</div>

      {waiting &&
        (failed.value ? (
          <ErrorState
            text="تعذّر تحميل آيات السورة. تحقّق من الاتصال ثم أعد المحاولة."
            onRetry={() => attempt.value++}
          />
        ) : (
          <div class="tf-list" aria-busy="true">
            {[0, 1].map((k) => (
              <div key={k} class="tf-ayah tf-ghost">
                <Skeleton lines={2} />
              </div>
            ))}
          </div>
        ))}

      {!waiting &&
        (end.value < total ? (
          <div ref={sentinel} class="tf-sentinel">
            <button class="btn btn-ghost" onClick={() => (end.value = Math.min(total, end.value + BATCH))}>
              عرض المزيد من الآيات
            </button>
          </div>
        ) : (
          <footer class="tf-end">
            {done && <p class="tf-done">أحسنت! أتممت تسميع {title}.</p>}
            {count > 0 && (
              <button class="btn btn-outline" onClick={hideAll}>
                <Icon name="refresh" size={18} /> ابدأ التسميع من جديد
              </button>
            )}
            <a class="btn btn-ghost" href={setupHref}>
              <Icon name="list" size={18} /> اختر سورًا أخرى
            </a>
          </footer>
        ))}
    </div>
  );
}
