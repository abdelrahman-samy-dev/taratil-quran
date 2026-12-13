import { useSignal } from '@preact/signals';
import { memo } from 'preact/compat';
import { useEffect, useMemo } from 'preact/hooks';
import { playSurah } from '../../audio/player';
import { arNum } from '../../lib/arabic';
import { copyText, shareText } from '../../lib/device';
import { Icon } from '../../ui/Icon';
import { Skeleton } from '../../ui/kit';
import type { GharibEntry } from '../../quran/gharib';
import { GharibList } from '../gharib/GharibList';
import { loadTafsir } from './editions';
import { ayahCitation, ayahWords, paragraphs, preview, quotePieces } from './text';

interface ReadProps {
  surah: number;
  n: number;
  verse: string;
  page: number;
  juz: number;
  /** undefined = loading, null = failed, '' = no tafsir for this ayah. */
  tafsir: string | null | undefined;
  expanded: boolean;
  onExpand: (n: number) => void;
  playing: boolean;
  flash: boolean;
  /** Language and direction of the tafsir text, when it is a translation. */
  lang?: string;
  dir?: 'ltr' | 'rtl';
  /** The meanings of the ayah's uncommon words, and whether they start open. */
  gharib?: GharibEntry[];
  gharibOpen?: boolean;
}

function TafsirBody({ text, expanded, onToggle }: { text: string; expanded: boolean; onToggle: () => void }) {
  const all = useMemo(() => paragraphs(text), [text]);
  const short = useMemo(() => preview(all), [all]);
  const shown = expanded || !short.cut ? all : short.paras;
  return (
    <>
      {shown.map((p, i) => (
        <p key={i}>
          {quotePieces(p).map((piece, j) =>
            piece.q ? (
              <span key={j} class="tf-quote">
                ﴿{piece.t}﴾
              </span>
            ) : (
              piece.t
            ),
          )}
        </p>
      ))}
      {short.cut && (
        <button class="tf-more" onClick={onToggle} aria-expanded={expanded}>
          {expanded ? 'طيّ التفسير' : 'تابع القراءة'}
          <Icon name="chevronDown" size={16} class={expanded ? 'flip' : undefined} />
        </button>
      )}
    </>
  );
}

/** Shown with an ayah that has no text in the chosen book. */
const FALLBACK_TAFSIR = 'ar.muyassar';

/**
 * An ayah without its own text in the chosen book: it may be explained with a
 * neighbouring ayah, or missing from the digital copy. Al-Muyassar's text follows,
 * so the ayah is never left unexplained.
 */
function MissingTafsir({ surah, n }: { surah: number; n: number }) {
  const alt = useSignal<string | null>(null);
  useEffect(() => {
    let alive = true;
    alt.value = null;
    loadTafsir(surah, FALLBACK_TAFSIR)
      .then((t) => alive && (alt.value = t[n - 1] || null))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [surah, n]);
  return (
    <>
      <p class="tf-missing">لا نص لهذه الآية في نسخة هذا الكتاب: قد يكون تفسيرها مع آية مجاورة، أو ناقصًا من النسخة الرقمية.</p>
      {alt.value && (
        <div class="tf-fallback">
          <span class="tf-fallback-label">من التفسير الميسر</span>
          <p>{alt.value}</p>
        </div>
      )}
    </>
  );
}

/** One ayah with its tafsir and actions (tafsir mode). */
export const ReadCard = memo(function ReadCard({
  surah,
  n,
  verse,
  page,
  juz,
  tafsir,
  expanded,
  onExpand,
  playing,
  flash,
  lang,
  dir,
  gharib,
  gharibOpen,
}: ReadProps) {
  const cite = () => ayahCitation(verse, surah, n);
  const gharibWords = gharib ? new Set(gharib.map((e) => `${e[1]}-${e[2]}`)).size : 0;
  return (
    <article
      id={`ayah-${n}`}
      class={`tf-ayah${playing ? ' playing' : ''}${flash ? ' flash' : ''}`}
      aria-label={`الآية ${arNum(n)}`}
    >
      <div class="tf-ayah-head">
        <span class="tf-ayah-ref">
          <span class="tf-ayah-no">الآية {arNum(n)}</span>
          <span class="tf-ayah-meta">
            صفحة {arNum(page)} · الجزء {arNum(juz)}
          </span>
        </span>
        <div class="tf-actions" role="group" aria-label={`إجراءات الآية ${arNum(n)}`}>
          <button
            class="icon-btn"
            onClick={() => void playSurah(surah, { ayah: n, riwaya: 'hafs' })}
            aria-label={`استمع من الآية ${arNum(n)}`}
            title="استمع من هنا"
          >
            <Icon name="play" size={18} />
          </button>
          <a class="icon-btn" href={`/mushaf/${page}?k=${surah}:${n}`} aria-label="افتح في المصحف" title="افتح في المصحف">
            <Icon name="book" size={19} />
          </a>
          <button class="icon-btn" onClick={() => void copyText(cite(), 'نُسخت الآية')} aria-label="انسخ الآية" title="نسخ">
            <Icon name="copy" size={18} />
          </button>
          <button class="icon-btn" onClick={() => void shareText(cite())} aria-label="شارك الآية" title="مشاركة">
            <Icon name="share" size={18} />
          </button>
        </div>
      </div>

      <p class="quran-text tf-verse">
        {verse} <span class="ayah-num">{arNum(n)}</span>
      </p>

      {gharib && gharibWords > 0 && (
        <details class="gh-more tf-gharib" open={gharibOpen}>
          <summary>
            معاني الكلمات <span class="gh-more-count">{arNum(gharibWords)}</span>
          </summary>
          <div class="gh-more-body">
            <GharibList verse={verse} entries={gharib} />
          </div>
        </details>
      )}

      <div class={`tf-body${lang ? ' tf-foreign' : ''}`}>
        {tafsir === undefined ? (
          <Skeleton lines={3} />
        ) : tafsir === null ? (
          <p class="tf-missing">التفسير غير متاح الآن.</p>
        ) : tafsir === '' ? (
          <MissingTafsir surah={surah} n={n} />
        ) : (
          <div lang={lang} dir={dir}>
            <TafsirBody text={tafsir} expanded={expanded} onToggle={() => onExpand(n)} />
          </div>
        )}
      </div>
    </article>
  );
});

interface HifzProps {
  n: number;
  verse: string;
  revealed: boolean;
  hint: boolean;
  /** Called with `at` (default: the ayah number). */
  onToggle: (at: number) => void;
  playing: boolean;
  flash: boolean;
  /** Position across a multi-surah range, when the ayah number alone is not unique. */
  at?: number;
  /** Surah name for the spoken label, in a multi-surah range. */
  surahName?: string;
}

/** One ayah in hifz (تسميع) mode: masked until tapped. */
export const HifzCard = memo(function HifzCard({ n, verse, revealed, hint, onToggle, playing, flash, at, surahName }: HifzProps) {
  const which = surahName ? `سورة ${surahName}، الآية ${arNum(n)}` : `الآية ${arNum(n)}`;
  const words = useMemo(() => ayahWords(verse), [verse]);
  return (
    <button
      id={at ? `tz-${at}` : `ayah-${n}`}
      class={`tf-ayah hz${revealed ? ' open' : ''}${playing ? ' playing' : ''}${flash ? ' flash' : ''}`}
      onClick={() => onToggle(at ?? n)}
      aria-pressed={revealed}
      aria-label={revealed ? `${which} ظاهرة، اضغط لإخفائها` : `${which} مخفية، اضغط لإظهارها`}
    >
      <span class="quran-text tf-verse" aria-hidden={revealed ? undefined : 'true'}>
        {revealed
          ? verse
          : words.map((w, i) => {
              const show = hint && i === 0;
              return (
                <span key={i}>
                  {i > 0 && ' '}
                  <span class={show ? 'hz-hint' : w.mark ? 'hz-w hz-mark' : 'hz-w'}>{w.t}</span>
                </span>
              );
            })}{' '}
        <span class="ayah-num">{arNum(n)}</span>
      </span>
      {!revealed && (
        <span class="hz-tap" aria-hidden="true">
          <Icon name="eye" size={16} />
        </span>
      )}
    </button>
  );
});
