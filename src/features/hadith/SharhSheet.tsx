import { useSignal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { arNum } from '../../lib/arabic';
import { ErrorState, Skeleton } from '../../ui/kit';
import { Sheet } from '../../ui/Sheet';
import { lines, loadSharh, openSharh, type Sharh, type SharhIndex } from './sharh';

/** «شرح الحديث»: every field of the HadeethEnc entry, as published, with its credit. */
export function SharhSheet() {
  const open = openSharh.value;
  const data = useSignal<{ entry: Sharh; index: SharhIndex } | null>(null);
  const failed = useSignal(false);
  const attempt = useSignal(0);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    data.value = null;
    failed.value = false;
    loadSharh(open.id)
      .then((d) => alive && (data.value = d))
      .catch(() => alive && (failed.value = true));
    return () => {
      alive = false;
    };
  }, [open?.id, attempt.value]);

  const d = data.value;
  return (
    <Sheet open={!!open} onClose={() => (openSharh.value = null)} title="شرح الحديث" class="sharh-sheet">
      {open && <p class="sharh-for">{open.label}</p>}
      {failed.value ? (
        <ErrorState text="تعذر تحميل الشرح. تحقق من اتصالك بالإنترنت." onRetry={() => attempt.value++} />
      ) : !d ? (
        <Skeleton lines={8} />
      ) : (
        <article class="sharh" lang="ar">
          <h3 class="sharh-title">{d.entry.t}</h3>
          <p class="sharh-hadith">{d.entry.h}</p>
          {d.entry.g && (
            <p class="sharh-meta">
              <b>الدرجة:</b> {d.entry.g}
            </p>
          )}
          {d.entry.k && (
            <p class="sharh-meta">
              <b>التخريج:</b> {d.entry.k}
            </p>
          )}
          <h4>الشرح</h4>
          {lines(d.entry.e).map((p, i) => (
            <p key={i}>{p}</p>
          ))}
          {lines(d.entry.w).length > 0 && (
            <>
              <h4>معاني الكلمات</h4>
              <ul class="sharh-list">
                {lines(d.entry.w).map((l, i) => (
                  <li key={i}>{l}</li>
                ))}
              </ul>
            </>
          )}
          {lines(d.entry.b).length > 0 && (
            <>
              <h4>من فوائد الحديث</h4>
              <ul class="sharh-list">
                {lines(d.entry.b).map((l, i) => (
                  <li key={i}>{l}</li>
                ))}
              </ul>
            </>
          )}
          <p class="sharh-credit">
            المصدر: {d.index.source} (
            <a href={d.entry.u} target="_blank" rel="noopener noreferrer">
              HadeethEnc.com
            </a>
            )، الإصدار <bdi>{d.index.version}</bdi> بتاريخ <bdi>{d.index.updated.split('-').map((x) => arNum(Number(x))).reverse().join('/')}</bdi>. يُنشر
            النص كما هو دون تعديل.
          </p>
        </article>
      )}
    </Sheet>
  );
}
