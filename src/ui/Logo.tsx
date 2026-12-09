/**
 * The Taratil mark: a carved rahl (Quran stand) holding an open mushaf, with an
 * eight-point star of light above it. Ink follows `currentColor`; the star is saffron.
 * Keep these paths identical to public/icons/icon.svg.
 */
export const MARK_STAR = 'M27.47 7.97H36.53V17.03H27.47Z M32 6.1L38.4 12.5L32 18.9L25.6 12.5Z';
export const MARK_LEGS = 'M41 37L20 61.5M23 37L28.85 43.83M35.15 51.17L44 61.5';
export const MARK_EDGE = 'M7 35.6C16 34.9 25 37 32 42.2C39 37 48 34.9 57 35.6';
export const MARK_BOOK =
  'M32 38.6C25 32.8 15.5 30.4 6 31.2L6 26.4C15.5 25.4 25 28 32 33C39 28 48.5 25.4 58 26.4L58 31.2C48.5 30.4 39 32.8 32 38.6Z';

export function Mark({ size = 32, star = 'var(--saffron)', class: cls }: { size?: number; star?: string; class?: string }) {
  return (
    <svg class={`mark${cls ? ` ${cls}` : ''}`} width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <path class="mark-star" d={MARK_STAR} fill={star} />
      <g stroke="currentColor" stroke-linecap="round" fill="none">
        <path d={MARK_LEGS} stroke-width="4.6" />
        <path d={MARK_EDGE} stroke-width="2.2" />
      </g>
      <path d={MARK_BOOK} fill="currentColor" />
    </svg>
  );
}

/** Mark + handwritten wordmark. */
export function Brand({ size = 34, href = '/', class: cls }: { size?: number; href?: string; class?: string }) {
  return (
    <a href={href} class={`brand${cls ? ` ${cls}` : ''}`} aria-label="تراتيل — الرئيسية">
      <Mark size={size} />
      <span class="brand-name">تراتيل</span>
    </a>
  );
}
