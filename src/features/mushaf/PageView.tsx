import { useSignal } from '@preact/signals';
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { arNum } from '../../lib/arabic';
import { chapter, surahText, type MushafPageData, type OtherRiwaya, type RiwayaPageData, riwayaIndexesOfHafs, riwayaName, riwayaPage } from '../../quran/data';
import { wordPlaces } from '../../quran/gharib';
import { edition, mushafPage } from '../../quran/layout';
import { prefs, resolvedTheme, type Riwaya } from '../../state/prefs';
import {
  type FontKind,
  type TajweedLook,
  fontFamily,
  isFontReady,
  isRiwayaFontReady,
  loadPageFont,
  loadRiwayaFont,
  riwayaFontFamily,
  tajweedPalette,
} from './fonts';
import './page.css';

/**
 * Retrying a page that failed to load: a button, and on its own when the connection
 * comes back. Returns the attempt number (for the loading effect's dependencies).
 */
function useRetry(failed: { value: boolean }) {
  const attempt = useSignal(0);
  useEffect(() => {
    const again = () => failed.value && attempt.value++;
    window.addEventListener('online', again);
    return () => window.removeEventListener('online', again);
  }, []);
  return { attempt: attempt.value, retry: () => attempt.value++ };
}

function PageFailed({ onRetry }: { onRetry: () => void }) {
  return (
    <div class="mp-failed" role="alert">
      <p>تعذر تحميل الصفحة. تحقق من الاتصال بالإنترنت.</p>
      <button type="button" class="btn btn-ghost" onClick={onRetry}>
        إعادة المحاولة
      </button>
    </div>
  );
}

interface Props {
  page: number;
  /** Verse keys to highlight as selected (tapped) / being recited. */
  selected?: string | null;
  playing?: string | null;
  /** A Hafs key to highlight (from a link) when the page is in another narration. */
  hafsSelected?: string | null;
  /**
   * A tap on an ayah. On a Hafs page `word` is the tapped word's place in the ayah, ayah
   * numbers not counted: from 0 at its start, or, for an ayah that ends on this page (it
   * may have begun on the one before), from -1 at its end. Absent for the ayah number.
   */
  onAyah?: (key: string, page: number, word?: number) => void;
  side?: 'right' | 'left' | 'single';
  /** Show this narration instead of the one in the settings (the player shows the recording's). */
  riwaya?: Riwaya;
}

// Natural line width ÷ font-size for a full line, used to size pages 1–2 which have short lines.
const FULL_LINE_RATIO = 15.6;

// The basmala in the mushaf's own script: the four words of 1:1 from the page-1 QCF font
// of the print (v1 numbers its glyphs from U+FB51, v2 and the tajweed font from U+FC41).
const BASMALA_TEXT = 'بِسۡمِ ٱللَّهِ ٱلرَّحۡمَٰنِ ٱلرَّحِيمِ';
const basmalaGlyphs = (kind: FontKind) =>
  kind === 'v1' ? ['\uFB51', '\uFB52', '\uFB53', '\uFB54'] : ['\uFC41', '\uFC42', '\uFC43', '\uFC44'];

/** The print's font (the tajweed colours exist for the 1421 print), and which of the tajweed palettes suits the page colour. */
export function mushafFont(): { kind: FontKind; look: TajweedLook } {
  const p = prefs.value;
  const kind: FontKind = edition.value === '1405' ? 'v1' : p.mushafTajweed ? 'tajweed' : 'v2';
  const look: TajweedLook = resolvedTheme.value !== 'light' ? 'dark' : p.mushafTone === 'sepia' ? 'sepia' : 'light';
  return { kind, look };
}

/** One page of the mushaf, in the narration chosen in the settings (or given). */
export function PageView(props: Props) {
  const r = props.riwaya ?? prefs.value.mushafRiwaya;
  return r === 'hafs' ? <HafsPageView {...props} /> : <RiwayaPageView {...props} riwaya={r} />;
}

/**
 * Fit: measure natural line widths at 100px, then scale so the widest line fills the page.
 * Lines close to the widest are justified; short ones (a surah's last line) stay centred.
 */
function useFitLines(box: { current: HTMLDivElement | null }, ready: boolean, page: number, deps: unknown[]) {
  useLayoutEffect(() => {
    const el = box.current;
    if (!ready || !el) return;
    const fit = () => {
      const lines = [...el.querySelectorAll<HTMLElement>('.ln-a')];
      if (!lines.length) return;
      el.style.setProperty('--fs', '100px');
      el.classList.add('measuring');
      const widths = lines.map((l) => {
        let w = (parseFloat(getComputedStyle(l).columnGap) || 0) * (l.children.length - 1);
        for (const c of l.children) w += (c as HTMLElement).getBoundingClientRect().width;
        return w;
      });
      el.classList.remove('measuring');
      const avail = el.clientWidth - parseFloat(getComputedStyle(el).paddingInlineStart) * 2;
      const max = Math.max(...widths);
      const ratio = page <= 2 ? FULL_LINE_RATIO : max / 100;
      const fs = Math.max(10, Math.min(64, (avail / ratio) * 0.985));
      el.style.setProperty('--fs', `${fs}px`);
      lines.forEach((l, i) => l.classList.toggle('j', page > 2 && widths[i] / max > 0.8));
    };
    fit();
    const ro = new ResizeObserver(() => fit());
    ro.observe(el);
    return () => ro.disconnect();
  }, [ready, page, ...deps]);
}

/** One mushaf page rendered with its own QCF font, fitted to the available width. */
function HafsPageView({ page, selected, playing, onAyah, side = 'single' }: Props) {
  const { kind, look } = mushafFont();
  const data = useSignal<MushafPageData | null>(null);
  const fontReady = useSignal(isFontReady(page, kind, look));
  const basmalaReady = useSignal(isFontReady(1, kind, look));
  const failed = useSignal(false);
  const { attempt, retry } = useRetry(failed);
  const box = useRef<HTMLDivElement>(null);
  /** The real (Unicode) text of the page's ayat, for screen readers and copying. */
  const texts = useSignal<Record<string, string>>({});
  /** The ayah whose hidden button has keyboard focus, shown as selected. */
  const focused = useSignal<string | null>(null);

  useEffect(() => {
    let alive = true;
    failed.value = false;
    data.value = null;
    texts.value = {};
    fontReady.value = isFontReady(page, kind, look);
    mushafPage(page, kind === 'v1' ? '1405' : '1421')
      .then((d) => alive && (data.value = d))
      .catch(() => alive && (failed.value = true));
    loadPageFont(page, kind, look)
      .then(() => alive && (fontReady.value = true))
      .catch(() => alive && (failed.value = true));
    return () => {
      alive = false;
    };
  }, [page, kind, look, attempt]);

  useEffect(() => {
    const keys = data.value?.k;
    if (!keys) return;
    let alive = true;
    const surahs = [...new Set(keys.map((k) => Number(k.split(':')[0])))];
    Promise.all(surahs.map((n) => surahText(n)))
      .then((all) => {
        if (!alive) return;
        const out: Record<string, string> = {};
        for (const k of keys) {
          const [s, a] = k.split(':').map(Number);
          out[k] = all[surahs.indexOf(s)].v[a - 1] ?? '';
        }
        texts.value = out;
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [data.value]);

  const ready = !!data.value && fontReady.value;
  const hasBasmala = !!data.value?.l.some((l) => l.t === 'b');

  useEffect(() => {
    basmalaReady.value = isFontReady(1, kind, look);
    if (!hasBasmala || basmalaReady.value) return;
    let alive = true;
    loadPageFont(1, kind, look)
      .then(() => alive && (basmalaReady.value = true))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [hasBasmala, kind, look]);

  useFitLines(box, ready, page, [kind, look]);

  const d = data.value;
  const family = fontFamily(page, kind, look);
  const palette = tajweedPalette(kind, look);
  const places = d ? wordPlaces(d) : [];

  const onClick = (e: MouseEvent) => {
    const w = (e.target as HTMLElement).closest<HTMLElement>('[data-v]');
    if (!w || !d || !onAyah) return;
    onAyah(d.k[Number(w.dataset.v)], page, w.dataset.w ? Number(w.dataset.w) : undefined);
  };

  // The glyphs are codes of the page's font, meaningless elsewhere: copying gives the
  // real text of the ayat the selection touches, with their numbers.
  const onCopy = (e: ClipboardEvent) => {
    const sel = window.getSelection();
    if (!d || !sel || sel.isCollapsed || !e.clipboardData) return;
    const seen = new Set<number>();
    box.current?.querySelectorAll<HTMLElement>('.w[data-v]').forEach((w) => {
      if (sel.containsNode(w, true)) seen.add(Number(w.dataset.v));
    });
    const keys = [...seen].sort((a, b) => a - b).map((i) => d.k[i]);
    if (!keys.length || keys.some((k) => !texts.value[k])) return;
    e.clipboardData.setData('text/plain', keys.map((k) => `${texts.value[k]} ﴿${arNum(Number(k.split(':')[1]))}﴾`).join(' '));
    e.preventDefault();
  };

  return (
    <article
      class={`mp-page mp-${side}${ready ? ' ready' : ''}${page <= 2 ? ' opening' : ''}`}
      aria-label={`صفحة ${arNum(page)}`}
      data-page={page}
    >
      <header class="mp-page-head" aria-hidden="true">
        {d && (
          <>
            <span>سورة {chapter(Number(d.k[0].split(':')[0])).ar}</span>
            <span>الجزء {arNum(d.juz)}</span>
          </>
        )}
      </header>
      <div
        class={`mp-lines${kind === 'tajweed' ? ' tajweed' : ''}`}
        ref={box}
        onClick={onClick}
        onCopy={onCopy}
        style={{ fontFamily: `${family}, var(--font-quran)`, fontPalette: palette }}
      >
        {failed.value ? (
          <PageFailed onRetry={retry} />
        ) : !ready || !d ? (
          <div class="mp-skeleton" aria-busy="true" aria-label="جارٍ تحميل الصفحة">
            {Array.from({ length: page <= 2 ? 8 : 15 }, (_, i) => (
              <div key={i} class="skeleton-line" />
            ))}
          </div>
        ) : (
          d.l.map((line, li) => {
            if (line.t !== 'a' && line.t === 's') {
              return (
                <div key={line.n} class="ln ln-s" role="heading" aria-level={2}>
                  <span class="surah-frame">سورة {chapter(line.s).ar}</span>
                </div>
              );
            }
            if (line.t !== 'a') {
              // Until the page-1 font is here, the Uthmanic text stands in.
              return basmalaReady.value ? (
                <div key={line.n} class="ln ln-b qcf" role="img" aria-label={BASMALA_TEXT} style={{ fontFamily: fontFamily(1, kind, look), fontPalette: palette }}>
                  {basmalaGlyphs(kind).map((g) => (
                    <span key={g} aria-hidden="true">
                      {g}
                    </span>
                  ))}
                </div>
              ) : (
                <div key={line.n} class="ln ln-b">
                  {BASMALA_TEXT}
                </div>
              );
            }
            return (
              <div key={line.n} class="ln ln-a" aria-hidden="true">
                {line.w.map(([glyph, vi, end], i) => {
                  const key = d.k[vi];
                  const cls = `w${end ? ' end' : ''}${key === selected || key === focused.value ? ' sel' : ''}${key === playing ? ' play' : ''}`;
                  return (
                    <span key={i} class={cls} data-v={vi} data-w={end ? undefined : places[li][i]}>
                      {glyph}
                    </span>
                  );
                })}
              </div>
            );
          })
        )}
      </div>
      {ready && d && (
        // The page's text for screen readers and the keyboard: one button per ayah (it
        // opens the ayah's sheet); the focused one is highlighted on the page.
        <ol class="sr-only mp-ayat" aria-label={`آيات الصفحة ${arNum(page)}`}>
          {d.k.map((k) => {
            const [s, a] = k.split(':').map(Number);
            return (
              <li key={k}>
                <button
                  type="button"
                  onClick={() => onAyah?.(k, page)}
                  onFocus={() => (focused.value = k)}
                  onBlur={() => focused.value === k && (focused.value = null)}
                >
                  {texts.value[k] ?? `سورة ${chapter(s).ar}، الآية ${arNum(a)}`} ﴿{arNum(a)}﴾
                </button>
              </li>
            );
          })}
        </ol>
      )}
      <footer class="mp-page-foot">
        <span class="mp-page-num">{arNum(page)}</span>
      </footer>
    </article>
  );
}

/** One page of another narration's mushaf, in the Complex's Unicode font for that narration. */
function RiwayaPageView({ page, selected, playing, hafsSelected, onAyah, side = 'single', riwaya }: Props & { riwaya: OtherRiwaya }) {
  const data = useSignal<RiwayaPageData | null>(null);
  const fontReady = useSignal(isRiwayaFontReady(riwaya));
  const failed = useSignal(false);
  const { attempt, retry } = useRetry(failed);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    failed.value = false;
    data.value = null;
    riwayaPage(riwaya, page)
      .then((d) => alive && (data.value = d))
      .catch(() => alive && (failed.value = true));
    loadRiwayaFont(riwaya)
      .then(() => alive && (fontReady.value = true))
      .catch(() => alive && (failed.value = true));
    return () => {
      alive = false;
    };
  }, [page, riwaya, attempt]);

  const d = data.value;
  const ready = !!d && fontReady.value;
  useFitLines(box, ready, page, [riwaya]);

  // A Hafs key from a link highlights the ayat of this narration that cover it.
  const fromLink = d && hafsSelected ? riwayaIndexesOfHafs(d, hafsSelected) : [];

  const onClick = (e: MouseEvent) => {
    const w = (e.target as HTMLElement).closest<HTMLElement>('[data-v]');
    if (!w || !d || !onAyah) return;
    onAyah(d.k[Number(w.dataset.v)], page);
  };

  return (
    <article
      class={`mp-page mp-${side}${ready ? ' ready' : ''}${page <= 2 ? ' opening' : ''}`}
      aria-label={`صفحة ${arNum(page)} برواية ${riwayaName(riwaya)}`}
      data-page={page}
      data-riwaya={riwaya}
    >
      <header class="mp-page-head" aria-hidden="true">
        {d && (
          <>
            <span>سورة {chapter(Number(d.k[0]?.split(':')[0] ?? 1)).ar}</span>
            <span>الجزء {arNum(d.juz)}</span>
          </>
        )}
      </header>
      <div class="mp-lines riwaya" ref={box} onClick={onClick} style={{ fontFamily: `${riwayaFontFamily(riwaya)}, var(--font-quran)` }}>
        {failed.value ? (
          <PageFailed onRetry={retry} />
        ) : !ready || !d ? (
          <div class="mp-skeleton" aria-busy="true" aria-label="جارٍ تحميل الصفحة">
            {Array.from({ length: page <= 2 ? 8 : 15 }, (_, i) => (
              <div key={i} class="skeleton-line" />
            ))}
          </div>
        ) : (
          d.l.map((line) => {
            if (line.t === 's') {
              return (
                <div key={line.n} class="ln ln-s" role="heading" aria-level={2}>
                  <span class="surah-frame">سورة {chapter(line.s).ar}</span>
                </div>
              );
            }
            if (line.t === 'b') {
              return (
                <div key={line.n} class="ln ln-b">
                  {line.x}
                </div>
              );
            }
            return (
              <div key={line.n} class="ln ln-a">
                {line.w.map(([text, vi, end], i) => {
                  const key = d.k[vi];
                  const cls = `w${end ? ' end' : ''}${key === selected || fromLink.includes(vi) ? ' sel' : ''}${key === playing ? ' play' : ''}`;
                  return (
                    <span key={i} class={cls} data-v={vi}>
                      {text}
                    </span>
                  );
                })}
              </div>
            );
          })
        )}
      </div>
      <footer class="mp-page-foot">
        <span class="mp-page-num">{arNum(page)}</span>
      </footer>
    </article>
  );
}

/** Warm the cache for a page we are likely to open next. */
export function prefetchPage(p: number): void {
  if (p < 1 || p > 604) return;
  const r = prefs.value.mushafRiwaya;
  if (r !== 'hafs') {
    void riwayaPage(r, p).catch(() => {});
    return;
  }
  void mushafPage(p).catch(() => {});
  const { kind, look } = mushafFont();
  void loadPageFont(p, kind, look).catch(() => {});
}
