import { useSignal } from '@preact/signals';
import { useEffect, useMemo } from 'preact/hooks';
import { arNum } from '../../lib/arabic';
import { ArchLattice } from '../../ui/art/Ornaments';
import { Icon } from '../../ui/Icon';
import { Empty, ErrorState, Skeleton } from '../../ui/kit';
import { AzkarTabs, AzkarView } from './AzkarPage';
import { azkarToday, progressOf } from './azkar-state';
import {
  type HisnData,
  hisnCategory,
  hisnCategoryId,
  hisnGroupOf,
  hisnOrder,
  loadHisn,
  searchHisn,
} from './hisn-data';

/** Loads the book once per screen; `null` while loading, `false` if it failed. */
function useHisn() {
  const data = useSignal<HisnData | null | false>(null);
  const retry = () => {
    data.value = null;
    loadHisn().then(
      (d) => (data.value = d),
      () => (data.value = false),
    );
  };
  useEffect(retry, []);
  return { data: data.value, retry };
}

function chapterDone(d: HisnData, id: number): boolean {
  const c = d.chapters[String(id)];
  return !!c && progressOf(azkarToday.value.counts[hisnCategoryId(id)], c.items.map((i) => i.n)).complete;
}

function ChapterRow({ d, id, num }: { d: HisnData; id: number; num?: number }) {
  const c = d.chapters[String(id)];
  const done = chapterDone(d, id);
  return (
    <li>
      <a class={`hisn-row${done ? ' is-done' : ''}`} href={`/azkar/hisn/${id}`}>
        {num != null && <span class="hisn-num">{arNum(num)}</span>}
        <span class="hisn-name">{c.title}</span>
        {done ? (
          <Icon name="check" size={16} class="hisn-check" label="مكتمل اليوم" />
        ) : (
          c.items.length > 1 && <span class="hisn-count">{arNum(c.items.length)}</span>
        )}
        <Icon name="chevronLeft" size={18} class="hisn-go" />
      </a>
    </li>
  );
}

/** Quick index: the everyday occasions, one tap to the chapter (book chapter ids). */
const QUICK: { label: string; id: number }[] = [
  { label: 'الاستيقاظ', id: 1 },
  { label: 'النوم', id: 28 },
  { label: 'قبل الطعام', id: 69 },
  { label: 'بعد الطعام', id: 70 },
  { label: 'لبس الثوب', id: 2 },
  { label: 'الخروج من المنزل', id: 10 },
  { label: 'دخول المنزل', id: 11 },
  { label: 'دخول الخلاء', id: 6 },
  { label: 'بعد الوضوء', id: 9 },
  { label: 'الذهاب إلى المسجد', id: 12 },
  { label: 'دخول المسجد', id: 13 },
  { label: 'الأذان', id: 15 },
  { label: 'بعد الصلاة', id: 25 },
  { label: 'الاستخارة', id: 26 },
  { label: 'الركوب', id: 95 },
  { label: 'السفر', id: 96 },
  { label: 'المطر', id: 64 },
  { label: 'الهم والحزن', id: 34 },
  { label: 'الكرب', id: 35 },
  { label: 'الغضب', id: 82 },
  { label: 'عيادة المريض', id: 49 },
  { label: 'العطاس', id: 77 },
  { label: 'كفارة المجلس', id: 85 },
  { label: 'الاستغفار', id: 129 },
];

export function HisnIndexPage() {
  const { data, retry } = useHisn();
  const query = useSignal('');
  const hits = useMemo(() => (data && query.value.trim() ? searchHisn(data, query.value) : null), [data, query.value]);

  // Book order numbers, so a chapter keeps its number in the lists and in search results.
  const numbers = useMemo(() => new Map(data ? hisnOrder(data).map((id, i) => [id, i + 1]) : []), [data]);
  const total = data ? hisnOrder(data).length : 132;
  const azkarCount = data ? Object.values(data.chapters).reduce((n, c) => n + c.items.length, 0) : 0;

  return (
    <div class="azkar hisn">
      <AzkarTabs value="hisn" />

      <header class="hisn-hero">
        <ArchLattice scale={1.15} stroke="#d9a032" opacity={0.22} />
        <p class="hisn-kicker">من أذكار الكتاب والسنة</p>
        <h1 class="hisn-title hand">حصن المسلم</h1>
        <p class="hisn-sub">
          {arNum(total)} بابًا {azkarCount ? `و${arNum(azkarCount)} ذكرًا ` : ''}لليوم والليلة وأحوال المسلم كلها، جمعها الشيخ سعيد بن علي
          بن وهف القحطاني.
        </p>
        <label class="hisn-search">
          <Icon name="search" size={18} />
          <input
            type="search"
            dir="rtl"
            placeholder="ابحث: السفر، المطر، الكرب، المسجد…"
            aria-label="ابحث في حصن المسلم"
            value={query.value}
            onInput={(e) => (query.value = (e.currentTarget as HTMLInputElement).value)}
          />
        </label>
      </header>

      {data === null && <Skeleton lines={8} />}
      {data === false && <ErrorState text="تعذّر تحميل حصن المسلم. تحقّق من الاتصال ثم أعد المحاولة." onRetry={retry} />}

      {data && hits && (
        <section class="hisn-group" aria-live="polite">
          <h2 class="hisn-group-title">
            {hits.length ? `${arNum(hits.length)} من الأبواب` : 'لا نتائج'}
          </h2>
          {hits.length ? (
            <ol class="hisn-list">
              {hits.map((h) => (
                <ChapterRow key={h.id} d={data} id={h.id} num={numbers.get(h.id)} />
              ))}
            </ol>
          ) : (
            <p class="hisn-empty">جرّب كلمة أخرى، مثل: النوم أو الطعام أو المريض.</p>
          )}
        </section>
      )}

      {data && !hits && (
        <nav class="hisn-quick" aria-labelledby="hisn-quick-title">
          <h2 class="hisn-group-title" id="hisn-quick-title">
            فهرس سريع
          </h2>
          <ul class="hisn-chips">
            {QUICK.filter((q) => data.chapters[String(q.id)]).map((q) => (
              <li key={q.id}>
                <a class="hisn-chip" href={`/azkar/hisn/${q.id}`}>
                  {q.label}
                </a>
              </li>
            ))}
          </ul>
          <ul class="hisn-chips hisn-jumps" aria-label="أقسام الكتاب">
            {data.groups.map((g) => (
              <li key={g.id}>
                <a class="hisn-chip is-group" href={`#hisn-${g.id}`}>
                  {g.title}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      )}

      {data &&
        !hits &&
        data.groups.map((g) => (
          <section key={g.id} class="hisn-group" aria-labelledby={`hisn-${g.id}`}>
            <h2 class="hisn-group-title" id={`hisn-${g.id}`}>
              {g.title}
              <small>{arNum(g.chapters.length)}</small>
            </h2>
            <ol class="hisn-list">
              {g.chapters.map((id) => (
                <ChapterRow key={id} d={data} id={id} num={numbers.get(id)} />
              ))}
            </ol>
          </section>
        ))}

      {data && (
        <p class="hisn-source">
          المصدر: كتاب «{data.source.book}» للشيخ {data.source.author}، من{' '}
          <a href={data.source.url} target="_blank" rel="noopener">
            موقع الكتاب
          </a>
          .
        </p>
      )}
    </div>
  );
}

export function HisnChapterPage({ id }: { id: number }) {
  const { data, retry } = useHisn();

  if (data === null) {
    return (
      <div class="azkar hisn">
        <AzkarTabs value="hisn" />
        <Skeleton lines={6} />
      </div>
    );
  }
  if (data === false) {
    return (
      <div class="azkar hisn">
        <AzkarTabs value="hisn" />
        <ErrorState text="تعذّر تحميل حصن المسلم. تحقّق من الاتصال ثم أعد المحاولة." onRetry={retry} />
      </div>
    );
  }

  const cat = hisnCategory(data, id);
  if (!cat) {
    return (
      <Empty icon="info" title="الباب غير موجود">
        <a class="btn" href="/azkar/hisn">
          أبواب حصن المسلم
        </a>
      </Empty>
    );
  }

  const order = hisnOrder(data);
  const i = order.indexOf(id);
  const prev = order[i - 1];
  const next = order[i + 1];
  const group = hisnGroupOf(data, id);

  return (
    <AzkarView
      key={cat.id}
      cat={cat}
      tab="hisn"
      kicker={
        <a href="/azkar/hisn">
          حصن المسلم{group ? ` · ${group.title}` : ''}
        </a>
      }
      footer={
        <nav class="hisn-pager" aria-label="التنقل بين الأبواب">
          {prev ? (
            <a class="hisn-pager-link is-prev" href={`/azkar/hisn/${prev}`} rel="prev">
              <small>
                <Icon name="chevronRight" size={14} /> الباب السابق
              </small>
              <span>{data.chapters[String(prev)].title}</span>
            </a>
          ) : (
            <span />
          )}
          {next ? (
            <a class="hisn-pager-link is-next" href={`/azkar/hisn/${next}`} rel="next">
              <small>
                الباب التالي <Icon name="chevronLeft" size={14} />
              </small>
              <span>{data.chapters[String(next)].title}</span>
            </a>
          ) : (
            <span />
          )}
        </nav>
      }
    />
  );
}
