/**
 * Reciter covers: a printed sleeve per reciter with a paper band for the name.
 * A real, licensed photograph when we have one (data/photos.ts); otherwise an
 * ornament generated from the reciter id.
 */
import type { ComponentChildren } from 'preact';
import { starOutline, starPath } from './Ornaments';

export const COVER_TONES: { bg: string; fg: string; deep: string }[] = [
  { bg: '#26429b', fg: '#e2b04f', deep: '#1a2c6b' }, // lapis & saffron
  { bg: '#b8412c', fg: '#f4dfb8', deep: '#8a2c1c' }, // vermilion
  { bg: '#1d1b2c', fg: '#d9a032', deep: '#100f1a' }, // ink & gold
  { bg: '#4f5d2f', fg: '#ecdcaa', deep: '#38431f' }, // olive
  { bg: '#5a2849', fg: '#e8b65a', deep: '#3f1a33' }, // plum
  { bg: '#1f4b5a', fg: '#f0d9a8', deep: '#14343f' }, // deep teal
  { bg: '#a9572e', fg: '#f6e3c2', deep: '#7c3d1d' }, // terracotta
  { bg: '#2b2d6b', fg: '#f0c46a', deep: '#1c1d4b' }, // night indigo
  { bg: '#d8c39a', fg: '#1d1b2c', deep: '#b9a271' }, // sand
  { bg: '#8f3b3b', fg: '#f2d7a6', deep: '#682828' }, // brick
];

const n = (v: number) => Math.round(v * 100) / 100;

/** Interlocking pointed arches, like a field of domes (no crossing lines). */
function scales(fg: string) {
  const w = 30;
  const h = 21;
  let d = '';
  for (let row = -1; row < 7; row++) {
    const y = row * (h / 2);
    const off = row % 2 === 0 ? 0 : w / 2;
    for (let x = -w + off; x < 130; x += w) {
      d += `M${n(x)} ${n(y + h)}C${n(x)} ${n(y + h / 2)} ${n(x + w / 4)} ${n(y + h * 0.2)} ${n(x + w / 2)} ${n(y)}`;
      d += `C${n(x + (w * 3) / 4)} ${n(y + h * 0.2)} ${n(x + w)} ${n(y + h / 2)} ${n(x + w)} ${n(y + h)}`;
    }
  }
  return <path d={d} fill="none" stroke={fg} stroke-width="1" opacity="0.5" />;
}

function arches(fg: string) {
  let d = '';
  for (let i = 0; i < 7; i++) {
    const w = 18 + i * 13;
    const top = 30 - i * 9;
    d += `M${n(60 - w)} 112V${n(top + w * 0.9)}Q${n(60 - w)} ${n(top + w * 0.2)} 60 ${n(top)}Q${n(60 + w)} ${n(top + w * 0.2)} ${n(60 + w)} ${n(top + w * 0.9)}V112`;
  }
  return <path d={d} fill="none" stroke={fg} stroke-width="1.1" opacity="0.55" />;
}

function waves(fg: string) {
  let d = '';
  for (let y = 6; y < 112; y += 9) {
    d += `M-4 ${y}`;
    for (let x = -4; x < 124; x += 12) d += `l6 4.5l6 -4.5`;
  }
  return <path d={d} fill="none" stroke={fg} stroke-width="1" opacity="0.45" />;
}

function rays(fg: string) {
  let d = '';
  for (let i = 0; i < 32; i++) {
    const a = (Math.PI * 2 * i) / 32;
    d += `M${n(60 + Math.cos(a) * 30)} ${n(56 + Math.sin(a) * 30)}L${n(60 + Math.cos(a) * 92)} ${n(56 + Math.sin(a) * 92)}`;
  }
  return (
    <>
      <path d={d} stroke={fg} stroke-width="1" opacity="0.4" />
      <circle cx="60" cy="56" r="40" fill="none" stroke={fg} stroke-width="0.8" opacity="0.5" stroke-dasharray="2 3" />
    </>
  );
}

const PATTERNS = [scales, arches, waves, rays];

export function CoverArt({ seed, tone }: { seed: number; tone: number }) {
  const t = COVER_TONES[tone % COVER_TONES.length];
  const pattern = PATTERNS[(seed * 13 + tone) % PATTERNS.length];
  return (
    <svg class="cover-art" viewBox="0 0 120 112" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="120" height="112" fill={t.bg} />
      {pattern(t.fg)}
      <circle cx="60" cy="56" r="27" fill={t.bg} />
      <circle cx="60" cy="56" r="27" fill="none" stroke={t.fg} stroke-width="1.4" />
      <circle cx="60" cy="56" r="23.5" fill="none" stroke={t.fg} stroke-width="0.6" opacity="0.7" />
      <path d={starPath(60, 56, 15)} fill={t.fg} />
      <path d={starOutline(60, 56, 7, 0.7)} fill={t.bg} />
    </svg>
  );
}

export function Cover({
  seed,
  tone,
  name,
  sub,
  size = 'md',
  photo,
  children,
}: {
  seed: number;
  tone: number;
  photo?: string;
  name: string;
  sub?: ComponentChildren;
  size?: 'sm' | 'md' | 'lg';
  children?: ComponentChildren;
}) {
  const t = COVER_TONES[tone % COVER_TONES.length];
  return (
    <span class={`cover cover-${size}`} style={{ '--cv-bg': t.bg, '--cv-fg': t.fg, '--cv-deep': t.deep }}>
      {photo ? (
        <span class="cover-photo">
          <img src={photo} alt="" width={360} height={450} loading="lazy" decoding="async" />
        </span>
      ) : (
        <CoverArt seed={seed} tone={tone} />
      )}
      <span class="cover-band">
        <strong class="cover-name">{name}</strong>
        {sub && <small class="cover-sub">{sub}</small>}
      </span>
      {children}
    </span>
  );
}

/** A small square badge for long lists: the medallion on the reciter's colour. */
export function CoverBadge({ seed, tone, size = 44, photo }: { seed: number; tone: number; size?: number; photo?: string }) {
  const t = COVER_TONES[tone % COVER_TONES.length];
  if (photo) {
    return (
      <span class="cover-badge has-photo" style={{ width: `${size}px`, height: `${size}px`, background: t.bg }} aria-hidden="true">
        <img src={photo} alt="" width={size} height={size} loading="lazy" decoding="async" />
      </span>
    );
  }
  return (
    <span class="cover-badge" style={{ width: `${size}px`, height: `${size}px`, background: t.bg, color: t.fg }} aria-hidden="true">
      <svg viewBox="0 0 40 40" width={size} height={size}>
        <path d={starOutline(20, 20, 13, 0.72)} fill="none" stroke="currentColor" stroke-width="1.2" opacity="0.7" />
        <path d={starPath(20, 20, 7 + (seed % 3))} fill="currentColor" />
      </svg>
    </span>
  );
}
