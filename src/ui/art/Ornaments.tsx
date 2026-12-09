/** Small hand-built ornaments: the eight-point star (khatam), a star lattice and dividers. */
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

/** A repeating lattice of eight-point stars, for card backgrounds. */
export function StarLattice({
  size = 44,
  stroke = 'currentColor',
  opacity = 0.14,
  class: cls,
}: {
  size?: number;
  stroke?: string;
  opacity?: number;
  class?: string;
}) {
  const id = useId();
  const h = size / 2;
  return (
    <svg class={`lattice${cls ? ` ${cls}` : ''}`} width="100%" height="100%" aria-hidden="true">
      <defs>
        <pattern id={id} width={size} height={size} patternUnits="userSpaceOnUse">
          <path d={starOutline(h, h, h * 0.98, 0.72)} fill="none" stroke={stroke} stroke-width="1" />
          <path d={starOutline(0, 0, h * 0.42, 0.7)} fill="none" stroke={stroke} stroke-width="1" />
          <path d={starOutline(size, 0, h * 0.42, 0.7)} fill="none" stroke={stroke} stroke-width="1" />
          <path d={starOutline(0, size, h * 0.42, 0.7)} fill="none" stroke={stroke} stroke-width="1" />
          <path d={starOutline(size, size, h * 0.42, 0.7)} fill="none" stroke={stroke} stroke-width="1" />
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
