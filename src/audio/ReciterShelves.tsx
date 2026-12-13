import { useSignal } from '@preact/signals';
import { useRef } from 'preact/hooks';
import { arNum } from '../lib/arabic';
import { prefs } from '../state/prefs';
import { Cover } from '../ui/art/Cover';
import { Icon } from '../ui/Icon';
import { Sheet } from '../ui/Sheet';
import { tilt } from '../ui/tilt';
import { SHELVES, toneFor, yearsFor, type FeaturedReciter } from './featured';
import { photoFor } from '../data/photos';
import { Timeline } from './Timeline';
import { currentAyah, playSurah, track } from './player';
import { favoriteReciters, findRecitation, recitations, recitationsError, setReciter, styleLabel, toggleFavorite, type Recitation } from './reciters';

export function recitationsOf(reciterId: number): Recitation[] {
  return recitations.value.filter((r) => r.reciterId === reciterId);
}

function yearsLabel(y?: [number, number]) {
  return y ? `${arNum(y[0])} — ${arNum(y[1])}` : undefined;
}

/** Pick a recitation, and keep playing the same surah in the new voice. */
export function chooseRecitation(r: Recitation) {
  setReciter(r);
  const cur = track.value;
  if (cur?.kind === 'surah' && r.surahs.has(cur.surah)) {
    void playSurah(cur.surah, { recitationId: r.id, ayah: currentAyah.value || undefined });
  }
}

/** `?r=<reciterId>` (from the home timeline) opens that reciter's sheet once. */
function reciterFromUrl(): number | null {
  if (typeof location === 'undefined') return null;
  const id = Number(new URLSearchParams(location.search).get('r'));
  return Number.isInteger(id) && id > 0 ? id : null;
}

export function ReciterShelves() {
  const open = useSignal<number | null>(reciterFromUrl());
  const current = findRecitation(prefs.value.reciter)?.reciterId;
  const onOpen = (id: number) => (open.value = id);
  const close = () => {
    open.value = null;
    if (location.search.includes('r=')) history.replaceState(history.state, '', location.pathname);
  };

  return (
    <>
      {SHELVES.map((s) => {
        // The masters stand on a timeline; it is drawn from static data, so it shows at once.
        if (s.id === 'egypt') return <Timeline key={s.id} shelf={s} current={current} onOpen={onOpen} />;
        if (!recitations.value.length) return recitationsError.value ? null : <ShelvesSkeleton key={s.id} />;
        const items = s.reciters.map((f) => ({ f, recs: recitationsOf(f.reciterId) })).filter((x) => x.recs.length);
        if (!items.length) return null;
        return <Shelf key={s.id} title={s.title} note={s.note} items={items} current={current} onOpen={onOpen} />;
      })}
      <ReciterSheet reciterId={open.value} onClose={close} />
    </>
  );
}

function Shelf({
  title,
  note,
  items,
  current,
  onOpen,
}: {
  title: string;
  note: string;
  items: { f: FeaturedReciter; recs: Recitation[] }[];
  current?: number;
  onOpen: (id: number) => void;
}) {
  const track = useRef<HTMLDivElement>(null);
  const scroll = (dir: 1 | -1) => {
    const el = track.current;
    if (!el) return;
    // RTL: "next" moves toward the end (left), which is a negative scrollLeft.
    el.scrollBy({ left: -dir * el.clientWidth * 0.8, behavior: 'smooth' });
  };
  return (
    <section class="shelf">
      <header class="shelf-head">
        <div>
          <h2 class="shelf-title">{title}</h2>
          <p class="shelf-note">{note}</p>
        </div>
        <div class="shelf-arrows">
          <button class="icon-btn" onClick={() => scroll(-1)} aria-label="السابق">
            <Icon name="chevronRight" size={20} />
          </button>
          <button class="icon-btn" onClick={() => scroll(1)} aria-label="التالي">
            <Icon name="chevronLeft" size={20} />
          </button>
        </div>
      </header>
      <div class="shelf-track" ref={track}>
        {items.map(({ f, recs }) => (
          <button
            key={f.reciterId}
            ref={tilt(8)}
            class={`shelf-item${current === f.reciterId ? ' is-current' : ''}`}
            onClick={() => onOpen(f.reciterId)}
            aria-label={`${recs[0].name}${f.years ? `، ${f.years[0]}–${f.years[1]}` : ''}`}
          >
            <Cover seed={f.reciterId} tone={f.tone} photo={photoFor(f.reciterId)} name={recs[0].name} sub={yearsLabel(f.years) ?? `${arNum(recs.length)} ${recs.length > 2 ? 'تسجيلات' : recs.length === 2 ? 'تسجيلان' : 'تسجيل'}`}>
              {current === f.reciterId && (
                <span class="cover-flag">
                  <Icon name="check" size={12} /> قارئك
                </span>
              )}
            </Cover>
            <span class="shelf-shadow" aria-hidden="true" />
          </button>
        ))}
      </div>
    </section>
  );
}

function ShelvesSkeleton() {
  return (
    <section class="shelf" aria-busy="true" aria-label="جارٍ تحميل القراء">
      <div class="shelf-head">
        <span class="skeleton-line" style={{ width: '40%', height: '22px' }} />
      </div>
      <div class="shelf-track">
        {Array.from({ length: 6 }, (_, i) => (
          <span key={i} class="shelf-item">
            <span class="cover cover-md skeleton" />
          </span>
        ))}
      </div>
    </section>
  );
}

export function ReciterSheet({ reciterId, onClose }: { reciterId: number | null; onClose: () => void }) {
  const recs = reciterId ? recitationsOf(reciterId) : [];
  const first = recs[0];
  const years = reciterId ? yearsFor(reciterId) : undefined;
  const selected = prefs.value.reciter;
  return (
    <Sheet open={!!reciterId && !!first} onClose={onClose} title={first?.name ?? ''} class="reciter-sheet">
      {first && reciterId && (
        <div class="rs">
          <div class="rs-cover" ref={tilt(7)}>
            <Cover seed={reciterId} tone={toneFor(reciterId)} photo={photoFor(reciterId)} name={first.name} sub={yearsLabel(years)} size="lg" />
          </div>
          <div class="rs-body">
            <p class="rs-count">
              {recs.length === 1
                ? 'تسجيل واحد متاح'
                : `${arNum(recs.length)} ${recs.length === 2 ? 'تسجيلان متاحان' : 'تسجيلات متاحة'}`}
            </p>
            <ul class="rs-list">
              {recs.map((r) => {
                const on = r.id === selected;
                const fav = favoriteReciters.value.includes(r.id);
                const firstSurah = r.surahs.has(1) ? 1 : Math.min(...r.surahs);
                return (
                  <li key={r.id} class={`rs-item${on ? ' on' : ''}`}>
                    <div class="rs-item-text">
                      <strong>{styleLabel(r) || 'مرتل'}</strong>
                      <span>
                        {r.surahs.size < 114 ? `${arNum(r.surahs.size)} سورة` : 'المصحف كاملًا'}
                        {r.timed && (
                          <span class="tag tag-accent">
                            <Icon name="zap" size={11} /> تظليل دقيق
                          </span>
                        )}
                      </span>
                    </div>
                    <div class="rs-item-actions">
                      <button
                        class={`icon-btn fav${fav ? ' on' : ''}`}
                        onClick={() => toggleFavorite(r.id)}
                        aria-pressed={fav}
                        aria-label={fav ? 'إزالة من المفضلة' : 'إضافة للمفضلة'}
                      >
                        <Icon name="star" size={18} fill={fav} />
                      </button>
                      <button class="btn btn-sm btn-ghost" onClick={() => void playSurah(firstSurah, { recitationId: r.id })}>
                        <Icon name="play" size={14} /> استمع
                      </button>
                      <button
                        class={`btn btn-sm${on ? ' btn-deep' : ''}`}
                        onClick={() => {
                          chooseRecitation(r);
                          onClose();
                        }}
                        aria-pressed={on}
                      >
                        {on ? (
                          <>
                            <Icon name="check" size={14} /> قارئك
                          </>
                        ) : (
                          'اختر'
                        )}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}
    </Sheet>
  );
}
