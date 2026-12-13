import { usePageTitle } from '../../lib/title';
import { NotFound } from '../../layout/NotFound';
import { useSignal } from '@preact/signals';
import { type ComponentChildren, Fragment } from 'preact';
import { useCallback, useEffect, useMemo, useRef } from 'preact/hooks';
import { useLocation, useRoute } from 'preact-iso';
import { arNum } from '../../lib/arabic';
import { haptic, holdWakeLock } from '../../lib/device';
import { prefs } from '../../state/prefs';
import { Icon } from '../../ui/Icon';
import { Progress, Segmented } from '../../ui/kit';
import { Sheet } from '../../ui/Sheet';
import { toast } from '../../ui/toast';
import { type AzkarCategory, CATEGORIES, getCategory } from './azkar-data';
import { azkarSummary, azkarToday, nextUnfinished, progressOf, resetAzkar, suggestedCategory, tapZekr, undoZekr } from './azkar-state';
import { HisnChapterPage, HisnIndexPage } from './HisnPages';
import { ZekrCard } from './ZekrCard';
import './azkar.css';

const reducedMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** How to recite the ruqyah: short, plain guidance above the texts. */
function RuqyahIntro() {
  return (
    <section class="ruqyah-intro" aria-labelledby="ruqyah-intro-title">
      <div class="ruqyah-intro-text">
        <p class="ruqyah-kicker hand">بسم الله أرقيك</p>
        <h2 id="ruqyah-intro-title" class="ruqyah-title">
          آيات وأدعية ثابتة يرقي بها المسلم نفسه وأهله
        </h2>
        <ul class="ruqyah-steps">
          <li>
            <Icon name="heart" size={16} /> اقرأ بيقين وحضور قلب، فالشفاء من الله وحده.
          </li>
          <li>
            <Icon name="wind" size={16} /> انفث بعد القراءة نفثًا خفيفًا، وامسح بيدك اليمنى.
          </li>
          <li>
            <Icon name="hand" size={16} /> ضع يدك على موضع الألم عند الدعاء.
          </li>
          <li>
            <Icon name="book" size={16} /> الرقية الشرعية بالقرآن والأدعية الثابتة دون غيرها.
          </li>
        </ul>
      </div>
      <svg class="ruqyah-art" viewBox="0 0 120 120" aria-hidden="true">
        <path d="M60 6C80 18 98 34 98 58V112H22V58C22 34 40 18 60 6Z" fill="none" stroke="currentColor" stroke-width="2.4" />
        <path d="M60 22C74 31 86 43 86 60V112H34V60C34 43 46 31 60 22Z" fill="currentColor" opacity="0.08" />
        <path d="M60 96C52 89 42 86 32 87V79C42 78 52 81 60 88C68 81 78 78 88 79V87C78 86 68 89 60 96Z" fill="currentColor" />
        <path d="M51.5 46.5H68.5V63.5H51.5Z M60 43L72 55L60 67L48 55Z" fill="var(--saffron)" />
      </svg>
    </section>
  );
}

/** Category tabs, with «حصن المسلم» as the last one. */
export function AzkarTabs({ value }: { value: string }) {
  const { route } = useLocation();
  const tabsRef = useRef<HTMLDivElement>(null);

  // Bring the selected tab into view in the scrolling tab strip.
  useEffect(() => {
    tabsRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [value]);

  const tabs = [
    ...CATEGORIES.map((c) => ({
      value: c.id,
      label: (
        <>
          {c.short}
          {azkarSummary(c.id).complete && <Icon name="check" size={14} class="azkar-tab-check" label="مكتملة" />}
        </>
      ),
    })),
    { value: 'hisn', label: <>حصن المسلم</> },
  ];

  return (
    <div class="azkar-tabs" ref={tabsRef}>
      <Segmented scroll label="أقسام الأذكار" value={value} options={tabs} onChange={(id) => route(`/azkar/${id}`, true)} />
    </div>
  );
}

export default function AzkarPage() {
  const { params } = useRoute();
  if (params.cat === 'hisn') {
    const id = Number(params.id);
    return Number.isInteger(id) && id > 0 ? <HisnChapterPage id={id} /> : <HisnIndexPage />;
  }
  // /azkar opens the category for this time of day; a wrong name or a stray id is not a page.
  if ((params.cat && !getCategory(params.cat)) || params.id) return <NotFound />;
  const cat = getCategory(params.cat) ?? getCategory(suggestedCategory())!;
  return <AzkarView key={cat.id} cat={cat} tab={cat.id} />;
}

interface ViewProps {
  cat: AzkarCategory;
  /** The selected tab. */
  tab: string;
  /** A line above the title (e.g. the book and section of a Hisn chapter). */
  kicker?: ComponentChildren;
  /** After the list (e.g. previous / next chapter). */
  footer?: ComponentChildren;
}

/** One category of azkar: sticky progress header, the cards, and the done note. */
export function AzkarView({ cat, tab, kicker, footer }: ViewProps) {
  usePageTitle(cat.title);
  const targets = useMemo(() => cat.items.map((i) => i.count), [cat]);

  const counts = azkarToday.value.counts[cat.id];
  const p = progressOf(counts, targets);

  const confirmOpen = useSignal(false);
  const announce = useSignal('');
  const headRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLOListElement>(null);
  const doneRef = useRef<HTMLElement>(null);
  const timer = useRef(0);

  // Keep the screen on while reading, if the user wants it.
  const keepAwake = prefs.value.keepAwake;
  useEffect(() => {
    if (!keepAwake) return;
    return holdWakeLock();
  }, [keepAwake]);

  useEffect(() => () => clearTimeout(timer.current), []);

  /** Scrolls `el` just below the sticky header, after the done state has painted. */
  const reveal = useCallback((find: () => HTMLElement | null | undefined, focus: boolean) => {
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      const el = find();
      if (!el) return;
      const headBottom = headRef.current?.getBoundingClientRect().bottom ?? 0;
      const top = el.getBoundingClientRect().top + window.scrollY - Math.max(0, headBottom) - 12;
      window.scrollTo({ top: Math.max(0, top), behavior: reducedMotion() ? 'auto' : 'smooth' });
      if (focus) {
        const target = el.matches('.zekr') ? el.querySelector<HTMLElement>('.zekr-count') : el;
        target?.focus({ preventScroll: true });
      }
    }, 260);
  }, []);

  const onTap = useCallback(
    (index: number, fromKeyboard: boolean) => {
      const r = tapZekr(cat.id, index, targets);
      if (!r.counted) return;
      if (r.categoryDone) {
        haptic([40, 60, 40, 60, 90]);
        announce.value = `اكتملت ${cat.title}، تقبّل الله`;
        reveal(() => doneRef.current, fromKeyboard);
      } else if (r.itemDone) {
        haptic([30, 50, 30]);
        announce.value = 'تمّ هذا الذكر';
        const next = nextUnfinished(r.state.counts[cat.id], targets, index);
        if (next >= 0) reveal(() => listRef.current?.querySelector<HTMLElement>(`[data-index="${next}"]`), fromKeyboard);
      } else {
        haptic(12);
        announce.value = `بقي ${arNum(r.remaining)}`;
      }
    },
    [cat, targets],
  );

  const onUndo = useCallback(
    (index: number) => {
      undoZekr(cat.id, index);
      haptic(8);
      announce.value = 'تم التراجع عن عدّة';
    },
    [cat.id],
  );

  const doReset = () => {
    resetAzkar(cat.id);
    confirmOpen.value = false;
    window.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' });
    toast(`أُعيد عدّاد ${cat.title}`);
  };

  return (
    <div class="azkar">
      <AzkarTabs value={tab} />

      <div class={`azkar-head${p.complete ? ' is-complete' : ''}`} ref={headRef}>
        <div class="azkar-head-row">
          <div class="azkar-head-text">
            {kicker && <p class="azkar-kicker">{kicker}</p>}
            <h1 class="azkar-title">{cat.title}</h1>
            <p class="azkar-sub">
              <span>
                {arNum(p.done)} من {arNum(p.total)}
              </span>
              {p.complete && <span class="tag tag-primary">مكتملة</span>}
            </p>
          </div>
          <button
            type="button"
            class="icon-btn"
            aria-label={`إعادة البدء في ${cat.title}`}
            title="إعادة البدء"
            disabled={p.reps === 0}
            onClick={() => (confirmOpen.value = true)}
          >
            <Icon name="refresh" size={20} />
          </button>
        </div>
        <Progress value={p.done} max={p.total} label={`التقدّم في ${cat.title}`} />
      </div>

      {cat.id === 'ruqyah' && <RuqyahIntro />}

      {p.reps === 0 && (
        <p class="azkar-hint">
          <Icon name="info" size={16} />
          اضغط على البطاقة لعدّ كل مرة.
        </p>
      )}

      <ol class="zekr-list" ref={listRef}>
        {cat.items.map((item, i) => (
          <Fragment key={`${cat.id}-${i}`}>
            {item.head && (
              <li class="zekr-group" role="presentation">
                <h2 class="zekr-group-title">{item.head}</h2>
              </li>
            )}
            <ZekrCard
              item={item}
              index={i}
              count={counts?.[i] ?? 0}
              title={cat.title}
              onTap={onTap}
              onUndo={onUndo}
              attribution={cat.id === 'prophets'}
            />
          </Fragment>
        ))}
      </ol>

      {p.complete && (
        <section class="azkar-done card" ref={doneRef} tabIndex={-1} aria-labelledby="azkar-done-title">
          <span class="azkar-done-icon">
            <Icon name="checkCircle" size={30} />
          </span>
          <h2 id="azkar-done-title" class="azkar-done-title">
            تقبّل الله
          </h2>
          <p class="azkar-done-text">اكتملت {cat.title} لهذا اليوم.</p>
          <a class="btn btn-outline btn-sm" href="/tasbeeh">
            <Icon name="beads" size={18} />
            السبحة
          </a>
        </section>
      )}

      {footer}

      <p class="sr-only" aria-live="polite">
        {announce.value}
      </p>

      <Sheet open={confirmOpen.value} onClose={() => (confirmOpen.value = false)} title="إعادة البدء">
        <div class="azkar-confirm">
          <p>سيعود عدّاد «{cat.title}» إلى البداية لهذا اليوم.</p>
          <div class="azkar-confirm-actions">
            <button type="button" class="btn btn-danger" onClick={doReset}>
              إعادة البدء
            </button>
            <button type="button" class="btn btn-ghost" onClick={() => (confirmOpen.value = false)}>
              إلغاء
            </button>
          </div>
        </div>
      </Sheet>
    </div>
  );
}
