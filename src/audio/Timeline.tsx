import { useRef } from 'preact/hooks';
import { photoFor } from '../data/photos';
import { arNum } from '../lib/arabic';
import { Icon } from '../ui/Icon';
import type { Shelf } from './featured';

function gapLabel(years: number): string {
  if (years === 1) return 'بعد عام';
  if (years === 2) return 'بعد عامين';
  if (years <= 10) return `بعد ${arNum(years)} أعوام`;
  return `بعد ${arNum(years)} عامًا`;
}

/**
 * The masters of the Egyptian school standing on one line, by year of birth.
 * `onOpen` opens the reciter sheet; without it each figure links to /listen.
 */
export function Timeline({
  shelf,
  current,
  onOpen,
  compact,
}: {
  shelf: Shelf;
  current?: number;
  onOpen?: (id: number) => void;
  compact?: boolean;
}) {
  const track = useRef<HTMLDivElement>(null);
  const scroll = (dir: 1 | -1) => track.current?.scrollBy({ left: -dir * track.current.clientWidth * 0.8, behavior: 'smooth' });
  const items = shelf.reciters.filter((r) => r.years && r.name);

  return (
    <section class={`tl${compact ? ' tl-compact' : ''}`} aria-labelledby={`tl-${shelf.id}`}>
      <header class="shelf-head">
        <div>
          <p class="tl-kicker">على خط واحد</p>
          <h2 class="shelf-title" id={`tl-${shelf.id}`}>
            {shelf.title}
          </h2>
          <p class="shelf-note">{shelf.note}</p>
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
      <div class="tl-track" ref={track}>
        {items.map((r, i) => {
          const [born, died] = r.years!;
          const prev = items[i - 1]?.years?.[0];
          const photo = photoFor(r.reciterId);
          const body = (
            <>
              <span class={`tl-stage${photo ? ' has-photo' : ''}`} aria-hidden="true">
                {photo ? (
                  <span class="tl-portrait">
                    <img src={photo} alt="" width={360} height={450} loading="lazy" decoding="async" />
                  </span>
                ) : (
                  <span class="tl-monogram">{r.name!.split(' ').pop()}</span>
                )}
              </span>
              <span class="tl-rail" aria-hidden="true">
                {prev !== undefined && <span class="tl-gap">{gapLabel(born - prev)}</span>}
              </span>
              <span class="tl-year">{arNum(born)}</span>
              <span class="tl-name">{r.name}</span>
              <span class="tl-span">
                {arNum(born)} — {arNum(died)}
              </span>
              {r.note && !compact && <span class="tl-note">{r.note}</span>}
            </>
          );
          const cls = `tl-item${current === r.reciterId ? ' is-current' : ''}`;
          const label = `${r.name}، ${born}–${died}`;
          return onOpen ? (
            <button key={r.reciterId} class={cls} onClick={() => onOpen(r.reciterId)} aria-label={label}>
              {body}
            </button>
          ) : (
            <a key={r.reciterId} class={cls} href={`/listen?r=${r.reciterId}`} aria-label={label}>
              {body}
            </a>
          );
        })}
      </div>
    </section>
  );
}
