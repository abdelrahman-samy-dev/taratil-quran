import { useSignal } from '@preact/signals';
import type { JSX } from 'preact';
import { useEffect, useMemo } from 'preact/hooks';
import { useLocation, useRoute } from 'preact-iso';
import { NotFound } from '../../layout/NotFound';
import { arNum, normalizeArabic, plural } from '../../lib/arabic';
import { highlight, matches, queryTerms } from '../../lib/highlight';
import { usePageTitle } from '../../lib/title';
import { chapter as surah } from '../../quran/data';
import { Icon } from '../../ui/Icon';
import { ErrorState, PageHeader, Segmented, Skeleton } from '../../ui/kit';
import {
  BOOKS,
  ayahMarks,
  chaptersOf,
  isBook,
  lastRead,
  loadChapter,
  loadIndex,
  minutes,
  plainText,
  segments,
  type BookId,
  type BookIndex,
  type VerseRef,
} from './data';
import './seerah.css';
import { TreeLinks } from './tree/TreeLinks';

/** Loads a value once per key, with retry. */
function useLoad<T>(key: string, load: () => Promise<T>) {
  const data = useSignal<T | null>(null);
  const failed = useSignal(false);
  const attempt = useSignal(0);
  useEffect(() => {
    let live = true;
    data.value = null;
    failed.value = false;
    load().then(
      (v) => live && (data.value = v),
      () => live && (failed.value = true),
    );
    return () => {
      live = false;
    };
  }, [key, attempt.value]);
  return { data: data.value, failed: failed.value, retry: () => attempt.value++ };
}

const refLabel = (r: VerseRef) => `${surah(r.s).ar}: ${arNum(r.a)}${r.b > r.a ? `–${arNum(r.b)}` : ''}`;

/** Text with the search terms marked. */
function Marked({ text, terms }: { text: string; terms: string[] }) {
  if (!terms.length) return <>{text}</>;
  return (
    <>
      {highlight(text, terms).map((p, i) => (p.hit ? <mark key={i}>{p.t}</mark> : p.t))}
    </>
  );
}

/** One paragraph: the author's words, and verses in the mushaf's words with a link to their tafsir. */
function Paragraph({ text, terms, id }: { text: string; terms: string[]; id?: string }) {
  return (
    <p id={id}>
      {segments(text).map((s, i) =>
        s.k === 'text' ? (
          <Marked key={i} text={s.t} terms={terms} />
        ) : (
          <span key={i} class="sr-verse">
            <span class="sr-verse-text">
              ﴿<Marked text={ayahMarks(s.t, arNum)} terms={terms} />﴾
            </span>
            {s.ref && (
              <a class="sr-ref" href={`/tafsir/${s.ref.s}?a=${s.ref.a}`} aria-label={`تفسير ${refLabel(s.ref)}`}>
                [{refLabel(s.ref)}]
              </a>
            )}
          </span>
        ),
      )}
    </p>
  );
}

function Credit({ ix }: { ix: BookIndex }) {
  return (
    <p class="sr-credit">
      {ix.title} للحافظ ابن كثير، {ix.edition}. النص من{' '}
      <a href={ix.source} target="_blank" rel="noopener noreferrer">
        مدوّنة OpenITI
      </a>{' '}
      برخصة{' '}
      <a href={ix.licenseUrl} target="_blank" rel="noopener noreferrer">
        <bdi>{ix.license}</bdi>
      </a>
      ، والآيات بنص المصحف.
    </p>
  );
}

// ── Search ────────────────────────────────────────────────────────────────

interface Hit {
  n: number;
  t: string;
  p: number;
  text: string;
}

const normalized = new Map<string, string[]>();

/** Every paragraph of the book that has all the terms (the chapters load once and stay cached). */
async function searchBook(ix: BookIndex, terms: string[]): Promise<Hit[]> {
  const chs = chaptersOf(ix);
  const all = await Promise.all(chs.map((c) => loadChapter(ix.id, c.n)));
  const hits: Hit[] = [];
  all.forEach((ch, k) => {
    const key = `${ix.id}:${chs[k].n}`;
    let norm = normalized.get(key);
    if (!norm) normalized.set(key, (norm = ch.b.map((b) => (typeof b === 'string' ? normalizeArabic(plainText(b)) : ''))));
    norm.forEach((t, p) => {
      if (t && matches(t, terms)) hits.push({ n: chs[k].n, t: chs[k].t, p, text: plainText(ch.b[p] as string) });
    });
  });
  return hits;
}

/** A short piece of the paragraph around the first hit. */
function snippet(text: string, terms: string[]): string {
  const parts = highlight(text, terms);
  let at = 0;
  for (const p of parts) {
    if (p.hit) break;
    at += p.t.length;
  }
  const from = Math.max(0, text.lastIndexOf(' ', Math.max(0, at - 70)));
  const to = text.indexOf(' ', Math.min(text.length, at + 110));
  return `${from > 0 ? '… ' : ''}${text.slice(from, to < 0 ? undefined : to).trim()}${to > 0 ? ' …' : ''}`;
}

function BookSearch({ ix, query }: { ix: BookIndex; query: string }) {
  const terms = useMemo(() => queryTerms(query), [query]);
  const hits = useSignal<Hit[] | null>(null);
  const failed = useSignal(false);
  const shown = useSignal(30);
  useEffect(() => {
    let live = true;
    hits.value = null;
    failed.value = false;
    shown.value = 30;
    const t = setTimeout(() => {
      searchBook(ix, terms).then(
        (h) => live && (hits.value = h),
        () => live && (failed.value = true),
      );
    }, 220);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [ix.id, terms.join(' ')]);

  if (failed.value) return <ErrorState text="تعذّر تحميل الكتاب للبحث فيه. تحقّق من الاتصال ثم أعد المحاولة." />;
  if (!hits.value) return <Skeleton lines={4} />;
  const list = hits.value;
  return (
    <section class="sr-results" aria-label="نتائج البحث">
      <p class="sr-count" role="status">
        {list.length
          ? `${plural(list.length, 'موضع واحد', 'موضعان', 'مواضع', 'موضعًا')} فيها «${query.trim()}»`
          : `لا يوجد «${query.trim()}» في هذا الكتاب`}
      </p>
      <ol class="sr-hit-list">
        {list.slice(0, shown.value).map((h) => (
          <li key={`${h.n}-${h.p}`}>
            <a class="sr-hit" href={`/seerah/${ix.id}/${h.n}?p=${h.p}&q=${encodeURIComponent(query.trim())}`}>
              <span class="sr-hit-ch">{h.t}</span>
              <span class="sr-hit-text">
                <Marked text={snippet(h.text, terms)} terms={terms} />
              </span>
            </a>
          </li>
        ))}
      </ol>
      {list.length > shown.value && (
        <button type="button" class="btn btn-outline sr-more" onClick={() => (shown.value += 30)}>
          عرض المزيد (بقي {arNum(list.length - shown.value)})
        </button>
      )}
    </section>
  );
}

// ── The book: chapters and search ──────────────────────────────────────────

function ChapterList({ ix }: { ix: BookIndex }) {
  const last = lastRead.value[ix.id];
  return (
    <>
      {ix.parts.map((part, i) => (
        <section key={i} class="sr-part">
          {part.t && <h2 class="sr-part-title">{part.t}</h2>}
          <ol class="sr-chapters">
            {part.ch.map((c) => (
              <li key={c.n}>
                <a class={`sr-chapter${c.n === last ? ' is-last' : ''}`} href={`/seerah/${ix.id}/${c.n}`}>
                  <span class="sr-chapter-n">{arNum(c.n)}</span>
                  <span class="sr-chapter-t">{c.t}</span>
                  <span class="sr-chapter-m" title={`نحو ${arNum(minutes(c.w))} دقيقة قراءة`}>
                    {arNum(minutes(c.w))} د
                  </span>
                </a>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </>
  );
}

function BookView({ id }: { id: BookId }) {
  const { route } = useLocation();
  const info = BOOKS.find((b) => b.id === id)!;
  const { data: ix, failed, retry } = useLoad(id, () => loadIndex(id));
  const query = useSignal('');
  usePageTitle(id === 'qisas' ? null : info.tab);
  useEffect(() => {
    query.value = '';
  }, [id]);
  const last = lastRead.value[id];
  const lastChapter = ix && last ? chaptersOf(ix).find((c) => c.n === last) : undefined;

  return (
    <div class="seerah">
      <PageHeader banner="manuscript" title="السيرة وقصص الأنبياء" subtitle="من كتب الحافظ ابن كثير رحمه الله" />
      <Segmented
        label="الكتاب"
        value={id}
        options={BOOKS.map((b) => ({ value: b.id, label: b.tab }))}
        onChange={(v) => route(v === 'qisas' ? '/seerah' : `/seerah/${v}`)}
      />
      {failed ? (
        <ErrorState text="تعذّر تحميل الكتاب. تحقّق من الاتصال ثم أعد المحاولة." onRetry={retry} />
      ) : !ix ? (
        <Skeleton lines={8} />
      ) : (
        <>
          <div class="sr-book card">
            <h2 class="sr-book-title">{ix.title}</h2>
            <p class="sr-book-note">{ix.note}</p>
            <p class="sr-book-meta">
              {id === 'qisas'
                ? plural(chaptersOf(ix).length, 'قصة واحدة', 'قصتان', 'قصص', 'قصةً')
                : plural(chaptersOf(ix).length, 'فصل واحد', 'فصلان', 'فصول', 'فصلًا')}{' '}
              · {info.blurb}
            </p>
            {lastChapter && (
              <a class="btn btn-primary btn-sm sr-continue" href={`/seerah/${id}/${lastChapter.n}`}>
                <Icon name="bookmark" size={16} /> أكمل: {lastChapter.t}
              </a>
            )}
          </div>
          <TreeLinks />
          <div class="sr-tools">
            <label class="search-field">
              <Icon name="search" size={18} />
              <input
                type="search"
                value={query.value}
                onInput={(e) => (query.value = e.currentTarget.value)}
                placeholder={id === 'qisas' ? 'ابحث في القصص بكلمة أو أكثر' : 'ابحث في السيرة بكلمة أو أكثر'}
                aria-label={`البحث في ${ix.title}`}
                enterKeyHint="search"
              />
            </label>
          </div>
          {queryTerms(query.value).some((t) => t.length > 1) ? <BookSearch ix={ix} query={query.value} /> : <ChapterList ix={ix} />}
          <Credit ix={ix} />
        </>
      )}
    </div>
  );
}

// ── Reading a chapter ─────────────────────────────────────────────────────

function ChapterView({ id, n }: { id: BookId; n: number }) {
  const { query } = useLocation();
  const { data: ix, failed: ixFailed, retry: retryIx } = useLoad(id, () => loadIndex(id));
  const { data: ch, failed, retry } = useLoad(`${id}:${n}`, () => loadChapter(id, n));
  const chs = ix ? chaptersOf(ix) : [];
  const info = chs.find((c) => c.n === n);
  const terms = useMemo(() => queryTerms(query.q ?? ''), [query.q]);
  const target = Number(query.p);
  usePageTitle(info?.t ?? null);

  useEffect(() => {
    lastRead.value = { ...lastRead.value, [id]: n };
  }, [id, n]);

  // From a search result: bring its paragraph into view.
  useEffect(() => {
    if (!ch || !Number.isInteger(target)) return;
    const el = document.getElementById(`p-${target}`);
    (el?.querySelector('mark') ?? el)?.scrollIntoView({ block: 'center' });
  }, [ch, target]);

  if (ix && !info) return <NotFound />;
  if (failed || ixFailed)
    return (
      <div class="seerah">
        <ErrorState
          text="تعذّر تحميل هذا الفصل. تحقّق من الاتصال ثم أعد المحاولة."
          onRetry={() => {
            retry();
            retryIx();
          }}
        />
      </div>
    );

  const prev = chs.find((c) => c.n === n - 1);
  const next = chs.find((c) => c.n === n + 1);
  return (
    <div class="seerah sr-reader">
      <nav class="sr-crumbs" aria-label="مسار الصفحة">
        <a href={id === 'qisas' ? '/seerah' : `/seerah/${id}`}>
          <Icon name="list" size={16} /> {BOOKS.find((b) => b.id === id)!.title}
        </a>
      </nav>
      <header class="sr-head">
        <p class="page-kicker">{info ? `${id === 'qisas' ? 'القصة' : 'الفصل'} ${arNum(n)} من ${arNum(chs.length)}` : ' '}</p>
        <h1 class="page-title">{info?.t ?? ch?.t ?? ' '}</h1>
        {info && <p class="page-sub">نحو {arNum(minutes(info.w))} دقيقة قراءة</p>}
      </header>
      {!ch ? (
        <Skeleton lines={10} />
      ) : (
        <div class="sr-text">
          {ch.b.map((b, i) =>
            typeof b === 'string' ? (
              <Paragraph key={i} id={`p-${i}`} text={b} terms={i === target ? terms : []} />
            ) : (
              <h2 key={i} class="sr-h">
                {b.h}
              </h2>
            ),
          )}
        </div>
      )}
      {ch && (
        <nav class="sr-pager" aria-label="التنقل بين الفصول">
          {prev ? (
            <a class="sr-pager-link is-prev" href={`/seerah/${id}/${prev.n}`}>
              <small>السابق</small>
              <span>{prev.t}</span>
            </a>
          ) : (
            <span />
          )}
          {next ? (
            <a class="sr-pager-link is-next" href={`/seerah/${id}/${next.n}`}>
              <small>التالي</small>
              <span>{next.t}</span>
            </a>
          ) : (
            <span />
          )}
        </nav>
      )}
      {ix && <Credit ix={ix} />}
    </div>
  );
}

export default function SeerahPage(): JSX.Element {
  const { params } = useRoute();
  const book = params.book ?? 'qisas';
  if (!isBook(book)) return <NotFound />;
  if (params.n === undefined) return <BookView id={book} />;
  const n = Number(params.n);
  if (!/^\d{1,3}$/.test(params.n) || n < 1) return <NotFound />;
  return <ChapterView key={`${book}:${n}`} id={book} n={n} />;
}

