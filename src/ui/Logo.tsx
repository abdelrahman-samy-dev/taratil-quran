/**
 * The Taratil mark: a mihrab arch holding an open mushaf, with an eight-point
 * star of light inside it. Ink follows `currentColor`; the star is saffron.
 * Keep these paths identical to public/icons/icon.svg.
 */
export const MARK_STAR = 'M26.91 16.91H37.09V27.09H26.91Z M32 14.8L39.2 22L32 29.2L24.8 22Z';
export const MARK_ARCH = 'M11 59V30C11 18.5 20.5 10.8 32 4.5C43.5 10.8 53 18.5 53 30V59';
export const MARK_BOOK =
  'M32 54C26.6 49.6 20.6 47.9 15 48.3V41.8C20.7 41.3 26.8 43.1 32 47.2C37.2 43.1 43.3 41.3 49 41.8V48.3C43.4 47.9 37.4 49.6 32 54Z';

export function Mark({ size = 32, star = 'var(--saffron)', class: cls }: { size?: number; star?: string; class?: string }) {
  return (
    <svg class={`mark${cls ? ` ${cls}` : ''}`} width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <path class="mark-star" d={MARK_STAR} fill={star} />
      <path
        d={MARK_ARCH}
        fill="none"
        stroke="currentColor"
        stroke-width="4.6"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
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
