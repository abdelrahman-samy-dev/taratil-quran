/**
 * 3D tilt for covers and cards on fine pointers. Writes CSS variables
 * (--rx, --ry, --gx, --gy) instead of re-rendering; CSS does the transform.
 */
const fine = typeof matchMedia === 'function' && matchMedia('(hover: hover) and (pointer: fine)').matches;
const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export function tilt(max = 9) {
  return (el: HTMLElement | null) => {
    if (!el || !fine || reduced || el.dataset.tilt) return;
    el.dataset.tilt = '1';
    let raf = 0;
    let x = 0.5;
    let y = 0.5;
    const paint = () => {
      raf = 0;
      el.style.setProperty('--ry', `${((x - 0.5) * 2 * max).toFixed(2)}deg`);
      el.style.setProperty('--rx', `${((0.5 - y) * 2 * max).toFixed(2)}deg`);
      el.style.setProperty('--gx', `${(x * 100).toFixed(1)}%`);
      el.style.setProperty('--gy', `${(y * 100).toFixed(1)}%`);
    };
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      x = (e.clientX - r.left) / r.width;
      y = (e.clientY - r.top) / r.height;
      raf ||= requestAnimationFrame(paint);
    });
    el.addEventListener('pointerleave', () => {
      x = 0.5;
      y = 0.5;
      raf ||= requestAnimationFrame(paint);
    });
  };
}
