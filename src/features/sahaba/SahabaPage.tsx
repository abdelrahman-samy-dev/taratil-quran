import { useSignal } from '@preact/signals';
import type { JSX } from 'preact';
import { useEffect, useMemo } from 'preact/hooks';
import { useLocation, useRoute } from 'preact-iso';
import { pause, status } from '../../audio/player';
import { NotFound } from '../../layout/NotFound';
import { arNum, normalizeArabic, plural } from '../../lib/arabic';
import { highlight, matches, queryTerms } from '../../lib/highlight';
import { usePageTitle } from '../../lib/title';
import { chapter as surah } from '../../quran/data';
import { Icon } from '../../ui/Icon';
import { ErrorState, PageHeader, Segmented, Skeleton } from '../../ui/kit';
import { Sheet } from '../../ui/Sheet';
import { embedUrl, thumb, watchUrl } from '../library/library-data';
import { ayahMarks, segments, type VerseRef } from '../seerah/data';
import {
  SERIES,
  WITH_VIDEOS,
  entriesOf,
  groupOf,
  lastRead,
  loadEntry,
  loadIndex,
  loadSearch,
  minutes,
  playlistUrl,
  videosFor,
  type Bayt,
  type EntryInfo,
  type Episode,
  type SahabaIndex,
  type SearchData,
  type Series,
} from './data';
import '../library/library.css';
import '../seerah/seerah.css';
import './sahaba.css';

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

const digits = (s: string) => s.replace(/\d+/g, (d) => arNum(d));
const refLabel = (r: VerseRef) => `${surah(r.s).ar}: ${arNum(r.a)}${r.b > r.a ? `–${arNum(r.b)}` : ''}`;
const entries = (n: number) => plural(n, 'ترجمة واحدة', 'ترجمتان', 'تراجم', 'ترجمةً');
const lessons = (n: number) => plural(n, 'درس واحد', 'درسان', 'دروس', 'درسًا');
const videoLessons = (n: number) => plural(n, 'درس مرئي واحد', 'درسان مرئيان', 'دروس مرئية', 'درسًا مرئيًّا');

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
function Paragraph({ text, terms, id }: { text: string; terms: string[]; id: string }) {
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

/** Lines of poetry, each with its two halves side by side (one under the other on a phone). */
function Poem({ lines, terms, id }: { lines: Bayt[]; terms: string[]; id: string }) {
  return (
    <div class="sh-poem" id={id}>
      {lines.map(([a, b], k) => (
        <p key={k} class="sh-bayt">
          <span>
            <Marked text={a} terms={terms} />
          </span>
          {b && (
            <span>
              <Marked text={b} terms={terms} />
            </span>
          )}
        </p>
      ))}
    </div>
  );
}

function Credit({ ix }: { ix: SahabaIndex }) {
  return (
    <p class="sr-credit">
      التراجم من «{ix.book}» للإمام أبي الفرج ابن الجوزي (ت ٥٩٧هـ)، {digits(ix.edition)}. النص بلفظ الكتاب دون تعليق، من{' '}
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

// ── Videos ────────────────────────────────────────────────────────────────

/** What the video sheet is showing. */
type Playing = { id: string; title: string; sub: string };

/** One sound at a time: pause the Quran player before a video starts. */
function quietQuran() {
  if (status.value === 'playing' || status.value === 'loading') pause();
}

function useOnline() {
  const online = useSignal(typeof navigator === 'undefined' ? true : navigator.onLine);
  useEffect(() => {
    const on = () => (online.value = navigator.onLine);
    window.addEventListener('online', on);
    window.addEventListener('offline', on);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', on);
    };
  }, []);
  return online.value;
}

function Offline() {
  return (
    <p class="lib-offline" role="status">
      <Icon name="info" size={18} /> الدروس المرئية تحتاج إلى اتصال بالإنترنت، أما نصوص التراجم فتعمل دونه بعد فتحها.
    </p>
  );
}

const playingOf = (s: Series, e: Episode): Playing => ({ id: e[0], title: e[1], sub: `${s.title} · ${e[5] ?? s.teacher}` });

function VideoSheet({ playing, onClose }: { playing: Playing | null; onClose: () => void }) {
  const p = playing;
  return (
    <Sheet open={!!p} onClose={onClose} title={p?.title} class="lib-sheet">
      {p && (
        <div class="lib-player">
          <div class="lib-frame">
            <iframe
              key={p.id}
              src={embedUrl(p.id)}
              title={p.title}
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen
              referrerpolicy="strict-origin-when-cross-origin"
            />
          </div>
          <p class="lib-player-author">{p.sub}</p>
          <div class="sh-player-actions">
            <a class="btn btn-outline btn-sm" href={watchUrl(p.id)} target="_blank" rel="noopener noreferrer">
              <Icon name="share" size={16} /> فتح في يوتيوب
            </a>
          </div>
        </div>
      )}
    </Sheet>
  );
}

/** Every series, each opening to its episodes. */
function SeriesList({ onPlay }: { onPlay: (p: Playing) => void }) {
  return (
    <section class="sh-series-list" aria-label="الدروس المرئية">
      <p class="sh-intro">
        دروس وبرامج في سير الصحابة رضي الله عنهم، من قنوات أصحابها على يوتيوب. والحلقة المتعلقة بصحابي له ترجمة هنا تجدها أيضًا في
        صفحته.
      </p>
      {SERIES.map((s) => (
        <details key={s.key} class="sh-series card">
          <summary>
            <span class="sh-series-thumb">
              <img src={thumb(s.episodes[0][0])} alt="" loading="lazy" decoding="async" />
              <span class="sh-series-count">{lessons(s.episodes.length)}</span>
            </span>
            <span class="sh-series-body">
              <span class="sh-series-title">{s.title}</span>
              <span class="sh-series-teacher">{s.teacher}</span>
              <span class="sh-series-note">{s.note}</span>
            </span>
            <Icon name="chevronDown" size={20} class="sh-series-chev" />
          </summary>
          <ol class="sh-eps">
            {s.episodes.map((e, i) => (
              <li key={e[0]}>
                <button type="button" class="sh-ep" onClick={() => onPlay(playingOf(s, e))} aria-label={`تشغيل: ${e[1]}`}>
                  <span class="sh-ep-num">{arNum(i + 1)}</span>
                  <span class="sh-ep-label">
                    {e[1]}
                    {e[5] && <small>{e[5]}</small>}
                  </span>
                  <span class="sh-ep-dur">{arNum(e[3])}</span>
                </button>
                {e[4].length > 0 && (
                  <a class="sh-ep-text" href={`/sahaba/${e[4][0]}`} aria-label={`ترجمة ${e[1].replace(/ \([^)]*\)$/, '')}`}>
                    الترجمة
                  </a>
                )}
              </li>
            ))}
          </ol>
          <p class="lib-fine">
            {s.playlist ? (
              <>
                من{' '}
                <a href={playlistUrl(s)!} target="_blank" rel="noopener noreferrer">
                  {s.channel}
                </a>{' '}
                على يوتيوب، وحقوقها لأصحابها.
              </>
            ) : (
              <>من {s.channel} على يوتيوب، وحقوقها لأصحابها.</>
            )}
          </p>
        </details>
      ))}
    </section>
  );
}

// ── Search ────────────────────────────────────────────────────────────────

interface Hit {
  n: number;
  name: string;
  p: number;
  text: string;
}

let searchCache: Promise<{ data: SearchData; norm: string[][] }> | null = null;

/** The plain text of every paragraph, normalised once. */
function searchData() {
  if (!searchCache)
    searchCache = loadSearch().then(
      (data) => ({ data, norm: data.map(([, ps]) => ps.map(([, t]) => normalizeArabic(t))) }),
      (e) => {
        searchCache = null;
        throw e;
      },
    );
  return searchCache;
}

async function searchText(ix: SahabaIndex, terms: string[]): Promise<Hit[]> {
  const { data, norm } = await searchData();
  const names = new Map(entriesOf(ix).map((e) => [e.n, e.name]));
  const hits: Hit[] = [];
  data.forEach(([n, ps], k) => {
    ps.forEach(([p, text], j) => {
      if (matches(norm[k][j], terms)) hits.push({ n, name: names.get(n) ?? '', p, text });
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

function EntryLink({ e, last, terms = [] }: { e: EntryInfo; last?: boolean; terms?: string[] }) {
  return (
    <a class={`sr-chapter sh-entry${last ? ' is-last' : ''}`} href={`/sahaba/${e.n}`}>
      <span class="sr-chapter-n" title="رقم الترجمة في الكتاب">
        {arNum(e.n)}
      </span>
      <span class="sr-chapter-t">
        <Marked text={e.name} terms={terms} />
      </span>
      {WITH_VIDEOS.has(e.n) && (
        <span class="sh-entry-vid" title="لها دروس مرئية">
          <Icon name="play" size={12} label="لها دروس مرئية" />
        </span>
      )}
      <span class="sr-chapter-m" title={`نحو ${arNum(minutes(e.w))} دقيقة قراءة`}>
        {arNum(minutes(e.w))} د
      </span>
    </a>
  );
}

function Search({ ix, query }: { ix: SahabaIndex; query: string }) {
  const terms = useMemo(() => queryTerms(query), [query]);
  const hits = useSignal<Hit[] | null>(null);
  const failed = useSignal(false);
  const shown = useSignal(30);
  const byName = useMemo(
    () => entriesOf(ix).filter((e) => matches(normalizeArabic(`${e.name} ${e.h}`), terms)),
    [ix, terms.join(' ')],
  );
  useEffect(() => {
    let live = true;
    hits.value = null;
    failed.value = false;
    shown.value = 30;
    const t = setTimeout(() => {
      searchText(ix, terms).then(
        (h) => live && (hits.value = h),
        () => live && (failed.value = true),
      );
    }, 220);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [terms.join(' ')]);

  const q = query.trim();
  const list = hits.value;
  return (
    <>
      {byName.length > 0 && (
        <section class="sr-part" aria-label="في الأسماء">
          <h2 class="sr-part-title">في الأسماء</h2>
          <ol class="sr-chapters">
            {byName.map((e) => (
              <li key={e.n}>
                <EntryLink e={e} terms={terms} />
              </li>
            ))}
          </ol>
        </section>
      )}
      <section class="sr-results sh-results" aria-label="نتائج البحث في النصوص">
        <h2 class="sr-part-title">في النصوص</h2>
        {failed.value ? (
          <ErrorState text="تعذّر تحميل النصوص للبحث فيها. تحقّق من الاتصال ثم أعد المحاولة." />
        ) : !list ? (
          <Skeleton lines={4} />
        ) : (
          <>
            <p class="sr-count" role="status">
              {list.length
                ? `${plural(list.length, 'موضع واحد', 'موضعان', 'مواضع', 'موضعًا')} فيها «${q}»`
                : `لا يوجد «${q}» في نصوص التراجم`}
            </p>
            <ol class="sr-hit-list">
              {list.slice(0, shown.value).map((h) => (
                <li key={`${h.n}-${h.p}`}>
                  <a class="sr-hit" href={`/sahaba/${h.n}?p=${h.p}&q=${encodeURIComponent(q)}`}>
                    <span class="sr-hit-ch">{h.name}</span>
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
          </>
        )}
      </section>
    </>
  );
}

// ── The index: the list by class, search, and the videos ──────────────────

type Tab = 'list' | 'videos';

function EntryList({ ix }: { ix: SahabaIndex }) {
  const last = lastRead.value;
  return (
    <>
      {ix.groups.map((g) => (
        <section key={g.t} class="sr-part" aria-labelledby={`g-${g.list[0].n}`}>
          <h2 class="sr-part-title" id={`g-${g.list[0].n}`}>
            {g.t} <small class="sh-group-count">{entries(g.list.length)}</small>
          </h2>
          <p class="sh-group-note">{g.note}</p>
          <ol class="sr-chapters">
            {g.list.map((e) => (
              <li key={e.n}>
                <EntryLink e={e} last={e.n === last} />
              </li>
            ))}
          </ol>
        </section>
      ))}
    </>
  );
}

function IndexView({ tab }: { tab: Tab }) {
  const { route } = useLocation();
  const { data: ix, failed, retry } = useLoad('index', loadIndex);
  const query = useSignal('');
  const playing = useSignal<Playing | null>(null);
  const online = useOnline();
  usePageTitle(tab === 'videos' ? 'مرئيات سير الصحابة' : null);
  const all = ix ? entriesOf(ix) : [];
  const last = lastRead.value;
  const lastEntry = last ? all.find((e) => e.n === last) : undefined;

  return (
    <div class="seerah sahaba">
      <PageHeader banner="nabawi" title="سير الصحابة" subtitle="تراجمهم من «صفة الصفوة» لابن الجوزي، ودروس مرئية في سيرهم" />
      <Segmented
        label="القسم"
        value={tab}
        options={[
          { value: 'list', label: 'التراجم' },
          { value: 'videos', label: 'الدروس المرئية' },
        ]}
        onChange={(v) => route(v === 'list' ? '/sahaba' : '/sahaba/videos')}
      />
      {tab === 'videos' ? (
        <>
          {!online && <Offline />}
          <SeriesList
            onPlay={(p) => {
              quietQuran();
              playing.value = p;
            }}
          />
          <VideoSheet playing={playing.value} onClose={() => (playing.value = null)} />
        </>
      ) : failed ? (
        <ErrorState text="تعذّر تحميل التراجم. تحقّق من الاتصال ثم أعد المحاولة." onRetry={retry} />
      ) : !ix ? (
        <Skeleton lines={8} />
      ) : (
        <>
          <div class="sr-book card">
            <h2 class="sr-book-title">{ix.book}</h2>
            <p class="sr-book-note">
              للإمام أبي الفرج ابن الجوزي رحمه الله. تراجم الصحابة والصحابيات كما في الكتاب، على ترتيب مؤلفه في طبقاتهم، والأرقام
              أرقامها فيه.
            </p>
            <p class="sr-book-meta">
              {entries(all.length)} · لـ{arNum(WITH_VIDEOS.size)} منها دروس مرئية
            </p>
            {lastEntry && (
              <a class="btn btn-primary btn-sm sr-continue" href={`/sahaba/${lastEntry.n}`}>
                <Icon name="bookmark" size={16} /> أكمل: {lastEntry.name}
              </a>
            )}
          </div>
          <div class="sr-tools">
            <label class="search-field">
              <Icon name="search" size={18} />
              <input
                type="search"
                value={query.value}
                onInput={(e) => (query.value = e.currentTarget.value)}
                placeholder="ابحث باسم صحابي أو بكلمة من التراجم"
                aria-label="البحث في سير الصحابة"
                enterKeyHint="search"
              />
            </label>
          </div>
          {queryTerms(query.value).some((t) => t.length > 1) ? <Search ix={ix} query={query.value} /> : <EntryList ix={ix} />}
          <Credit ix={ix} />
        </>
      )}
    </div>
  );
}

// ── One companion ─────────────────────────────────────────────────────────

function EntryVideos({ n }: { n: number }) {
  const list = videosFor(n);
  const playing = useSignal<Playing | null>(null);
  const online = useOnline();
  if (!list.length) return null;
  return (
    <section class="sh-videos" id="videos" aria-labelledby="videos-title">
      <h2 class="sr-part-title" id="videos-title">
        دروس مرئية
      </h2>
      {!online && <Offline />}
      <ul class="sh-vids">
        {list.map(({ series, e }) => (
          <li key={e[0]}>
            <button
              type="button"
              class="sh-vid card"
              onClick={() => {
                quietQuran();
                playing.value = playingOf(series, e);
              }}
              aria-label={`تشغيل: ${series.title}، ${e[5] ?? series.teacher}`}
            >
              <span class="sh-vid-thumb">
                <img src={thumb(e[0])} alt="" loading="lazy" decoding="async" />
                <span class="sh-vid-play" aria-hidden="true">
                  <Icon name="play" size={18} />
                </span>
              </span>
              <span class="sh-vid-body">
                <span class="sh-vid-title">{series.title}</span>
                <span class="sh-vid-teacher">{e[5] ?? series.teacher}</span>
                <span class="sh-vid-dur">{arNum(e[3])}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      <p class="lib-fine">
        الدروس من قنوات أصحابها على يوتيوب وحقوقها لهم، وهي شرح وتعليق منهم، أما الترجمة أعلاه فبلفظ الكتاب. <a href="/sahaba/videos">كل الدروس</a>
      </p>
      <VideoSheet playing={playing.value} onClose={() => (playing.value = null)} />
    </section>
  );
}

function EntryView({ n }: { n: number }) {
  const { query } = useLocation();
  const { data: ix, failed: ixFailed, retry: retryIx } = useLoad('index', loadIndex);
  const { data: entry, failed, retry } = useLoad(`entry:${n}`, () => loadEntry(n));
  const all = ix ? entriesOf(ix) : [];
  const at = all.findIndex((e) => e.n === n);
  const info = at >= 0 ? all[at] : undefined;
  const group = ix ? groupOf(ix, n) : undefined;
  const terms = useMemo(() => queryTerms(query.q ?? ''), [query.q]);
  const target = Number(query.p);
  const vids = videosFor(n).length;
  usePageTitle(info?.name ?? null);

  useEffect(() => {
    lastRead.value = n;
  }, [n]);

  // From a search result: bring its paragraph into view.
  useEffect(() => {
    if (!entry || !Number.isInteger(target)) return;
    const el = document.getElementById(`p-${target}`);
    (el?.querySelector('mark') ?? el)?.scrollIntoView({ block: 'center' });
  }, [entry, target]);

  if (ix && !info) return <NotFound />;
  if (failed || ixFailed)
    return (
      <div class="seerah sahaba">
        <ErrorState
          text="تعذّر تحميل هذه الترجمة. تحقّق من الاتصال ثم أعد المحاولة."
          onRetry={() => {
            retry();
            retryIx();
          }}
        />
      </div>
    );

  const prev = at > 0 ? all[at - 1] : undefined;
  const next = at >= 0 && at + 1 < all.length ? all[at + 1] : undefined;
  return (
    <div class="seerah sahaba sr-reader">
      <nav class="sr-crumbs" aria-label="مسار الصفحة">
        <a href="/sahaba">
          <Icon name="list" size={16} /> سير الصحابة
        </a>
      </nav>
      <header class="sr-head">
        <p class="page-kicker">{info && group ? `${group.t} · الترجمة ${arNum(n)} في الكتاب` : ' '}</p>
        <h1 class="page-title">{info?.name ?? entry?.name ?? ' '}</h1>
        {info && (
          <p class="page-sub sh-head-meta">
            <span>نحو {arNum(minutes(info.w))} دقيقة قراءة</span>
            {vids > 0 && (
              <a href="#videos" class="sh-head-vids">
                <Icon name="play" size={14} /> {videoLessons(vids)}
              </a>
            )}
          </p>
        )}
      </header>
      {!entry ? (
        <Skeleton lines={10} />
      ) : (
        <div class="sr-text">
          <h2 class="sr-h sh-source-h">{entry.h}</h2>
          {entry.b.map((b, i) =>
            typeof b === 'string' ? (
              <Paragraph key={i} id={`p-${i}`} text={b} terms={i === target ? terms : []} />
            ) : 'h' in b ? (
              <h3 key={i} id={`p-${i}`} class="sr-h sh-sub-h">
                {b.h}
              </h3>
            ) : (
              <Poem key={i} id={`p-${i}`} lines={b.v} terms={i === target ? terms : []} />
            ),
          )}
        </div>
      )}
      {entry && info && <EntryVideos n={n} />}
      {entry && (
        <nav class="sr-pager" aria-label="التنقل بين التراجم">
          {prev ? (
            <a class="sr-pager-link is-prev" href={`/sahaba/${prev.n}`}>
              <small>السابق</small>
              <span>{prev.name}</span>
            </a>
          ) : (
            <span />
          )}
          {next ? (
            <a class="sr-pager-link is-next" href={`/sahaba/${next.n}`}>
              <small>التالي</small>
              <span>{next.name}</span>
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

export default function SahabaPage(): JSX.Element {
  const { params } = useRoute();
  if (params.n === undefined) return <IndexView tab="list" />;
  if (params.n === 'videos') return <IndexView tab="videos" />;
  const n = Number(params.n);
  if (!/^\d{1,3}$/.test(params.n) || n < 1) return <NotFound />;
  return <EntryView key={n} n={n} />;
}
