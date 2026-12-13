import { useSignal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { batchDownload, downloadMany, freeSpace, isDownloaded, totalSize } from '../../audio/offline';
import { type Recitation, styleLabel, surahUrl } from '../../audio/reciters';
import { arNum, plural } from '../../lib/arabic';
import { bytes } from '../../lib/format';
import { Icon } from '../../ui/Icon';
import { Sheet } from '../../ui/Sheet';
import './batch.css';

export interface BulkRequest {
  /** The surahs asked for (those already downloaded are skipped). */
  surahs: number[];
  /** The whole mushaf in this voice, rather than chosen surahs. */
  whole: boolean;
}

const surahsOf = (n: number) => plural(n, 'سورة واحدة', 'سورتين', 'سور', 'سورة');

/**
 * Before a large download: how many surahs, about how big, and the space left, then
 * «ابدأ التحميل». The size comes from the server, a few files at a time.
 */
export function BulkDownloadSheet({ rec, request, onClose, onStart }: { rec: Recitation | null; request: BulkRequest | null; onClose: () => void; onStart?: () => void }) {
  const size = useSignal<{ bytes: number; known: number; asked: number } | null>(null);
  const free = useSignal<number | null>(null);
  const open = !!rec && !!request;
  const asked = request && rec ? request.surahs.filter((s) => rec.surahs.has(s)) : [];
  const todo = rec ? asked.filter((s) => !isDownloaded(rec, s)) : [];
  const already = asked.length - todo.length;

  useEffect(() => {
    size.value = null;
    if (!open || !rec || !todo.length) return;
    let live = true;
    void freeSpace().then((f) => live && (free.value = f));
    void totalSize(
      todo.map((s) => surahUrl(rec, s)),
      (b, known, n) => live && (size.value = { bytes: b, known, asked: n }),
    );
    return () => {
      live = false;
    };
  }, [open, rec?.id, request]);

  if (!rec || !request) return null;

  const sz = size.value;
  const counting = !sz || sz.asked < todo.length;
  // Files the server did not size are counted at the average of the others.
  const estimate = sz && sz.known ? Math.round((sz.bytes / sz.known) * todo.length) : 0;
  const short = !counting && free.value != null && estimate > free.value;
  const label = request.whole ? `المصحف كاملًا بصوت ${rec.name}` : `${surahsOf(todo.length)} بصوت ${rec.name}`;

  return (
    <Sheet open={open} onClose={onClose} title={request.whole ? 'تحميل المصحف كاملًا' : 'تحميل السور المحددة'}>
      <div class="bulk">
        <p class="bulk-who">
          <strong>{rec.name}</strong>
          <span>{styleLabel(rec)}</span>
        </p>
        {todo.length ? (
          <>
            <dl class="bulk-facts">
              <div>
                <dt>للتحميل</dt>
                <dd>
                  {plural(todo.length, 'سورة واحدة', 'سورتان', 'سور', 'سورة')}
                  {already > 0 && <span class="bulk-note"> (و{arNum(already)} محمّلة من قبل)</span>}
                </dd>
              </div>
              <div>
                <dt>الحجم التقريبي</dt>
                <dd aria-live="polite">
                  {estimate ? bytes(estimate) : '…'}
                  {counting && (
                    <span class="bulk-note">
                      {' '}
                      جارٍ الحساب ({arNum(sz?.asked ?? 0)} من {arNum(todo.length)})
                    </span>
                  )}
                </dd>
              </div>
              {free.value != null && (
                <div>
                  <dt>المساحة المتاحة</dt>
                  <dd>{bytes(free.value)}</dd>
                </div>
              )}
            </dl>
            {short && (
              <p class="bulk-warn" role="alert">
                <Icon name="info" size={16} /> المساحة المتاحة لا تكفي لها كلها. حرّر مساحة على جهازك، أو حمّل سورًا أقل.
              </p>
            )}
            <p class="hint bulk-hint">
              يُفضّل الاتصال بشبكة Wi-Fi. أبقِ التطبيق مفتوحًا حتى ينتهي التحميل، ويمكنك إيقافه متى شئت ثم إكماله من حيث توقف.
            </p>
            <div class="bulk-actions">
              <button
                type="button"
                class="btn btn-primary"
                disabled={!!batchDownload.value}
                onClick={() => {
                  void downloadMany(
                    todo.map((s) => ({ rec, surah: s })),
                    label,
                  );
                  onStart?.();
                  onClose();
                }}
              >
                <Icon name="download" size={18} /> ابدأ التحميل
              </button>
              <button type="button" class="btn btn-ghost" onClick={onClose}>
                إلغاء
              </button>
            </div>
            {batchDownload.value && <p class="hint">يجري تحميل آخر الآن، ابدأ بعد أن ينتهي أو أوقفه.</p>}
          </>
        ) : (
          <p class="bulk-done">
            <Icon name="checkCircle" size={18} /> {request.whole ? 'السور كلها محمّلة بصوت هذا القارئ.' : 'السور المحددة محمّلة من قبل.'}
          </p>
        )}
      </div>
    </Sheet>
  );
}
