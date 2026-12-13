import { useSignal } from '@preact/signals';
import { useEffect, useMemo } from 'preact/hooks';
import { arNum, plural } from '../../lib/arabic';
import { ArchLattice } from '../../ui/art/Ornaments';
import { Icon } from '../../ui/Icon';
import { ErrorState, PageHeader, Skeleton } from '../../ui/kit';
import { Sheet } from '../../ui/Sheet';
import { type AsmaData, loadAsma, searchAsma } from './asma-data';
import './asma.css';

/** Loads the list once per visit; `null` while loading, `false` if it failed. */
function useAsma() {
  const data = useSignal<AsmaData | null | false>(null);
  const retry = () => {
    data.value = null;
    loadAsma().then(
      (d) => (data.value = d),
      () => (data.value = false),
    );
  };
  useEffect(retry, []);
  return { data: data.value, retry };
}

/**
 * The data counts «الله» as name 1 of 100; the 99 of the hadith are the names after it
 * (الرحمن … الصبور). So «الله» carries no number, and the others are numbered 1–99.
 */
const isJalala = (n: number) => n === 1;
const nameNo = (n: number) => n - 1;

function NameSheet({ d, index, onMove, onClose }: { d: AsmaData; index: number; onMove: (i: number) => void; onClose: () => void }) {
  const item = d.names[index];
  const prev = d.names[index - 1];
  const next = d.names[index + 1];
  const partner = item?.with ? d.names.find((x) => x.n === item.with) : undefined;

  // Arrow keys move through the list (RTL: left is forward).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' && next) onMove(index + 1);
      else if (e.key === 'ArrowRight' && prev) onMove(index - 1);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [index, next, prev, onMove]);

  if (!item) return null;
  return (
    <Sheet open onClose={onClose} title={isJalala(item.n) ? 'اسم الجلالة' : `الاسم ${arNum(nameNo(item.n))} من ${arNum(d.names.length - 1)}`}>
      <article class="asma-detail" aria-live="polite">
        <h3 class="asma-detail-name">{item.name}</h3>
        <blockquote class="asma-detail-text">
          <p>{item.text}</p>
          <footer>الخطابي، «{d.source.book}»</footer>
        </blockquote>
        {partner && <p class="asma-detail-with">شرح الخطابي هذا الاسم مع اسم «{partner.name}» في موضع واحد.</p>}
      </article>
      <nav class="asma-pager" aria-label="التنقل بين الأسماء">
        {prev ? (
          <button class="asma-pager-btn is-prev" onClick={() => onMove(index - 1)}>
            <small>
              <Icon name="chevronRight" size={14} /> السابق
            </small>
            <span>{prev.name}</span>
          </button>
        ) : (
          <span />
        )}
        {next ? (
          <button class="asma-pager-btn is-next" onClick={() => onMove(index + 1)}>
            <small>
              التالي <Icon name="chevronLeft" size={14} />
            </small>
            <span>{next.name}</span>
          </button>
        ) : (
          <span />
        )}
      </nav>
    </Sheet>
  );
}

export default function AsmaPage() {
  const { data, retry } = useAsma();
  const query = useSignal('');
  const open = useSignal<number | null>(null);
  const shown = useMemo(() => (data ? searchAsma(data.names, query.value) : []), [data, query.value]);
  const indexOf = (n: number) => (data ? data.names.findIndex((x) => x.n === n) : -1);
  const move = (i: number) => (open.value = i);

  return (
    <div class="asma">
      <PageHeader title="أسماء الله الحسنى" subtitle="مع شرح موجز لكل اسم من كلام أبي سليمان الخطابي" />

      <section class="asma-hero" aria-label="الحديث">
        <ArchLattice scale={1.15} stroke="#d9a032" opacity={0.2} />
        <p class="asma-hero-kicker">قال رسول الله ﷺ:</p>
        <p class="asma-hadith">«إِنَّ لِلَّهِ تِسْعَةً وَتِسْعِينَ اسْمًا، مِائَةً إِلَّا وَاحِدًا، مَنْ أَحْصَاهَا دَخَلَ الْجَنَّةَ»</p>
        <p class="asma-hadith-ref">رواه البخاري (٢٧٣٦) ومسلم (٢٦٧٧).</p>
        <label class="asma-search">
          <Icon name="search" size={18} />
          <input
            type="search"
            dir="rtl"
            placeholder="ابحث: الرحمن، اللطيف، ٣٣…"
            aria-label="ابحث في الأسماء"
            value={query.value}
            onInput={(e) => (query.value = (e.currentTarget as HTMLInputElement).value)}
          />
        </label>
      </section>

      {data === null && <Skeleton lines={8} />}
      {data === false && <ErrorState text="تعذّر تحميل الأسماء. تحقّق من الاتصال ثم أعد المحاولة." onRetry={retry} />}

      {data && (
        <>
          {query.value.trim() && (
            <p class="asma-count" aria-live="polite">
              {shown.length ? plural(shown.length, 'اسم واحد', 'اسمان', 'أسماء', 'اسمًا') : 'لا يوجد اسم يطابق البحث. جرّب جزءًا من الاسم، مثل: رحيم.'}
            </p>
          )}
          <ol class="asma-grid">
            {shown.map((x) => (
              <li key={x.n}>
                <button class="asma-card" onClick={() => (open.value = indexOf(x.n))}>
                  <span class={`asma-num${isJalala(x.n) ? ' is-jalala' : ''}`} aria-hidden={isJalala(x.n) || undefined}>
                    {isJalala(x.n) ? '' : arNum(nameNo(x.n))}
                  </span>
                  <span class="asma-name">{x.name}</span>
                </button>
              </li>
            ))}
          </ol>

          <footer class="asma-note">
            <p>
              الأسماء على ترتيب الرواية التي شرحها أبو سليمان الخطابي (ت {arNum(data.source.died)}هـ) في كتابه «{data.source.book}»، وهي
              رواية الوليد بن مسلم. يأتي فيها اسم الجلالة «الله» أولًا، ثم الأسماء التسعة والتسعون من «الرحمن» إلى «الصبور»؛ لذلك لا يحمل اسم
              الجلالة رقمًا هنا. وسرد الأسماء ليس في لفظ حديث الصحيحين أعلاه، وإنما جاء في رواية الوليد بن مسلم عند الترمذي. والشرح تحت كل
              اسم من كلام الخطابي نفسه، مختصرًا.
            </p>
            <p>
              المصدر: نص الكتاب في{' '}
              <a href={data.source.url} target="_blank" rel="noopener noreferrer">
                مجموعة OpenITI
              </a>
              ، بترخيص{' '}
              <a href={data.source.licenseUrl} target="_blank" rel="noopener noreferrer">
                <bdi>{data.source.license}</bdi>
              </a>
              .
            </p>
          </footer>

          {open.value !== null && (
            <NameSheet d={data} index={open.value} onMove={move} onClose={() => (open.value = null)} />
          )}
        </>
      )}
    </div>
  );
}
