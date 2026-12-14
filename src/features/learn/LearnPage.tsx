import { useSignal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { useRoute } from 'preact-iso';
import { pause, status } from '../../audio/player';
import { arNum, plural } from '../../lib/arabic';
import { usePageTitle } from '../../lib/title';
import { Icon } from '../../ui/Icon';
import { Empty, PageHeader, Progress, Segmented } from '../../ui/kit';
import { Sheet } from '../../ui/Sheet';
import { embedUrl, thumb, watchUrl } from '../library/library-data';
import {
  COURSES,
  MUTUN,
  courseByKey,
  courseHours,
  learnProgress,
  markSeen,
  nextIndex,
  playlistUrl,
  seenCount,
  type Course,
  type CourseGroup,
} from './learn-data';
import '../library/library.css';
import './learn.css';

type Tab = CourseGroup | 'mutun';

const TABS: { value: Tab; label: string }[] = [
  { value: 'tajweed', label: 'تجويد رواية حفص' },
  { value: 'riwayat', label: 'الروايات' },
  { value: 'mutun', label: 'المتون' },
];

const lessons = (n: number) => plural(n, 'درس واحد', 'درسان', 'دروس', 'درسًا');

/** What the video sheet is showing: a lesson of a course, or a matn recording. */
type Playing = { id: string; title: string; sub: string; course?: Course; index?: number };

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
      <Icon name="info" size={18} /> الدروس تحتاج إلى اتصال بالإنترنت، أما بقية تراتيل فتعمل دونه.
    </p>
  );
}

function VideoSheet({ playing, onClose, onNext }: { playing: Playing | null; onClose: () => void; onNext?: () => void }) {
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
          <div class="learn-player-actions">
            {onNext && (
              <button type="button" class="btn btn-primary btn-sm" onClick={onNext}>
                الدرس التالي <Icon name="chevronLeft" size={16} />
              </button>
            )}
            <a class="btn btn-outline btn-sm" href={watchUrl(p.id)} target="_blank" rel="noopener noreferrer">
              <Icon name="share" size={16} /> فتح في يوتيوب
            </a>
          </div>
        </div>
      )}
    </Sheet>
  );
}

function CourseCard({ c }: { c: Course }) {
  const seen = seenCount(c);
  const next = nextIndex(c);
  const cover = c.episodes[next ?? 0][0];
  return (
    <a class="learn-card card" href={`/learn/${c.key}`}>
      <span class="learn-card-thumb">
        <img src={thumb(cover)} alt="" loading="lazy" decoding="async" />
        <span class="learn-card-count">{lessons(c.episodes.length)}</span>
      </span>
      <span class="learn-card-body">
        <span class="learn-card-title">{c.title}</span>
        <span class="learn-card-teacher">{c.teacher}</span>
        <span class="learn-card-note">{c.note}</span>
        {seen > 0 ? (
          <span class="learn-card-progress">
            <Progress value={seen} max={c.episodes.length} label={`التقدّم في ${c.title}`} />
            <span>
              {next === null ? 'فتحتَ كل الدروس' : `${arNum(seen)} من ${arNum(c.episodes.length)}، التالي: ${c.episodes[next][1]}`}
            </span>
          </span>
        ) : (
          <span class="learn-card-meta">نحو {plural(courseHours(c), 'ساعة واحدة', 'ساعتين', 'ساعات', 'ساعة')} من الدروس</span>
        )}
      </span>
    </a>
  );
}

function Courses({ group }: { group: CourseGroup }) {
  const list = COURSES.filter((c) => c.group === group);
  return (
    <section class="learn-section">
      <p class="learn-intro">
        {group === 'tajweed'
          ? 'ابدأ بدورة «تعلّم التجويد» القصيرة أو بالتجويد المصوّر أو بتحفة الأطفال، ثم الجزرية. والمصحف المعلّم للتطبيق: يقرأ الشيخ وتردّد بعده.'
          : 'أصول الروايات الأخرى، بعد إتقان رواية حفص. والروايات نفسها في المصحف: من إعدادات القراءة ← الرواية.'}
      </p>
      <div class="learn-grid">
        {list.map((c) => (
          <CourseCard key={c.key} c={c} />
        ))}
      </div>
    </section>
  );
}

function Mutun({ onPlay }: { onPlay: (p: Playing) => void }) {
  return (
    <section class="learn-section">
      <p class="learn-intro">متون التجويد والقراءات بصوت د. أيمن رشدي سويد، من قناته الرسمية. استمع إليها مرارًا تسهل عليك قراءتها وحفظها.</p>
      <ul class="learn-mutun">
        {MUTUN.map((m) => (
          <li key={m.key}>
            <button
              type="button"
              class="learn-matn card"
              onClick={() => onPlay({ id: m.id, title: m.title, sub: `قراءة د. أيمن رشدي سويد، ${m.author}` })}
            >
              <span class="learn-matn-thumb">
                <img src={thumb(m.id)} alt="" loading="lazy" decoding="async" />
                <span class="learn-play" aria-hidden="true">
                  <Icon name="play" size={20} />
                </span>
              </span>
              <span class="learn-card-body">
                <span class="learn-card-title">{m.title}</span>
                <span class="learn-card-teacher">للإمام {m.author}</span>
                <span class="learn-card-note">{m.note}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Home() {
  const tab = useSignal<Tab>('tajweed');
  const playing = useSignal<Playing | null>(null);
  const online = useOnline();
  const t = tab.value;
  // Re-render when progress changes elsewhere (another tab or a restore).
  void learnProgress.value;

  return (
    <div class="library learn">
      <PageHeader
        banner="rahl"
        kicker="جديد"
        title="تعلّم القرآن"
        subtitle="دورات في تجويد رواية حفص وأصول الروايات، ومتون التجويد والقراءات، من قنوات المشايخ والمؤسسات أنفسهم"
      />
      <div class="lib-tabs">
        <Segmented value={t} options={TABS} onChange={(x) => (tab.value = x)} label="أقسام التعلّم" scroll />
      </div>
      {!online && <Offline />}
      {t === 'mutun' ? (
        <Mutun
          onPlay={(p) => {
            quietQuran();
            playing.value = p;
          }}
        />
      ) : (
        <Courses group={t} />
      )}
      <p class="lib-fine">الدروس تُعرض من يوتيوب وحقوقها لأصحابها، وتقدّمك فيها محفوظ على جهازك.</p>
      <VideoSheet playing={playing.value} onClose={() => (playing.value = null)} />
    </div>
  );
}

function CourseView({ c }: { c: Course }) {
  const playing = useSignal<Playing | null>(null);
  usePageTitle(c.title);
  const online = useOnline();
  const seen = new Set(learnProgress.value[c.key]?.seen ?? []);
  const last = learnProgress.value[c.key]?.last;
  const next = nextIndex(c);
  const count = seenCount(c);

  const open = (i: number) => {
    const e = c.episodes[i];
    quietQuran();
    markSeen(c.key, e[0]);
    playing.value = {
      id: e[0],
      title: e[1],
      sub: `الدرس ${arNum(i + 1)} من ${arNum(c.episodes.length)}، ${c.teacher}`,
      course: c,
      index: i,
    };
  };
  const p = playing.value;
  const hasNext = p?.index != null && p.index + 1 < c.episodes.length;

  return (
    <div class="learn">
      <a class="learn-back" href="/learn">
        <Icon name="chevronRight" size={18} /> كل الدورات
      </a>
      <PageHeader title={c.title} subtitle={`${c.teacher}، ${lessons(c.episodes.length)}`} />
      <p class="learn-course-note">{c.note}</p>
      {!online && <Offline />}

      <div class="learn-course-bar card">
        <div class="learn-course-progress">
          <Progress value={count} max={c.episodes.length} label="التقدّم في الدورة" />
          <span>{count ? `فتحتَ ${arNum(count)} من ${arNum(c.episodes.length)}` : 'لم تبدأ بعد'}</span>
        </div>
        {next !== null && (
          <button type="button" class="btn btn-primary" onClick={() => open(next)}>
            <Icon name="play" size={18} /> {count ? `تابع: الدرس ${arNum(next + 1)}` : 'ابدأ الدرس الأول'}
          </button>
        )}
      </div>

      <ol class="learn-lessons">
        {c.episodes.map((e, i) => (
          <li key={e[0]}>
            <button
              type="button"
              class={`learn-lesson${seen.has(e[0]) ? ' seen' : ''}${e[0] === last ? ' last' : ''}`}
              onClick={() => open(i)}
              aria-label={`الدرس ${arNum(i + 1)}: ${e[1]}${seen.has(e[0]) ? '، فُتح من قبل' : ''}`}
            >
              <span class="learn-lesson-num">{seen.has(e[0]) ? <Icon name="check" size={16} /> : arNum(i + 1)}</span>
              <span class="learn-lesson-label">{e[1]}</span>
              {e[3] && <span class="learn-lesson-dur">{arNum(e[3])}</span>}
            </button>
          </li>
        ))}
      </ol>

      <p class="lib-fine">
        من{' '}
        <a href={playlistUrl(c)} target="_blank" rel="noopener noreferrer">
          {c.channel}
        </a>{' '}
        على يوتيوب، وحقوقها لأصحابها.
      </p>

      <VideoSheet playing={p} onClose={() => (playing.value = null)} onNext={hasNext ? () => open(p!.index! + 1) : undefined} />
    </div>
  );
}

export default function LearnPage() {
  const { params } = useRoute();
  if (!params.course) return <Home />;
  const c = courseByKey(params.course);
  if (!c)
    return (
      <Empty icon="info" title="لم نجد هذه الدورة">
        <a class="btn btn-outline" href="/learn">
          كل الدورات
        </a>
      </Empty>
    );
  return <CourseView c={c} />;
}
