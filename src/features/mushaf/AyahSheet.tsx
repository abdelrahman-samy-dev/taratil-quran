import { useSignal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { loopAyah, playSurah, track } from '../../audio/player';
import { arNum } from '../../lib/arabic';
import { copyText, shareText } from '../../lib/device';
import { fetchJSON } from '../../lib/net';
import { chapter, parseKey, riwayaAyahText, riwayaIndex, riwayaName, riwayaPage, surahText } from '../../quran/data';
import type { Riwaya } from '../../state/prefs';
import { bookmarks } from '../../state/progress';
import { Icon } from '../../ui/Icon';
import { navigateAfterSheets, Sheet } from '../../ui/Sheet';
import { useLocation } from 'preact-iso';
import { toast } from '../../ui/toast';
import { riwayaFontFamily } from './fonts';

const LABELS = ['حفظ', 'تدبر', 'مراجعة', 'عام'];

interface Props {
  /** The tapped ayah, in the count of the narration on screen. */
  ayahKey: string | null;
  page: number;
  riwaya?: Riwaya;
  onClose: () => void;
}

const andList = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join('، ')} و${xs[xs.length - 1]}`);

export function AyahSheet({ ayahKey, page, riwaya = 'hafs', onClose }: Props) {
  const { route } = useLocation();
  const text = useSignal('');
  /** The Hafs ayat this one covers: tafsir, bookmarks and audio use the Hafs count. */
  const hafsKeys = useSignal<string[]>([]);
  const tafsir = useSignal<string[] | null>(null);
  const tafsirFailed = useSignal(false);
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
  const playingThisSurah = track.value?.kind === 'surah' && track.value.surah === s && track.value.riwaya === riwaya;

  return (
    <Sheet open={open} onClose={onClose} title={`سورة ${c.ar} · الآية ${arNum(a)}`}>
      <div class="ayah-sheet">
        {!hafs && <p class="ayah-sheet-riwaya">برواية {riwayaName(riwaya)}</p>}
        <p
          class="ayah-sheet-text quran-text"
          style={hafs ? undefined : { fontFamily: `${riwayaFontFamily(riwaya)}, var(--font-quran)` }}
        >
          {text.value || '…'} <span class="ayah-num">{arNum(a)}</span>
        </p>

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
