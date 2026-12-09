/** Small hand-built ornaments: the eight-point star (khatam), an arch lattice and dividers. */
import { useId } from 'preact/hooks';

export function starPath(cx: number, cy: number, r: number): string {
  const s = r / Math.SQRT2;
  const n = (v: number) => Math.round(v * 100) / 100;
  return (
    `M${n(cx - s)} ${n(cy - s)}H${n(cx + s)}V${n(cy + s)}H${n(cx - s)}Z` +
    `M${n(cx)} ${n(cy - r)}L${n(cx + r)} ${n(cy)}L${n(cx)} ${n(cy + r)}L${n(cx - r)} ${n(cy)}Z`
  );
}

/** Outline of an eight-point star as one closed polygon (for strokes). */
export function starOutline(cx: number, cy: number, r: number, inner = 0.76): string {
  const pts: string[] = [];
  for (let i = 0; i < 16; i++) {
    const a = (Math.PI / 8) * i - Math.PI / 2;
    const rr = i % 2 === 0 ? r : r * inner;
    pts.push(`${Math.round((cx + Math.cos(a) * rr) * 100) / 100} ${Math.round((cy + Math.sin(a) * rr) * 100) / 100}`);
  }
  return `M${pts.join('L')}Z`;
}

export function Khatam({ size = 16, class: cls, fill = 'currentColor' }: { size?: number; class?: string; fill?: string }) {
  return (
    <svg class={cls} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d={starPath(12, 12, 11)} fill={fill} />
    </svg>
  );
}

/** Interlocking pointed arches (like a field of Cairo domes), for card backgrounds. */
export const ARCH_SCALES =
  'M0 28C0 14 10 6 20 0C30 6 40 14 40 28M-20 14C-20 0 -10 -8 0 -14C10 -8 20 0 20 14M20 14C20 0 30 -8 40 -14C50 -8 60 0 60 14M-20 42C-20 28 -10 20 0 14C10 20 20 28 20 42M20 42C20 28 30 20 40 14C50 20 60 28 60 42';

export function ArchLattice({
  scale = 1,
  stroke = 'currentColor',
  opacity = 0.14,
  class: cls,
}: {
  scale?: number;
  stroke?: string;
  opacity?: number;
  class?: string;
}) {
  const id = useId();
  return (
    <svg class={`lattice${cls ? ` ${cls}` : ''}`} width="100%" height="100%" aria-hidden="true">
      <defs>
        <pattern id={id} width={40 * scale} height={28 * scale} patternUnits="userSpaceOnUse">
          <path d={ARCH_SCALES} transform={`scale(${scale})`} fill="none" stroke={stroke} stroke-width={1.1 / scale} />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} opacity={opacity} />
    </svg>
  );
}

/** ── ✦ ── : a centred star between two hairlines. */
export function StarRule({ class: cls }: { class?: string }) {
  return (
    <span class={`star-rule${cls ? ` ${cls}` : ''}`} aria-hidden="true">
      <i />
      <Khatam size={12} />
      <i />
    </span>
  );
}
