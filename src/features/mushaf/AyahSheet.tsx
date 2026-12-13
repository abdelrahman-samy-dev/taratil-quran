import { useSignal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { loopAyah, playSurah, track } from '../../audio/player';
import { arNum } from '../../lib/arabic';
import { copyText, shareText } from '../../lib/device';
import { fetchJSON } from '../../lib/net';
import { chapter, parseKey, riwayaAyahText, riwayaIndex, riwayaName, riwayaPage, surahText } from '../../quran/data';
import { ayahEntries, entriesOn, type GharibEntry, gharibIndex, gharibSurah, gharibWords, tappedWords } from '../../quran/gharib';
import type { Riwaya } from '../../state/prefs';
import { bookmarks } from '../../state/progress';
import { Icon } from '../../ui/Icon';
import { navigateAfterSheets, Sheet } from '../../ui/Sheet';
import { useLocation } from 'preact-iso';
import { toast } from '../../ui/toast';
import { GharibCredit, GharibList } from '../gharib/GharibList';
import { riwayaFontFamily } from './fonts';

const LABELS = ['حفظ', 'تدبر', 'مراجعة', 'عام'];

interface Props {
  /** The tapped ayah, in the count of the narration on screen. */
  ayahKey: string | null;
  page: number;
  riwaya?: Riwaya;
  /** The tapped word's place in the ayah (PageView's `onAyah`), for its meaning. */
  word?: number | null;
  onClose: () => void;
}

const andList = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join('، ')} و${xs[xs.length - 1]}`);

/** The ayah's text with the words from…to marked (the words the meanings are on). */
function MarkedVerse({ text, hit }: { text: string; hit: [number, number] | null }) {
  if (!hit) return <>{text}</>;
  let w = -1;
  return (
    <>
      {text.split(/(\s+)/).map((t, i) => {
        if (i % 2 || !gharibWords(t).length) return t;
        w++;
        return w >= hit[0] && w <= hit[1] ? (
          <mark key={i} class="gh-mark">
            {t}
          </mark>
        ) : (
          t
        );
      })}
    </>
  );
}

export function AyahSheet({ ayahKey, page, riwaya = 'hafs', word = null, onClose }: Props) {
  const { route } = useLocation();
  const text = useSignal('');
  /** The Hafs ayat this one covers: tafsir, bookmarks and audio use the Hafs count. */
  const hafsKeys = useSignal<string[]>([]);
  const tafsir = useSignal<string[] | null>(null);
  const tafsirFailed = useSignal(false);
  /** The meanings of the ayah's uncommon words (Hafs only: the entries count its words). */
  const gharib = useSignal<{ key: string; list: GharibEntry[]; hit: [number, number] | null } | null>(null);
  const open = !!ayahKey;
  const hafs = riwaya === 'hafs';
  const [s, a] = ayahKey ? parseKey(ayahKey) : [1, 1];
  const c = chapter(s);
  /** How many ayat the surah has in this narration's count. */
  const total = useSignal<number | null>(null);
  useEffect(() => {
    total.value = null;
    if (hafs || !ayahKey) return;
    let alive = true;
    riwayaIndex(riwaya as Exclude<Riwaya, 'hafs'>)
      .then((ix) => alive && (total.value = ix.c[s - 1] ?? null))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [riwaya, s, !!ayahKey]);

  useEffect(() => {
    if (!ayahKey) return;
    let alive = true;
    text.value = '';
    tafsir.value = null;
    tafsirFailed.value = false;
    hafsKeys.value = hafs ? [ayahKey] : [];
    let keys: Promise<string[]>;
    if (hafs) {
      surahText(s)
        .then((d) => alive && (text.value = d.v[a - 1] ?? ''))
        .catch(() => {});
      keys = Promise.resolve([ayahKey]);
    } else {
      keys = riwayaPage(riwaya, page).then((d) => {
        const i = d.k.indexOf(ayahKey);
        if (alive) text.value = i >= 0 ? riwayaAyahText(d, i) : '';
        return i >= 0 ? d.h[i] : [];
      });
    }
    keys
      .then((ks) => {
        if (alive) hafsKeys.value = ks;
        if (!ks.length) throw new Error('no Hafs ayah');
        return Promise.all(
          ks.map((k) => fetchJSON<{ data: { text: string } }>(`https://api.alquran.cloud/v1/ayah/${k}/ar.muyassar`, { retries: 1 })),
        );
      })
      .then((rs) => alive && (tafsir.value = rs.map((r) => r.data.text)))
      .catch(() => alive && (tafsirFailed.value = true));
    return () => {
      alive = false;
    };
  }, [ayahKey, riwaya]);

  useEffect(() => {
    gharib.value = null;
    if (!ayahKey || !hafs) return;
    let alive = true;
    Promise.all([gharibSurah(s), gharibIndex(), surahText(s)])
      .then(([list, ix, t]) => {
        if (!alive) return;
        const verse = t.v[a - 1] ?? '';
        gharib.value = { key: ayahKey, list: ayahEntries(list, a), hit: word == null ? null : tappedWords(ix, ayahKey, verse, word) };
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [ayahKey, riwaya, word]);

  const hk = hafsKeys.value[0] ?? null;
  const [hs, ha] = hk ? parseKey(hk) : [s, a];
  const ref = hafs ? `[${c.ar}: ${arNum(a)}]` : `[${c.ar}: ${arNum(a)}، برواية ${riwayaName(riwaya)}]`;
  // Where the counts differ, say which Hafs ayah the tafsir is for.
  const mapped = hafsKeys.value;
  const counterpart =
    !hafs && mapped.length && (mapped.length > 1 || mapped[0] !== ayahKey)
      ? `تقابلها في رواية حفص ${mapped.length > 1 ? 'الآيتان' : 'الآية'} ${andList(mapped.map((k) => arNum(parseKey(k)[1])))}`
      : '';
  const marked = hk ? bookmarks.value.find((b) => b.key === hk) : undefined;

  // Bookmarks keep the Hafs key, so they open on the right ayah in every narration.
  const toggleMark = (label: string) => {
    if (!hk) return;
    if (marked && marked.label === label) {
      bookmarks.value = bookmarks.value.filter((b) => b.key !== hk);
      toast('أُزيلت العلامة');
      return;
    }
    bookmarks.value = [{ id: `b${Date.now()}`, page, key: hk, label, at: Date.now() }, ...bookmarks.value.filter((b) => b.key !== hk)];
    toast(`حُفظت في «${label}»`);
  };

  // Verse numbers are in the narration's count, so only its own recording can loop this one.
  const g = gharib.value?.key === ayahKey ? gharib.value : null;
  const hits = g?.hit ? entriesOn(g.list, g.hit) : [];
  const rest = g ? g.list.filter((e) => !hits.includes(e)) : [];
  /** The words the tapped word's meanings are on (a meaning may be on a phrase). */
  const hitRange: [number, number] | null = hits.length ? [Math.min(...hits.map((e) => e[1])), Math.max(...hits.map((e) => e[2]))] : null;
  const restWords = new Set(rest.map((e) => `${e[1]}-${e[2]}`)).size;

  const playingThisSurah = track.value?.kind === 'surah' && track.value.surah === s && track.value.riwaya === riwaya;

  return (
    <Sheet open={open} onClose={onClose} title={`سورة ${c.ar} · الآية ${arNum(a)}`}>
      <div class="ayah-sheet">
        {!hafs && <p class="ayah-sheet-riwaya">برواية {riwayaName(riwaya)}</p>}
        <p
          class="ayah-sheet-text quran-text"
          style={hafs ? undefined : { fontFamily: `${riwayaFontFamily(riwaya)}, var(--font-quran)` }}
        >
          {text.value ? <MarkedVerse text={text.value} hit={hitRange} /> : '…'} <span class="ayah-num">{arNum(a)}</span>
        </p>

        {hits.length > 0 && (
          <section class="gh-hit" aria-label="معنى الكلمة">
            <GharibList verse={text.value} entries={hits} />
          </section>
        )}
        {rest.length > 0 && (
          <details class="gh-more">
            <summary>
              {hits.length ? 'معاني كلمات أخرى في الآية' : 'معاني الكلمات'}
              <span class="gh-more-count">{arNum(restWords)}</span>
            </summary>
            <div class="gh-more-body">
              <GharibList verse={text.value} entries={rest} />
            </div>
          </details>
        )}
        {g && g.list.length > 0 && <GharibCredit />}

        <div class="ayah-actions">
          {/* In a voice of this narration: the key is in its count. */}
          <button
            class="ayah-action"
            onClick={() => {
              void playSurah(s, { ayah: a, riwaya });
              onClose();
            }}
          >
            <Icon name="play" size={18} />
            <span>استمع من هنا</span>
          </button>
          <button
            class="ayah-action"
            onClick={() => {
              if (playingThisSurah) loopAyah(a, 3, s);
              else void playSurah(s, { ayah: a, riwaya }).then((ok) => ok && loopAyah(a, 3, s));
              onClose();
            }}
          >
            <Icon name="repeatOne" size={18} />
            <span>كرّر ٣ مرات</span>
          </button>
          <button class="ayah-action" onClick={() => copyText(`﴿${text.value}﴾ ${ref}`, 'نُسخت الآية')}>
            <Icon name="copy" size={18} />
            <span>نسخ</span>
          </button>
          <button class="ayah-action" onClick={() => shareText(`﴿${text.value}﴾ ${ref}`)}>
            <Icon name="share" size={18} />
            <span>مشاركة</span>
          </button>
        </div>

        <div class="ayah-marks" role="group" aria-label="حفظ علامة">
          <Icon name={marked ? 'bookmarkFill' : 'bookmark'} size={18} class="ayah-marks-icon" />
          {LABELS.map((l) => (
            <button
              key={l}
              class={`chip${marked?.label === l ? ' active' : ''}`}
              onClick={() => toggleMark(l)}
              aria-pressed={marked?.label === l}
            >
              {l}
            </button>
          ))}
        </div>

        <section class="ayah-tafsir">
          <h3>التفسير الميسّر</h3>
          {counterpart && <p class="ayah-sheet-map">{counterpart}</p>}
          {counterpart && total.value && total.value !== c.verses && (
            <p class="ayah-sheet-map">
              آيات سورة {c.ar} في هذه الرواية {arNum(total.value)}، وفي رواية حفص {arNum(c.verses)}، لاختلاف المصاحف في عدّ رؤوس الآي.
            </p>
          )}
          {tafsir.value ? (
            tafsir.value.map((t, i) => <p key={i}>{t}</p>)
          ) : tafsirFailed.value ? (
            <p class="muted">التفسير غير متاح الآن (يحتاج اتصالاً بالإنترنت أول مرة).</p>
          ) : (
            <div class="skeleton-block">
              <div class="skeleton-line" />
              <div class="skeleton-line" style={{ width: '70%' }} />
            </div>
          )}
          <button
            class="btn btn-ghost btn-sm"
            onClick={() => {
              onClose();
              navigateAfterSheets(() => route(`/tafsir/${hs}?a=${ha}`));
            }}
          >
            تفاسير أخرى للآية
          </button>
        </section>
      </div>
    </Sheet>
  );
}
