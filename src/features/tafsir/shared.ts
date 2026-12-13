/** Shared by the tafsir page and the تسميع page. */
import { persisted } from '../../lib/storage';

/** Show the first word of each hidden ayah. */
export const hintFirstWord = persisted<boolean>('tafsir:hint', true);

function reducedMotion(): boolean {
  return typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Scrolls an ayah just below the sticky toolbar (or to the middle of the free
 * area). Measured from the toolbar's stuck position, so it does not depend on
 * the page's scroll-padding or on the toolbar's current height.
 */
export function scrollToAyah(el: HTMLElement, center: boolean, smooth: boolean): void {
  const bar = document.querySelector<HTMLElement>('.tf-bar');
  const stuckBottom = bar ? (Number.parseFloat(getComputedStyle(bar).top) || 0) + bar.offsetHeight : 0;
  const r = el.getBoundingClientRect();
  const free = window.innerHeight - stuckBottom;
  const gap = center && r.height < free ? (free - r.height) / 2 : 10;
  window.scrollTo({
    top: Math.max(0, window.scrollY + r.top - stuckBottom - gap),
    behavior: smooth && !reducedMotion() ? 'smooth' : 'auto',
  });
}
