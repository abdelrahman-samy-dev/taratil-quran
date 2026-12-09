import type { ComponentChildren } from 'preact';
import { Icon } from '../../ui/Icon';
import type { Occasion, Season } from './occasions';

/** Today's occasions (Friday, Ramadan, the Eids, a new month…) as small cards on Home. */
export function OccasionCards({ list }: { list: Occasion[] }) {
  if (!list.length) return null;
  return (
    <div class="occasions">
      {list.map((o) => (
        <section key={o.id} class={`occasion occasion-${o.id}`} aria-label={o.title}>
          <OccasionGlyph id={o.id} />
          <div class="occasion-text">
            {o.kicker && <p class="occasion-kicker">{o.kicker}</p>}
            <h2 class="occasion-title">{o.title}</h2>
            <p class="occasion-body">{o.text}</p>
            <div class="occasion-links">
              {o.links.map((l) => (
                <a key={l.href} class="chip" href={l.href}>
                  <Icon name={l.icon} size={14} /> {l.label}
                </a>
              ))}
            </div>
          </div>
        </section>
      ))}
    </div>
  );
}

/** A crescent for the months, a lantern for Ramadan, a dome for Friday and the Eids. */
function OccasionGlyph({ id }: { id: string }) {
  const lantern = id === 'ramadan' || id === 'ramadan-soon';
  const dome = id === 'friday' || id.startsWith('eid') || id === 'arafah' || id === 'dhulhijjah';
  return (
    <svg class="occasion-glyph" viewBox="0 0 48 48" aria-hidden="true">
      {lantern ? (
        <g fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">
          <path d="M24 3v5M20 8h8l3 5H17z" />
          <path d="M17 13h14l3 9-3 13H17l-3-13z" />
          <path d="M24 13v22M14 22h20" opacity=".55" />
          <path d="M19 35h10l-2 5h-6zM24 40v4" />
          <circle cx="24" cy="24" r="3" fill="var(--saffron)" stroke="none" />
        </g>
      ) : dome ? (
        <g fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">
          <path d="M24 4v5" />
          <path d="M11 40V27c0-8 6-13 13-17 7 4 13 9 13 17v13z" />
          <path d="M6 44h36M20 40v-7a4 4 0 0 1 8 0v7" />
          <circle cx="24" cy="4" r="1.6" fill="var(--saffron)" stroke="none" />
        </g>
      ) : (
        <g>
          <path d="M30 6a18 18 0 1 0 12 30A15 15 0 1 1 30 6z" fill="currentColor" />
          <circle cx="36" cy="14" r="2.4" fill="var(--saffron)" />
        </g>
      )}
    </svg>
  );
}

const BUNTING = ['#d9a032', '#c2412d', '#fbf6ea', '#3d5fc4', '#2f9e8f'];
const SWAG = 140;
/** Height of the rope at x within one swag (a gentle curve between two hooks). */
const rope = (x: number) => {
  const t = (((x % SWAG) + SWAG) % SWAG) / SWAG;
  return 6 + 32 * t * (1 - t);
};

/**
 * Bunting across the top of the hero, repeated swag by swag so it fits any
 * width; lanterns hang from it in Ramadan, crescents for the Eids. They hang
 * at the hero's left edge, behind the streak pill and clear of the words.
 */
export function SeasonDecor({ season }: { season: Season }) {
  const flags = [14, 42, 70, 98, 126].map((x, i) => {
    const y = rope(x);
    const tilt = Math.atan2(rope(x + 1) - y, 1);
    const dx = 7 * Math.cos(tilt);
    const dy = 7 * Math.sin(tilt);
    return (
      <path
        key={x}
        d={`M${x - dx} ${y - dy}L${x + dx} ${y + dy}L${x} ${y + 15}Z`}
        fill={BUNTING[i % BUNTING.length]}
        opacity="0.95"
      />
    );
  });
  return (
    <svg class={`season-decor season-${season}`} aria-hidden="true">
      <defs>
        <pattern id="season-bunting" width={SWAG} height="40" patternUnits="userSpaceOnUse">
          <path d={`M0 6Q${SWAG / 2} 22 ${SWAG} 6`} fill="none" stroke="#fbf6ea" stroke-opacity="0.8" stroke-width="1.2" />
          {flags}
        </pattern>
      </defs>
      <rect width="100%" height="40" fill="url(#season-bunting)" />
      {season === 'ramadan' ? (
        <>
          <Lantern x={30} drop={52} scale={1} delay={0} />
          <Lantern x={70} drop={40} scale={0.74} delay={1.1} />
          <Lantern x={112} drop={18} scale={0.6} delay={0.5} />
        </>
      ) : (
        <>
          <Crescent x={30} drop={50} scale={1} delay={0} />
          <Crescent x={70} drop={34} scale={0.72} delay={0.9} />
          <path class="season-spark" d="M112 40l2 4.5 4.5 2-4.5 2-2 4.5-2-4.5-4.5-2 4.5-2z" fill="#f6d48d" />
        </>
      )}
    </svg>
  );
}

/** A thread from the rope at x, with something hung from it that sways a little (not with reduced motion). */
function Hanging({ x, drop, delay, children }: { x: number; drop: number; delay: number; children: ComponentChildren }) {
  const top = rope(x);
  return (
    <g class="season-hang" style={{ transformOrigin: `${x}px ${top}px`, animationDelay: `-${delay}s` }}>
      <path d={`M${x} ${top}V${top + drop}`} stroke="#fbf6ea" stroke-opacity="0.8" stroke-width="1" />
      <g transform={`translate(${x} ${top + drop})`}>{children}</g>
    </g>
  );
}

/** A Ramadan fanous. */
function Lantern({ scale, ...p }: { x: number; drop: number; scale: number; delay: number }) {
  return (
    <Hanging {...p}>
      <g transform={`scale(${scale})`}>
        <path d="M-5 0h10l4 7h-18z" fill="#d9a032" />
        <path d="M-9 7h18l4 12-4 16h-18l-4-16z" fill="#2a2d63" stroke="#d9a032" stroke-width="2" stroke-linejoin="round" />
        <path d="M-5 11h10l2 8-2 11h-10l-2-11z" fill="#f6c766" opacity="0.95" />
        <path d="M0 11v19M-7 19h14" stroke="#c2412d" stroke-width="1.4" opacity="0.7" />
        <path d="M-6 35h12l-3 6h-6z" fill="#d9a032" />
        <circle cx="0" cy="44" r="1.8" fill="#d9a032" />
      </g>
    </Hanging>
  );
}

/** A gold crescent ornament for the Eids. */
function Crescent({ scale, ...p }: { x: number; drop: number; scale: number; delay: number }) {
  return (
    <Hanging {...p}>
      <g transform={`scale(${scale})`}>
        <circle cx="0" cy="2" r="2" fill="#d9a032" />
        <path d="M2 4a15 15 0 1 0 11 25 12 12 0 1 1-11-25z" fill="#f0c45a" stroke="#d9a032" stroke-width="1" />
      </g>
    </Hanging>
  );
}
