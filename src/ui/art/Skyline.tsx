/**
 * A hand-built Cairo skyline: Mamluk minarets and domes over the Nile, with a
 * felucca and two date palms. Flat print colours on four depth planes; the sky
 * follows the prayer day (see sky.ts). No people, no living beings.
 */
import { useEffect, useRef } from 'preact/hooks';
import { SKY, type SkyPhase } from './sky';

const W = 600;
const H = 320;
const BASE = 262;

const f = (n: number) => Math.round(n * 10) / 10;

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function rect(x: number, y: number, w: number, h: number) {
  return `M${f(x)} ${f(y)}h${f(w)}v${f(h)}h${f(-w)}Z`;
}

/** Mamluk minaret: three tiers with balconies, a pavilion and a bulb finial. */
function minaret(x: number, base: number, h: number, w: number) {
  const y1 = base - h * 0.42;
  const y2 = base - h * 0.68;
  const y3 = base - h * 0.84;
  const top = base - h;
  let d = rect(x - w / 2, y1, w, base - y1);
  d += rect(x - w * 0.85, y1 - 3, w * 1.7, 3.2);
  d += rect(x - w * 0.4, y2, w * 0.8, y1 - y2);
  d += rect(x - w * 0.72, y2 - 3, w * 1.44, 3.2);
  d += rect(x - w * 0.3, y3, w * 0.6, y2 - y3);
  d += rect(x - w * 0.45, y3 - 2, w * 0.9, 2.2);
  const bw = w * 0.36;
  const by = y3 - 2;
  d += `M${f(x - bw)} ${f(by)}C${f(x - bw * 1.5)} ${f(by - w * 0.55)} ${f(x - bw * 0.2)} ${f(by - w * 0.75)} ${f(x)} ${f(top + 6)}C${f(x + bw * 0.2)} ${f(by - w * 0.75)} ${f(x + bw * 1.5)} ${f(by - w * 0.55)} ${f(x + bw)} ${f(by)}Z`;
  d += rect(x - 0.6, top - 2, 1.2, 9);
  return d;
}

/** Slightly pointed Cairene dome on a drum. */
function dome(cx: number, base: number, r: number) {
  let d = `M${f(cx - r)} ${f(base)}C${f(cx - r)} ${f(base - r * 0.95)} ${f(cx - r * 0.35)} ${f(base - r * 1.3)} ${f(cx)} ${f(base - r * 1.55)}C${f(cx + r * 0.35)} ${f(base - r * 1.3)} ${f(cx + r)} ${f(base - r * 0.95)} ${f(cx + r)} ${f(base)}Z`;
  d += rect(cx - r * 1.08, base, r * 2.16, r * 0.42);
  d += rect(cx - 0.7, base - r * 1.55 - 9, 1.4, 10);
  return d;
}

function cresting(x0: number, x1: number, y: number) {
  let d = '';
  for (let x = x0; x < x1 - 4; x += 7) d += `M${x} ${y}v-3.5l2.5-2.5l2.5 2.5v3.5Z`;
  return d;
}

function archWin(x: number, y: number, w: number, h: number) {
  const r = w / 2;
  return `M${f(x - r)} ${f(y + h)}V${f(y + r)}A${r} ${r} 0 0 1 ${f(x + r)} ${f(y + r)}V${f(y + h)}Z`;
}

function palm(x: number, base: number, h: number, lean: number) {
  const cx = x + lean;
  const cy = base - h;
  let d = `M${x - 3} ${base}C${x - 2} ${base - h * 0.4} ${f(x + lean * 0.4)} ${f(base - h * 0.75)} ${f(cx - 1.6)} ${f(cy)}h3.4C${f(x + lean * 0.4 + 3)} ${f(base - h * 0.75)} ${x + 3} ${base - h * 0.4} ${x + 3} ${base}Z`;
  const fronds: [number, number][] = [
    [-46, 14], [-38, -6], [-22, -20], [-4, -26], [16, -22], [34, -8], [44, 12], [28, 24], [-28, 26],
  ];
  for (const [dx, dy] of fronds) {
    const mx = cx + dx * 0.55;
    const my = cy + dy * 0.55 - 9;
    d += `M${f(cx)} ${f(cy)}Q${f(mx)} ${f(my)} ${f(cx + dx)} ${f(cy + dy)}Q${f(mx)} ${f(my + 6)} ${f(cx)} ${f(cy + 2)}Z`;
  }
  return d;
}

function felucca(x: number, y: number) {
  return (
    `M${x - 30} ${y - 2}Q${x} ${y + 10} ${x + 28} ${y - 4}L${x + 23} ${y + 3}Q${x} ${y + 12} ${x - 25} ${y + 4}Z` +
    rect(x - 3, y - 52, 1.8, 50) +
    `M${x - 1} ${y - 6}L${x + 26} ${y - 70}Q${x + 8} ${y - 34} ${x - 24} ${y - 10}Z`
  );
}

function crescent(cx: number, cy: number, r: number) {
  // Outer disc minus the same disc shifted right by d.
  const d = r * 0.5;
  const x = f(cx + d / 2);
  const h = f(Math.sqrt(r * r - (d * d) / 4));
  return `M${x} ${f(cy - h)}A${r} ${r} 0 1 0 ${x} ${f(cy + h)}A${r} ${r} 0 0 1 ${x} ${f(cy - h)}Z`;
}

/* The fixed geometry is built once. */
const FAR = (() => {
  const r = rng(7);
  let d = '';
  for (let x = -10; x < W + 10; ) {
    const w = 14 + r() * 26;
    const h = 14 + r() * 30;
    d += rect(x, BASE - h, w, h + 2);
    x += w - 2;
  }
  d += minaret(36, BASE - 10, 86, 7) + dome(84, BASE - 26, 16) + dome(126, BASE - 18, 10);
  d += minaret(452, BASE - 16, 104, 8) + dome(500, BASE - 30, 20) + minaret(560, BASE - 12, 74, 6) + dome(408, BASE - 22, 12);
  return d;
})();

const MID = (() => {
  let d = '';
  // Main mosque: wall, cresting, great dome and two minarets.
  d += rect(104, 206, 206, BASE - 206 + 2) + cresting(106, 308, 206);
  d += dome(236, 190, 36) + rect(196, 190, 80, 18);
  d += minaret(138, BASE, 194, 12) + minaret(306, BASE, 158, 11);
  // Neighbourhood to the left of the frame (east): houses and a small mosque.
  d += rect(344, 222, 46, 42) + rect(386, 232, 40, 32) + rect(420, 214, 36, 50) + cresting(420, 456, 214);
  d += dome(470, 214, 18) + rect(452, 214, 40, 50) + minaret(520, BASE, 118, 8) + rect(500, 236, 64, 28);
  d += rect(560, 226, 50, 38) + rect(0, 226, 58, 38) + rect(54, 236, 54, 28);
  return d;
})();

const WINDOWS = (() => {
  let d = '';
  for (let x = 120; x <= 296; x += 16) if (x < 222 || x > 250) d += archWin(x, 222, 6, 13);
  d += archWin(236, 214, 22, 48);
  for (const x of [356, 372, 398, 432, 444, 530, 546, 574, 22, 40, 72]) d += archWin(x, 240, 5, 9);
  return d;
})();

const NEAR = palm(24, BASE + 4, 106, 10) + palm(586, BASE + 4, 92, -12) + felucca(430, BASE + 26);

const STARS = (() => {
  const r = rng(31);
  return Array.from({ length: 46 }, (_, i) => ({ x: f(r() * W), y: f(r() * 170), s: f(0.6 + r() * 1.5), d: f((i % 7) * 0.6) }));
})();

const WAVES = (() => {
  const r = rng(11);
  return Array.from({ length: 18 }, () => ({ x: f(r() * W), y: f(BASE + 10 + r() * 52), w: f(10 + r() * 34) }));
})();

/** CSS custom properties that paint the sky behind the skyline. */
export function skyStyle(phase: SkyPhase): Record<string, string> {
  const c = SKY[phase];
  return { '--sky-top': c.top, '--sky-mid': c.mid, '--sky-bottom': c.bottom };
}

export function Skyline({ phase, class: cls }: { phase: SkyPhase; class?: string }) {
  const c = SKY[phase];
  const ref = useRef<SVGSVGElement>(null);

  // 2.5D: planes move at different rates with the pointer (fine pointers) and with scroll.
  useEffect(() => {
    const svg = ref.current;
    if (!svg || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const layers = Array.from(svg.querySelectorAll<SVGGElement>('[data-depth]')).map((g) => ({ g, k: Number(g.dataset.depth) }));
    let px = 0;
    let py = 0;
    let raf = 0;
    const apply = () => {
      raf = 0;
      const sy = Math.min(window.scrollY, 400);
      for (const { g, k } of layers) g.style.transform = `translate(${f(px * 14 * k)}px, ${f(py * 8 * k - sy * 0.06 * k)}px)`;
    };
    const queue = () => (raf ||= requestAnimationFrame(apply));
    const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
    const host = svg.parentElement!;
    const onMove = (e: PointerEvent) => {
      const b = host.getBoundingClientRect();
      px = (e.clientX - b.left) / b.width - 0.5;
      py = (e.clientY - b.top) / b.height - 0.5;
      queue();
    };
    const onLeave = () => {
      px = 0;
      py = 0;
      queue();
    };
    if (fine) {
      host.addEventListener('pointermove', onMove);
      host.addEventListener('pointerleave', onLeave);
    }
    window.addEventListener('scroll', queue, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      host.removeEventListener('pointermove', onMove);
      host.removeEventListener('pointerleave', onLeave);
      window.removeEventListener('scroll', queue);
    };
  }, []);

  const id = `sky-${phase}`;
  return (
    <svg
      ref={ref}
      class={`skyline${cls ? ` ${cls}` : ''}`}
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="xMidYMax meet"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={`${id}-b`}>
          <stop offset="0" stop-color={c.glow} stop-opacity="0.75" />
          <stop offset="1" stop-color={c.glow} stop-opacity="0" />
        </radialGradient>
      </defs>

      <g data-depth="0.12">
        {c.stars > 0 &&
          STARS.map((s, i) => (
            <circle
              key={i}
              class="sky-star"
              cx={s.x}
              cy={s.y}
              r={s.s}
              fill="#fff6dc"
              style={{ opacity: c.stars * (0.35 + (i % 5) * 0.13), animationDelay: `${s.d}s` }}
            />
          ))}
        {c.body !== 'none' && <circle cx={c.bx} cy={c.by} r={c.body === 'sun' ? 70 : 56} fill={`url(#${id}-b)`} />}
        {c.body === 'sun' && <circle cx={c.bx} cy={c.by} r={21} fill={c.glow} />}
        {c.body === 'moon' && <path d={crescent(c.bx, c.by, 17)} fill="#fff1cf" />}
      </g>

      <g data-depth="0.3">
        <path d={FAR} fill={c.far} />
      </g>

      <g data-depth="0.6">
        <path d={MID} fill={c.glow} opacity="0.22" transform="translate(-2.2 -1.6)" />
        <path d={MID} fill={c.mid2} />
        <path d={WINDOWS} fill={c.windows ? c.glow : c.near} opacity={c.windows ? 0.95 : 0.35} />
      </g>

      <g data-depth="1">
        <rect x="-20" y={BASE} width={W + 40} height={H - BASE + 20} fill={c.water} />
        <rect x="-20" y={BASE - 1} width={W + 40} height="3" fill={c.near} />
        {WAVES.map((w, i) => (
          <rect
            key={i}
            class="sky-wave"
            x={w.x}
            y={w.y}
            width={w.w}
            height="1.6"
            rx="0.8"
            fill={Math.abs(w.x - c.bx) < 90 && c.body !== 'none' ? c.glow : '#ffffff'}
            opacity={Math.abs(w.x - c.bx) < 90 && c.body !== 'none' ? 0.7 : 0.16}
            style={{ animationDelay: `${(i % 6) * 0.7}s` }}
          />
        ))}
        <path d={NEAR} fill={c.near} />
      </g>
    </svg>
  );
}
