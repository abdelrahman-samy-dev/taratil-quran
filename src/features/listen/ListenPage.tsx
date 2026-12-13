import { photoFor } from '../../data/photos';
import { useSignal } from '@preact/signals';
import { useEffect, useMemo } from 'preact/hooks';
import { AddToListSheet } from '../../audio/AddToList';
import type { QueueItem } from '../../audio/library';
import { batchDownload, downloadRecitation, downloadState, removeDownloadSoftly } from '../../audio/offline';
import {
  currentAyah,
  fullPlayerOpen,
  isPlaying,
  lastSession,
  playSurah,
  resumeLast,
  status,
  toggle,
  track,
} from '../../audio/player';
import { toneFor } from '../../audio/featured';
import { ReciterPicker } from '../../audio/ReciterPicker';
import { chooseRecitation, ReciterShelves } from '../../audio/ReciterShelves';
import {
  findRecitation,
  loadRecitations,
  recitations,
  recitationsError,
  styleLabel,
  surahUrl,
} from '../../audio/reciters';
import { arNum, normalizeArabic, parseArNum, plural } from '../../lib/arabic';
import { clock } from '../../lib/format';
import { chapter, chapters, placeLabel } from '../../quran/data';
import { prefs } from '../../state/prefs';
import { CoverBadge } from '../../ui/art/Cover';
import { starOutline } from '../../ui/art/Ornaments';
import { Icon } from '../../ui/Icon';
import { ErrorState, PageHeader, Segmented } from '../../ui/kit';
import { BatchBar } from './BatchBar';
import { type BulkRequest, BulkDownloadSheet } from './BulkDownloadSheet';
import { ListenTabs } from './ListenTabs';
import './listen.css';

const STAR = starOutline(20, 20, 18.5, 0.8);
const searchIndex = chapters.map((c) => normalizeArabic(`${c.ar} ${c.en}`));
type Filter = 'all' | 'makkah' | 'madinah' | 'offline';

export default function ListenPage() {
  const pick = useSignal(false);
  const q = useSignal('');
  const filter = useSignal<Filter>('all');
  const adding = useSignal<QueueItem | null>(null);
  /** Choosing surahs to download together, and the ones chosen. */
  const selecting = useSignal(false);
  const selected = useSignal<ReadonlySet<number>>(new Set());
  const bulk = useSignal<BulkRequest | null>(null);

  useEffect(() => {
    void loadRecitations().catch(() => {});
  }, []);

  const rec = findRecitation(prefs.value.reciter);

  // Another voice: what was chosen was chosen for the one before.
  useEffect(() => {
    selected.value = new Set();
  }, [rec?.id]);
  const t = track.value;
  const playingSurah = t?.kind === 'surah' && t.recitation.id === rec?.id ? t.surah : 0;

  const list = useMemo(() => {
    const raw = q.value.trim();
    const n = parseArNum(raw);
    const nq = normalizeArabic(raw);
    return chapters.filter((c, i) => {
      if (raw && (Number.isNaN(n) ? !searchIndex[i].includes(nq) : !String(c.id).startsWith(String(n)))) return false;
      if (filter.value === 'makkah' || filter.value === 'madinah') return c.place === filter.value;
      if (filter.value === 'offline') return !!rec && downloadState.value[surahUrl(rec, c.id)] === 'done';
      return true;
    });
  }, [q.value, filter.value, rec, downloadState.value]);

  /** Surahs of this voice still to download. */
  const missing = rec ? chapters.filter((c) => rec.surahs.has(c.id) && downloadState.value[surahUrl(rec, c.id)] !== 'done').map((c) => c.id) : [];
  const canPick = (id: number) => !!rec && rec.surahs.has(id) && downloadState.value[surahUrl(rec, id)] === undefined;
  const pickable = list.filter((c) => canPick(c.id)).map((c) => c.id);
  const allPicked = pickable.length > 0 && pickable.every((id) => selected.value.has(id));
  const togglePick = (id: number) => {
    const next = new Set(selected.value);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    selected.value = next;
  };
  const endSelecting = () => {
    selecting.value = false;
    selected.value = new Set();
  };

  const last = lastSession.value;
  const showResume = last && !t && findRecitation(last.recitation);

  return (
    <div class="listen">
      <PageHeader
        banner="domes"
        kicker="مجلس التلاوة"
        title="الاستماع للقرآن"
        subtitle="أكثر من مئتي قارئ بتسجيلاتهم الكاملة، والآية تتظلل أمامك مع التلاوة"
      />
      <ListenTabs current="all" />

      <div class="listen-top">
        <button class="reciter-card" onClick={() => (pick.value = true)} aria-haspopup="dialog">
          {rec ? (
            <CoverBadge seed={rec.reciterId} tone={toneFor(rec.reciterId)} size={54} photo={photoFor(rec.reciterId)} />
          ) : (
            <span class="reciter-avatar" aria-hidden="true">
              <Icon name="mic" size={22} />
            </span>
          )}
          <span class="reciter-text">
            <span class="reciter-label">القارئ</span>
            <span class="reciter-name">{rec ? rec.name : recitationsError.value ? 'تعذر تحميل القراء' : 'جارٍ التحميل…'}</span>
            {rec && (
              <span class="reciter-style">
                {styleLabel(rec)}
                {rec.timed && (
                  <span class="tag tag-accent">
                    <Icon name="zap" size={11} /> تظليل دقيق
                  </span>
                )}
              </span>
            )}
          </span>
          <span class="btn btn-sm btn-saffron">كل القرّاء</span>
        </button>
        {recitationsError.value && !recitations.value.length && (
          <ErrorState text="تعذر تحميل قائمة القراء. تحقق من اتصالك بالإنترنت." onRetry={() => void loadRecitations().catch(() => {})} />
        )}

        {showResume && (
          <button class="resume-card card" onClick={resumeLast}>
            <span class="resume-icon">
              <Icon name="play" size={18} />
            </span>
            <span class="reciter-text">
              <span class="reciter-label">تابع الاستماع</span>
              <span class="reciter-name">سورة {chapter(last.surah).ar}</span>
              <span class="reciter-style">
                {findRecitation(last.recitation)?.name} · من <span class="ltr-num">{clock(last.time)}</span>
              </span>
            </span>
          </button>
        )}
      </div>

      <ReciterShelves />

      <h2 class="section-title listen-surahs-title">السور</h2>
      <div class="listen-tools">
        <label class="search-field">
          <Icon name="search" size={18} />
          <input
            type="search"
            placeholder="ابحث عن سورة بالاسم أو الرقم…"
            value={q.value}
            onInput={(e) => (q.value = e.currentTarget.value)}
            aria-label="ابحث عن سورة"
          />
        </label>
        <Segmented<Filter>
          label="تصفية السور"
          value={filter.value}
          onChange={(v) => (filter.value = v)}
          scroll
          options={[
            { value: 'all', label: 'الكل' },
            { value: 'makkah', label: 'مكية' },
            { value: 'madinah', label: 'مدنية' },
            { value: 'offline', label: 'المحمّلة' },
          ]}
        />
      </div>

      {rec && (
        <div class="listen-bulk">
          {missing.length ? (
            <button
              type="button"
              class="btn btn-sm btn-outline"
              disabled={!!batchDownload.value}
              onClick={() => (bulk.value = { surahs: [...rec.surahs].sort((x, y) => x - y), whole: true })}
            >
              <Icon name="download" size={16} /> {rec.surahs.size === 114 ? 'حمّل المصحف كاملًا' : 'حمّل كل السور المتاحة'}
            </button>
          ) : (
            <span class="listen-bulk-done">
              <Icon name="checkCircle" size={16} /> السور كلها محمّلة بصوت هذا القارئ
            </span>
          )}
          {missing.length > 0 && (
            <button
              type="button"
              class={`btn btn-sm btn-ghost${selecting.value ? ' active' : ''}`}
              aria-pressed={selecting.value}
              onClick={() => (selecting.value ? endSelecting() : (selecting.value = true))}
            >
              <Icon name="check" size={16} /> حدّد سورًا لتحميلها
            </button>
          )}
        </div>
      )}

      {/* The surahs are local: they stay listed when the reciters can't load, just not playable. */}
      <ul class={`surah-grid${selecting.value ? ' selecting' : ''}`} aria-label="السور">
        {list.map((c) => {
          const offline = !rec && recitationsError.value;
          const available = !offline && (!rec || rec.surahs.has(c.id));
          const url = rec ? surahUrl(rec, c.id) : '';
          const dl = url ? downloadState.value[url] : undefined;
          const active = playingSurah === c.id;
          if (selecting.value && rec) {
            const on = selected.value.has(c.id);
            const can = canPick(c.id);
            return (
              <li key={c.id} class={`surah-card card${on ? ' picked' : ''}${available ? '' : ' unavailable'}`}>
                <button
                  type="button"
                  class="surah-main"
                  role="checkbox"
                  aria-checked={on}
                  disabled={!can}
                  onClick={() => togglePick(c.id)}
                >
                  <span class={`sel-box${on ? ' on' : ''}${dl === 'done' ? ' done' : ''}`} aria-hidden="true">
                    {(on || dl === 'done') && <Icon name="check" size={16} />}
                  </span>
                  <span class="surah-text">
                    <span class="surah-name display">سورة {c.ar}</span>
                    <span class="surah-meta">
                      {!available
                        ? 'غير متاحة بصوت هذا القارئ'
                        : dl === 'done'
                          ? 'محمّلة'
                          : typeof dl === 'number'
                            ? `يجري تحميلها ${arNum(Math.round(dl * 100))}٪`
                            : `${placeLabel(c)} · ${plural(c.verses, 'آية واحدة', 'آيتان', 'آيات', 'آية')}`}
                    </span>
                  </span>
                </button>
              </li>
            );
          }
          return (
            <li key={c.id} class={`surah-card card${active ? ' active' : ''}${available ? '' : ' unavailable'}`}>
              <button
                class="surah-main"
                disabled={!available}
                onClick={() => (active ? toggle() : playSurah(c.id))}
                aria-label={`${active && isPlaying.value ? 'إيقاف' : 'تشغيل'} سورة ${c.ar}`}
              >
                <span class="surah-num">
                  <svg viewBox="0 0 40 40" aria-hidden="true">
                    <path d={STAR} />
                  </svg>
                  <span>{active ? <EqualizerOrPlay /> : arNum(c.id)}</span>
                </span>
                <span class="surah-text">
                  <span class="surah-name display">سورة {c.ar}</span>
                  <span class="surah-meta">
                    {available ? (
                      <>
                        {placeLabel(c)} · {plural(c.verses, 'آية واحدة', 'آيتان', 'آيات', 'آية')}
                        {active && currentAyah.value > 0 && <> · الآية {arNum(currentAyah.value)}</>}
                      </>
                    ) : offline ? (
                      <>
                        {placeLabel(c)} · {plural(c.verses, 'آية واحدة', 'آيتان', 'آيات', 'آية')}
                      </>
                    ) : (
                      'غير متاحة بصوت هذا القارئ'
                    )}
                  </span>
                </span>
              </button>
              {available && rec && (
                <button
                  class="icon-btn"
                  onClick={() => (adding.value = { rec: rec.id, surah: c.id })}
                  aria-label={`أضف سورة ${c.ar} إلى قائمة`}
                  title="أضف إلى قائمة"
                >
                  <Icon name="listPlus" size={18} />
                </button>
              )}
              {available && rec && (
                <button
                  class={`icon-btn dl-btn${dl === 'done' ? ' on' : ''}`}
                  onClick={() => (dl === 'done' ? removeDownloadSoftly(url, `سورة ${c.ar}`) : downloadRecitation(rec, c.id))}
                  disabled={typeof dl === 'number'}
                  aria-label={dl === 'done' ? `حذف تحميل سورة ${c.ar}` : `تحميل سورة ${c.ar} للاستماع بدون إنترنت`}
                  title={dl === 'done' ? 'محمّلة — اضغط للحذف' : 'تحميل للاستماع بدون إنترنت'}
                >
                  {typeof dl === 'number' ? (
                    <span class="dl-pct">{arNum(Math.round(dl * 100))}٪</span>
                  ) : (
                    <Icon name={dl === 'done' ? 'checkCircle' : 'download'} size={18} />
                  )}
                </button>
              )}
              {active && (
                <button class="icon-btn" onClick={() => (fullPlayerOpen.value = true)} aria-label="فتح المشغل الكامل">
                  <Icon name="maximize" size={18} />
                </button>
              )}
            </li>
          );
        })}
        {!list.length && (
          <li class="surah-empty">
            {filter.value === 'offline' ? 'لم تحمّل أي سورة بصوت هذا القارئ بعد.' : 'لا توجد سورة بهذا الاسم.'}
          </li>
        )}
        </ul>

      {/* Kept in view above the bottom bar and the player while the list scrolls. */}
      <div class="listen-dock">
        <BatchBar />
        {selecting.value && rec && (
          <div class="sel-bar card" role="region" aria-label="تحديد السور للتحميل">
            <span class="sel-count" aria-live="polite">
              {selected.value.size ? `المحدد: ${plural(selected.value.size, 'سورة واحدة', 'سورتان', 'سور', 'سورة')}` : 'اختر السور التي تريد تحميلها'}
            </span>
            <span class="sel-acts">
              {pickable.length > 0 && (
                <button
                  type="button"
                  class="btn btn-ghost btn-sm"
                  onClick={() => {
                    const next = new Set(selected.value);
                    for (const id of pickable) {
                      if (allPicked) next.delete(id);
                      else next.add(id);
                    }
                    selected.value = next;
                  }}
                >
                  {allPicked ? 'إلغاء تحديد الكل' : 'تحديد الكل'}
                </button>
              )}
              <button
                type="button"
                class="btn btn-primary btn-sm"
                disabled={!selected.value.size || !!batchDownload.value}
                onClick={() => (bulk.value = { surahs: [...selected.value].sort((x, y) => x - y), whole: false })}
              >
                <Icon name="download" size={16} /> حمّل المحدد
              </button>
              <button type="button" class="icon-btn" onClick={endSelecting} aria-label="إنهاء التحديد" title="إنهاء التحديد">
                <Icon name="x" size={18} />
              </button>
            </span>
          </div>
        )}
      </div>

      <BulkDownloadSheet
        rec={rec ?? null}
        request={bulk.value}
        onClose={() => (bulk.value = null)}
        onStart={endSelecting}
      />

      <AddToListSheet item={adding.value} onClose={() => (adding.value = null)} />

      <ReciterPicker
        open={pick.value}
        onClose={() => (pick.value = false)}
        onPick={(r) => {
          chooseRecitation(r);
          pick.value = false;
        }}
      />
    </div>
  );
}

function EqualizerOrPlay() {
  if (status.value === 'loading') return <span class="spinner" aria-hidden="true" />;
  if (status.value === 'playing')
    return (
      <span class="eq" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
    );
  return <Icon name="play" size={16} />;
}
