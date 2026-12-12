import { downloads } from '../../audio/offline';
import { arNum } from '../../lib/arabic';

/** «القرّاء والسور» | «تلاواتي»: two pages that read as one screen with tabs. */
export function ListenTabs({ current }: { current: 'all' | 'mine' }) {
  const n = downloads.value.length;
  return (
    <nav class="segmented listen-tabs" aria-label="أقسام الاستماع">
      <a href="/listen" class={current === 'all' ? 'active' : ''} aria-current={current === 'all' ? 'page' : undefined}>
        القرّاء والسور
      </a>
      <a href="/listen/mine" class={current === 'mine' ? 'active' : ''} aria-current={current === 'mine' ? 'page' : undefined}>
        تلاواتي
        {n > 0 && <span class="listen-tab-count">{arNum(n)}</span>}
      </a>
    </nav>
  );
}
