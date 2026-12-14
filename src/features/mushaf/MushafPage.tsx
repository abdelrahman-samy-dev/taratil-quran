import { usePageTitle } from '../../lib/title';
import { useComputed, useSignal, useSignalEffect } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { useLocation, useRoute } from 'preact-iso';
import { changeRecitation, currentAyah, isPlaying, playSurah, toggle, track } from '../../audio/player';
import { loadRecitations, readerFor, recitationRiwaya, recitations } from '../../audio/reciters';
import { arNum } from '../../lib/arabic';
import { holdWakeLock } from '../../lib/device';
import { persisted } from '../../lib/storage';
import {
  chapter,
  juzAtPage,
  parseKey,
  RIWAYAT,
  riwayaEdition,
  riwayaIndex,
  riwayaName,
  riwayaPage,
  riwayaPageOf,
  riwayaShort,
  TOTAL_PAGES,
} from '../../quran/data';
import { chapterAtPage, edition, EDITION_HINT, EDITIONS, mushafPage, pageOf, quarterAtPage } from '../../quran/layout';
import { prefs, setPref } from '../../state/prefs';
import type { OtherRiwaya } from '../../quran/data';
import { bookmarks, dayLog, lastRead, markPageRead, werdTarget, todayLog } from '../../state/progress';
import { Icon } from '../../ui/Icon';
import { Segmented, Switch } from '../../ui/kit';
import { Sheet, sheetOpen } from '../../ui/Sheet';
import { toast } from '../../ui/toast';
import { AyahSheet } from './AyahSheet';
import { IndexSheet } from './IndexSheet';
import { PageView, prefetchPage } from './PageView';
import { TajweedLegend } from './TajweedLegend';
import './mushaf.css';

const followAudio = persisted('mushaf:follow', true);
const READ_AFTER_MS = 20_000;

const clampPage = (p: number) => Math.min(TOTAL_PAGES, Math.max(1, Math.round(p) || 1));

function useWide() {
  const wide = useSignal(typeof matchMedia !== 'undefined' && matchMedia('(min-width: 1100px)').matches);
  useEffect(() => {
    const mq = matchMedia('(min-width: 1100px)');
    const on = (e: MediaQueryListEvent) => (wide.value = e.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return wide;
}

/** The page fades a little as it is dragged away. */
function dragOpacity(dx: number, width: number): number {
  return 1 - Math.min(Math.abs(dx) / (width || 400), 1) * 0.35;
}

export default function MushafPage() {
  const { params, query } = useRoute();
  const { route } = useLocation();
  const initial = params.page ? clampPage(Number(params.page)) : lastRead.value.page || 1;
  const page = useSignal(initial);
  // The ayah to highlight: one opened by a link (always a Hafs key), or one tapped on the
  // page (a key in the narration on screen). Kept apart because the counts differ.
  const linked = useSignal<string | null>(query.k ?? null);
  const tapped = useSignal<string | null>(null);
  const riwaya = prefs.value.mushafRiwaya;
  const hafs = riwaya === 'hafs';
  const sheetKey = useSignal<string | null>(null);
  /** The tapped word's place in the ayah, for its meaning in the sheet. */
  const sheetWord = useSignal<number | null>(null);
  const sheetPage = useSignal(initial);
  const indexOpen = useSignal(false);
  const settingsOpen = useSignal(false);
  const chrome = useSignal(true);
  const dir = useSignal<'next' | 'prev' | null>(null);
  const wide = useWide();
  const spread = useComputed(() => wide.value && prefs.value.mushafSpread);
  const stage = useRef<HTMLDivElement>(null);

  // Pages on screen: in a spread the odd page sits on the right, like a printed mushaf.
  const shown = useComputed(() => {
    const p = page.value;
    if (!spread.value) return [p];
    const right = p % 2 === 1 ? p : p - 1;
    return right + 1 <= TOTAL_PAGES ? [right, right + 1] : [right];
  });

  // Deep link: /mushaf/12 or ?k=2:255
  useEffect(() => {
    if (params.page) page.value = clampPage(Number(params.page));
    if (query.k) {
      linked.value = query.k;
      tapped.value = null;
      // A link made while reading the other print may name the page next to it.
      const [s, a] = parseKey(query.k);
      if (hafs && s >= 1 && s <= 114 && a >= 1 && a <= chapter(s).verses) page.value = pageOf(s, a);
    }
  }, [params.page, query.k]);
  useEffect(() => {
    tapped.value = null;
  }, [riwaya]);

  // Keep the URL in sync through the router (replace), so its state and the address bar
  // never disagree. While a sheet owns the top history entry, wait until it closes.
  const syncUrl = () => {
    const url = `/mushaf/${page.peek()}`;
    if (!sheetOpen() && location.pathname !== url) route(url, true);
  };
  useEffect(() => {
    window.addEventListener('sheetsclosed', syncUrl);
    return () => window.removeEventListener('sheetsclosed', syncUrl);
  }, []);

  // Keep the URL, last-read position and neighbours in sync with the page.
  useSignalEffect(() => {
    const p = page.value;
    syncUrl();
    const t = setTimeout(() => (lastRead.value = { page: p, at: Date.now() }), 1500);
    const step = spread.value ? 2 : 1;
    const idle = (window.requestIdleCallback ?? ((cb: () => void) => setTimeout(cb, 300))) as (cb: () => void) => number;
    idle(() => {
      prefetchPage(p + step);
      prefetchPage(p + step + 1);
      prefetchPage(p - step);
    });
    return () => clearTimeout(t);
  });

  // A page counts as read after staying on it for a while (only while the tab is visible).
  useSignalEffect(() => {
    const pages = shown.value;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const arm = () => {
      clearTimeout(timer);
      if (document.visibilityState !== 'visible') return;
      timer = setTimeout(() => {
        const before = dayLog().pages.length;
        pages.forEach(markPageRead);
        const after = dayLog().pages.length;
        const target = werdTarget.value;
        if (before < target && after >= target) toast('أتممت وردك اليوم، تقبّل الله منك');
      }, READ_AFTER_MS);
    };
    arm();
    document.addEventListener('visibilitychange', arm);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', arm);
    };
  });

  // Screen stays on while reading; immersive chrome on phones.
  useSignalEffect(() => {
    if (prefs.value.keepAwake) return holdWakeLock();
  });
  useEffect(() => {
    const idle = (window.requestIdleCallback ?? ((cb: () => void) => setTimeout(cb, 1200))) as (cb: () => void) => number;
    idle(() => void loadRecitations().catch(() => {}));
  }, []);
  useEffect(() => () => document.documentElement.classList.remove('reading-focus'), []);
  useSignalEffect(() => {
    document.documentElement.classList.toggle('reading-focus', !chrome.value);
  });

  // Follow the recitation: highlight the ayah being recited and turn pages with it, when
  // the recording is in the narration on screen (verse numbers are in its count).
  const playingKey = useSignal<string | null>(null);
  const versePages = useSignal<{ surah: number; riwaya: string; ed: string; p: number[] } | null>(null);
  useSignalEffect(() => {
    const t = track.value;
    if (t?.kind !== 'surah' || !t.riwaya) {
      playingKey.value = null;
      return;
    }
    const { surah, riwaya: r } = t;
    const ed = edition.value;
    const vp = versePages.value;
    if (vp?.surah === surah && vp.riwaya === r && vp.ed === ed) return;
    const pages =
      r === 'hafs'
        ? Promise.resolve(Array.from({ length: chapter(surah).verses }, (_, i) => pageOf(surah, i + 1, ed)))
        : riwayaIndex(r).then((ix) => Array.from({ length: ix.c[surah - 1] }, (_, i) => riwayaPageOf(ix, surah, i + 1)));
    pages.then((p) => (versePages.value = { surah, riwaya: r, ed, p })).catch(() => {});
  });
  useSignalEffect(() => {
    const t = track.value;
    const a = currentAyah.value;
    // A recording in another narration numbers verses differently: no follow then.
    if (t?.kind !== 'surah' || !a || t.riwaya !== prefs.value.mushafRiwaya) {
      playingKey.value = null;
      return;
    }
    playingKey.value = `${t.surah}:${a}`;
    const vp = versePages.value;
    if (followAudio.value && isPlaying.value && vp?.surah === t.surah && vp.riwaya === t.riwaya) {
      const target = vp.p[a - 1];
      if (target && !shown.peek().includes(target)) {
        dir.value = target > page.peek() ? 'next' : 'prev';
        page.value = target;
      }
    }
  });

  const go = (p: number, key?: string) => {
    const target = clampPage(p);
    if (target === page.value && !key) return;
    dir.value = target > page.value ? 'next' : 'prev';
    page.value = target;
    linked.value = key ?? null;
    tapped.value = null;
  };
  const step = () => (spread.value ? 2 : 1);

  // Page turn: the page(s) on screen keep sliding the way they were going (in an RTL
  // mushaf the next page arrives from the left, so the old one leaves to the right),
  // then the new page slides in (CSS .turn-next / .turn-prev).
  const turning = useRef<{ anim: Animation; target: number } | null>(null);
  /** Lands a turn that is still sliding out; true if there was one. */
  const flushTurn = () => {
    const t = turning.current;
    if (!t) return false;
    turning.current = null;
    t.anim.onfinish = null;
    go(t.target);
    requestAnimationFrame(() => t.anim.cancel());
    return true;
  };
  const turn = (target: number, fromDx = 0) => {
    const el = stage.current;
    if (!el || typeof el.animate !== 'function' || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      if (el) el.style.transform = '';
      go(target);
      return;
    }
    const way = target > page.value ? 1 : -1;
    const w = el.getBoundingClientRect().width || 400;
    const anim = el.animate(
      [
        { transform: `translateX(${fromDx}px)`, opacity: dragOpacity(fromDx, w) },
        // Always travel on from where the finger let go.
        { transform: `translateX(${way * (Math.abs(fromDx) + w * 0.35)}px)`, opacity: 0 },
      ],
      { duration: fromDx ? 150 : 120, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'forwards' },
    );
    el.style.transform = '';
    el.style.opacity = '';
    turning.current = { anim, target };
    anim.onfinish = () => void flushTurn();
  };
  const next = (fromDx = 0) => {
    const busy = flushTurn();
    const last = shown.value[shown.value.length - 1];
    if (last >= TOTAL_PAGES) return;
    if (busy) go(last + 1);
    else turn(last + 1, fromDx);
  };
  const prev = (fromDx = 0) => {
    const busy = flushTurn();
    const first = shown.value[0];
    if (first <= 1) return;
    if (busy) go(first - step());
    else turn(first - step(), fromDx);
  };

  // Keyboard: in an RTL mushaf the next page is to the left.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (document.documentElement.classList.contains('modal-open')) return;
      if ((e.target as HTMLElement).closest('input,textarea,select')) return;
      if (e.key === 'ArrowLeft' || e.key === 'PageDown') {
        e.preventDefault();
        next();
      } else if (e.key === 'ArrowRight' || e.key === 'PageUp') {
        e.preventDefault();
        prev();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Swipe: drag right → next page (RTL), drag left → previous. The page follows the
  // finger 1:1; a long drag or a quick flick turns it, anything else springs back.
  const drag = useRef<{
    x: number;
    y: number;
    dx: number;
    active: boolean;
    moved: boolean;
    /** Smoothed horizontal speed, px/ms. */
    v: number;
    t: number;
  } | null>(null);
  const onPointerDown = (e: PointerEvent) => {
    if (e.pointerType === 'mouse') return;
    drag.current = { x: e.clientX, y: e.clientY, dx: 0, active: false, moved: false, v: 0, t: e.timeStamp };
  };
  const onPointerMove = (e: PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (!d.active && Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.4) d.active = true;
    if (Math.abs(dx) > 8 || Math.abs(dy) > 8) d.moved = true;
    if (d.active && stage.current) {
      const dt = Math.max(1, e.timeStamp - d.t);
      d.v = d.v * 0.6 + ((dx - d.dx) / dt) * 0.4;
      d.t = e.timeStamp;
      d.dx = dx;
      const atEdge = (dx > 0 && shown.value[shown.value.length - 1] >= TOTAL_PAGES) || (dx < 0 && shown.value[0] <= 1);
      const x = atEdge ? dx * 0.25 : dx;
      stage.current.style.transform = `translateX(${x}px)`;
      stage.current.style.opacity = String(dragOpacity(x, stage.current.offsetWidth));
    }
  };
  const lastSwipe = useRef(0);
  const onPointerUp = () => {
    const d = drag.current;
    drag.current = null;
    if (!d || !stage.current) return;
    if (d.moved) lastSwipe.current = Date.now();
    if (!d.active) return;
    const el = stage.current;
    const flick = Math.abs(d.v) > 0.35 && Math.abs(d.dx) > 30 && Math.sign(d.v) === Math.sign(d.dx);
    const canTurn = d.dx > 0 ? shown.value[shown.value.length - 1] < TOTAL_PAGES : shown.value[0] > 1;
    if ((Math.abs(d.dx) > 70 || flick) && canTurn) {
      if (d.dx > 0) next(d.dx);
      else prev(d.dx);
      return;
    }
    // Spring back to rest.
    const x = el.style.transform;
    el.style.transform = '';
    el.style.opacity = '';
    if (x && typeof el.animate === 'function') {
      el.animate([{ transform: x, opacity: dragOpacity(d.dx, el.offsetWidth) }, { transform: 'translateX(0)', opacity: 1 }], {
        duration: 220,
        easing: 'cubic-bezier(0.23, 1, 0.32, 1)',
      });
    }
  };
  const swallowClick = (e: MouseEvent) => {
    // A swipe must not count as a tap on an ayah.
    if (drag.current?.moved || Date.now() - lastSwipe.current < 400) e.stopPropagation();
  };

  const onAyah = (key: string, p: number, word?: number) => {
    tapped.value = key;
    sheetWord.value = word ?? null;
    linked.value = null;
    sheetPage.value = p;
    sheetKey.value = key;
    if (p !== page.value && !shown.value.includes(p)) page.value = p;
  };

  const first = shown.value[0];
  const c = chapterAtPage(first);
  // The tab names the page in the address (on a two-page spread that may be the left one).
  const here = shown.value.includes(page.value) ? page.value : first;
  const heading = `سورة ${chapterAtPage(here).ar}، صفحة ${arNum(here)}`;
  usePageTitle(heading);
  const juz = juzAtPage(first);
  const quarter = quarterAtPage(first);
  const hizbLabel = !hafs
    ? `رواية ${riwayaShort(riwaya)}`
    : quarter
    ? `الحزب ${arNum(quarter.hizb)}${quarter.rub % 4 === 2 ? '، ربع' : quarter.rub % 4 === 3 ? '، نصف' : quarter.rub % 4 === 0 ? '، ثلاثة أرباع' : ''}`
    : '';
  const pageMarked = bookmarks.value.some((b) => !b.key && shown.value.includes(b.page));
  const readToday = todayLog.value.pages.length;
  const target = werdTarget.value;

  const togglePageMark = () => {
    if (pageMarked) {
      bookmarks.value = bookmarks.value.filter((b) => b.key || !shown.value.includes(b.page));
      toast('أُزيلت علامة الصفحة');
    } else {
      bookmarks.value = [{ id: `p${Date.now()}`, page: first, label: 'عام', at: Date.now() }, ...bookmarks.value];
      toast('حُفظت علامة على الصفحة');
    }
  };

  // Is the ayah being recited (or paused on) one of the pages on screen?
  const t0 = track.value;
  const vp0 = versePages.value;
  const audioPage =
    t0?.kind === 'surah' && t0.riwaya === riwaya && vp0?.surah === t0.surah && vp0.riwaya === riwaya && currentAyah.value
      ? vp0.p[currentAyah.value - 1]
      : 0;
  const audioHere = !!audioPage && shown.value.includes(audioPage);

  const listenFromPage = () => {
    if (audioHere) {
      toggle();
      return;
    }
    // Start from the first ayah on this page, in a voice of the narration on screen.
    const keys = hafs ? mushafPage(first).then((d) => d.k) : riwayaPage(riwaya, first).then((d) => d.k);
    void keys.then((k) => {
      const [s, a] = parseKey(k[0]);
      void playSurah(s, { ayah: a, riwaya });
    });
  };

  return (
    <div class={`mushaf mp-tone tone-${prefs.value.mushafTone}${chrome.value ? '' : ' chrome-off'}`}>
      {/* The page itself is the content; its heading is for screen readers. */}
      <h1 class="sr-only">{heading}</h1>
      <header class="mushaf-bar">
        <button class="mushaf-title" onClick={() => (indexOpen.value = true)} title="فهرس المصحف" aria-haspopup="dialog">
          <span class="mushaf-head">
            <span class="mushaf-surah display">سورة {c.ar}</span>
            <span class="mushaf-meta">
              الجزء {arNum(juz)}
              {hizbLabel ? `، ${hizbLabel}` : ''}
            </span>
          </span>
          <Icon name="chevronDown" size={18} />
        </button>
        <div class="mushaf-tools">
          <button
            class={`icon-btn${audioHere && isPlaying.value ? ' on' : ''}`}
            onClick={listenFromPage}
            aria-label={audioHere && isPlaying.value ? 'إيقاف التلاوة' : 'استمع لهذه الصفحة'}
            title="استمع"
          >
            <Icon name={audioHere && isPlaying.value ? 'pause' : 'headphones'} size={20} />
          </button>
          <button
            class={`icon-btn${pageMarked ? ' on' : ''}`}
            onClick={togglePageMark}
            aria-label={pageMarked ? 'إزالة علامة الصفحة' : 'علامة على الصفحة'}
            aria-pressed={pageMarked}
          >
            <Icon name={pageMarked ? 'bookmarkFill' : 'bookmark'} size={20} />
          </button>
          <button class="icon-btn" onClick={() => (settingsOpen.value = true)} aria-label="إعدادات القراءة">
            <Icon name="sliders" size={20} />
          </button>
        </div>
      </header>

      <div class="mushaf-stage-wrap">
        <button class="mushaf-nav mushaf-nav-prev" onClick={() => prev()} disabled={first <= 1} aria-label="الصفحة السابقة">
          <Icon name="chevronRight" size={26} />
        </button>
        <div
          class={`mushaf-stage${spread.value ? ' spread' : ''}${dir.value ? ` turn-${dir.value}` : ''}`}
          ref={stage}
          key={shown.value.join('-')}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onClickCapture={swallowClick}
          onClick={(e) => {
            if (!(e.target as HTMLElement).closest('[data-v]')) chrome.value = !chrome.value;
          }}
          style={{ '--dim': String(prefs.value.mushafDim) }}
        >
          {shown.value.map((p, i) => (
            <PageView
              key={p}
              page={p}
              side={shown.value.length === 2 ? (i === 0 ? 'right' : 'left') : 'single'}
              selected={hafs ? (tapped.value ?? linked.value) : tapped.value}
              hafsSelected={hafs ? null : linked.value}
              playing={playingKey.value}
              onAyah={onAyah}
            />
          ))}
        </div>
        <button
          class="mushaf-nav mushaf-nav-next"
          onClick={() => next()}
          disabled={shown.value[shown.value.length - 1] >= TOTAL_PAGES}
          aria-label="الصفحة التالية"
        >
          <Icon name="chevronLeft" size={26} />
        </button>
      </div>

      <footer class="mushaf-foot">
        <div class="mushaf-werd" title="ورد اليوم">
          <Icon name="target" size={16} />
          <span>
            ورد اليوم {arNum(Math.min(readToday, target))}/{arNum(target)}
          </span>
          <div class="mushaf-werd-bar">
            <div style={{ width: `${Math.min(100, (readToday / target) * 100)}%` }} />
          </div>
        </div>
        <input
          type="range"
          class="mushaf-scrub"
          min={1}
          max={TOTAL_PAGES}
          value={first}
          aria-label="التنقل بين الصفحات"
          style={{ '--pct': `${((first - 1) / (TOTAL_PAGES - 1)) * 100}%` }}
          onChange={(e) => go(Number(e.currentTarget.value))}
        />
        <span class="mushaf-pageno">
          صفحة {arNum(first)}
          {shown.value.length === 2 ? `–${arNum(shown.value[1])}` : ''}
        </span>
      </footer>

      <AyahSheet ayahKey={sheetKey.value} page={sheetPage.value} riwaya={riwaya} word={sheetWord.value} onClose={() => (sheetKey.value = null)} />
      <IndexSheet open={indexOpen.value} onClose={() => (indexOpen.value = false)} onGo={go} page={first} />

      <Sheet open={settingsOpen.value} onClose={() => (settingsOpen.value = false)} title="إعدادات القراءة">
        <div class="setting-block">
          <span class="setting-label">الرواية</span>
          <Segmented
            wrap
            label="رواية المصحف"
            value={riwaya}
            options={RIWAYAT.map((r) => ({ value: r.id, label: r.short }))}
            onChange={(v) => setPref('mushafRiwaya', v)}
          />
          <p class="setting-hint">{riwayaEdition(riwaya)}</p>
        </div>
        {hafs && (
          <div class="setting-block">
            <span class="setting-label">طبعة المصحف</span>
            <Segmented
              label="طبعة المصحف"
              value={edition.value}
              options={EDITIONS.map((e) => ({ value: e.id, label: e.label }))}
              onChange={(v) => setPref('mushafEdition', v)}
            />
            <p class="setting-hint">{EDITION_HINT}</p>
          </div>
        )}
        <div class="setting-block">
          <span class="setting-label">لون الصفحة</span>
          <div class="tone-picker" role="radiogroup" aria-label="لون الصفحة">
            {(
              [
                ['paper', 'ورقي'],
                ['white', 'أبيض'],
                ['sepia', 'بُنّي'],
              ] as const
            ).map(([v, l]) => (
              <button
                key={v}
                role="radio"
                aria-checked={prefs.value.mushafTone === v}
                class={`tone-swatch tone-${v}${prefs.value.mushafTone === v ? ' active' : ''}`}
                onClick={() => setPref('mushafTone', v)}
              >
                <span />
                {l}
              </button>
            ))}
          </div>
        </div>
        <div class="setting-block">
          <span class="setting-label">تعتيم الصفحة للقراءة الليلية</span>
          <input
            type="range"
            min={0}
            max={0.6}
            step={0.05}
            value={prefs.value.mushafDim}
            style={{ '--pct': `${(prefs.value.mushafDim / 0.6) * 100}%` }}
            onInput={(e) => setPref('mushafDim', Number(e.currentTarget.value))}
            aria-label="درجة التعتيم"
          />
        </div>
        {!hafs && <RiwayaReader riwaya={riwaya} />}
        {hafs && edition.value === '1421' && (
          <>
            <Switch
              label="ألوان التجويد"
              hint="تلوين أحكام التجويد في صفحات المصحف"
              checked={prefs.value.mushafTajweed}
              onChange={(v) => setPref('mushafTajweed', v)}
            />
            {prefs.value.mushafTajweed && <TajweedLegend />}
          </>
        )}
        <Switch
          label="متابعة التلاوة"
          hint="تظليل الآية المتلوّة وتقليب الصفحات معها"
          checked={followAudio.value}
          onChange={(v) => (followAudio.value = v)}
        />
        <Switch
          label="صفحتان متجاورتان"
          hint="على الشاشات العريضة، كالمصحف المطبوع"
          checked={prefs.value.mushafSpread}
          onChange={(v) => setPref('mushafSpread', v)}
        />
        <Switch
          label="إبقاء الشاشة مضاءة"
          checked={prefs.value.keepAwake}
          onChange={(v) => setPref('keepAwake', v)}
        />
      </Sheet>
    </div>
  );
}

/** «القارئ في هذه الرواية»: the voice «استمع» uses in this narration's mushaf. */
function RiwayaReader({ riwaya }: { riwaya: OtherRiwaya }) {
  const list = recitations.value
    .filter((r) => recitationRiwaya(r) === riwaya)
    .sort((a, b) => Number(b.timed) - Number(a.timed) || a.name.localeCompare(b.name, 'ar'));
  const current = readerFor(riwaya);
  const plain = `${riwayaName(riwaya)} - مرتل`;
  const pick = (id: number) => {
    setPref('riwayaReaders', { ...prefs.value.riwayaReaders, [riwaya]: id });
    const t = track.value;
    if (t?.kind === 'surah' && t.riwaya === riwaya && t.recitation.id !== id) changeRecitation(id);
  };
  return (
    <div class="setting-block">
      <label class="setting-label" for="riwaya-reader">
        القارئ برواية {riwayaShort(riwaya)}
      </label>
      {list.length ? (
        <select id="riwaya-reader" class="select" value={current} onChange={(e) => pick(Number(e.currentTarget.value))}>
          {list.map((r) => {
            const style = r.style.replace(/\s+/g, ' ').trim();
            return (
              <option key={r.id} value={r.id}>
                {r.name}
                {style !== plain ? `، ${style.replace(`${riwayaName(riwaya)} `, '').replace(/^- /, '')}` : ''}
                {r.timed ? '، تظليل دقيق' : ''}
              </option>
            );
          })}
        </select>
      ) : (
        <p class="setting-hint">جارٍ تحميل القرّاء…</p>
      )}
      <p class="setting-hint">«تظليل دقيق»: مواضع الآيات من التسجيل نفسه، وغيره يُقدَّر بطول الآيات.</p>
    </div>
  );
}
