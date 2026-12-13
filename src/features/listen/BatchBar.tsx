import { batchDownload, downloadState, stopBatchDownload } from '../../audio/offline';
import { arNum } from '../../lib/arabic';
import { chapter } from '../../quran/data';
import './batch.css';

/** A running batch download: what it is, the surah being downloaded now, and a stop button. */
export function BatchBar() {
  const b = batchDownload.value;
  if (!b) return null;
  const now = b.url ? downloadState.value[b.url] : undefined;
  const part = typeof now === 'number' ? now : 0;
  return (
    <div class="batch-bar card" role="status">
      <span class="batch-text">
        <strong>يحمّل {b.label}</strong>
        <span>
          {arNum(b.done)} من {arNum(b.total)}
          {b.surah ? ` · الآن سورة ${chapter(b.surah).ar}${part ? ` ${arNum(Math.round(part * 100))}٪` : ''}` : ''}
        </span>
      </span>
      <span class="batch-track" aria-hidden="true">
        <i style={{ width: `${((b.done + part) / b.total) * 100}%` }} />
      </span>
      <button type="button" class="btn btn-ghost btn-sm" onClick={stopBatchDownload}>
        إيقاف
      </button>
    </div>
  );
}
