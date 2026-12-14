import type { ComponentChildren } from 'preact';
import { useSignal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { pause, status } from '../../audio/player';
import { arNum } from '../../lib/arabic';
import { photoFor } from '../../data/photos';
import { Icon } from '../../ui/Icon';
import { PageHeader, Segmented } from '../../ui/kit';
import { Sheet } from '../../ui/Sheet';
import { PEOPLE, SITES, VIDEOS, channelUrl, embedUrl, thumb, watchUrl, type LibPerson, type LibVideo } from './library-data';
import './library.css';

type Tab = 'all' | 'recitation' | 'tajweed' | 'talks' | 'khutba' | 'sites';

const TABS: { value: Tab; label: string }[] = [
  { value: 'all', label: 'الكل' },
  { value: 'recitation', label: 'تلاوات' },
  { value: 'tajweed', label: 'تعلّم التجويد' },
  { value: 'talks', label: 'دروس وبودكاست' },
  { value: 'khutba', label: 'خطب' },
  { value: 'sites', label: 'مواقع مفيدة' },
];

const isTalk = (v: LibVideo) => v.category === 'podcast' || v.category === 'lesson';

function VideoCard({ v, onPlay }: { v: LibVideo; onPlay: (v: LibVideo) => void }) {
  const avatar = v.reciterId ? photoFor(v.reciterId) : undefined;
  return (
    <button class="lib-card" onClick={() => onPlay(v)} aria-label={`تشغيل: ${v.title}`}>
      <span class="lib-thumb">
        <img src={thumb(v.id)} alt="" width={480} height={360} loading="lazy" decoding="async" referrerpolicy="no-referrer" />
        <span class="lib-play" aria-hidden="true">
          <Icon name="play" size={18} />
        </span>
        {v.duration && <span class="lib-duration">{arNum(v.duration)}</span>}
      </span>
      <span class="lib-meta">
        {avatar && <img class="lib-avatar" src={avatar} alt="" width={32} height={32} loading="lazy" decoding="async" />}
        <span class="lib-meta-text">
          <span class="lib-title" title={v.title}>
            {v.title}
          </span>
          <span class="lib-author">{v.author}</span>
        </span>
      </span>
    </button>
  );
}

function Rail({ videos, onPlay }: { videos: LibVideo[]; onPlay: (v: LibVideo) => void }) {
  const track = useRef<HTMLDivElement>(null);
  const scroll = (dir: 1 | -1) => track.current?.scrollBy({ left: -dir * track.current.clientWidth * 0.8, behavior: 'smooth' });
  return (
    <div class="lib-rail-wrap">
      <div class="lib-rail" ref={track}>
        {videos.map((v) => (
          <VideoCard key={v.id} v={v} onPlay={onPlay} />
        ))}
      </div>
      {videos.length > 3 && (
        <div class="lib-rail-arrows">
          <button class="icon-btn" onClick={() => scroll(-1)} aria-label="السابق">
            <Icon name="chevronRight" size={20} />
          </button>
          <button class="icon-btn" onClick={() => scroll(1)} aria-label="التالي">
            <Icon name="chevronLeft" size={20} />
          </button>
        </div>
      )}
    </div>
  );
}

function Section({ title, note, children, link }: { title: string; note?: string; children: ComponentChildren; link?: { href: string; label: string } }) {
  return (
    <section class="lib-section">
      <header class="lib-section-head">
        <div>
          <h2 class="lib-section-title">{title}</h2>
          {note && <p class="lib-section-note">{note}</p>}
        </div>
        {link && (
          <a class="lib-channel" href={link.href} target="_blank" rel="noopener noreferrer">
            {link.label} <Icon name="chevronLeft" size={16} />
          </a>
        )}
      </header>
      {children}
    </section>
  );
}

function personTitle(p: LibPerson) {
  return p.honorific ? `${p.honorific} ${p.name}` : p.name;
}

function Recitations({ onPlay }: { onPlay: (v: LibVideo) => void }) {
  const list = VIDEOS.filter((v) => v.category === 'recitation');
  if (!list.length) return null;
  return (
    <Section title="تلاوات مرئية" note="تسجيلات مصورة لكبار القرّاء من قنواتها">
      <Rail videos={list} onPlay={onPlay} />
    </Section>
  );
}

/** One rail per presenter, in the order of `people` (beginners' courses first). */
function Tajweed({ onPlay }: { onPlay: (v: LibVideo) => void }) {
  return (
    <>
      {PEOPLE.filter((p) => p.kind === 'tajweed').map((p) => {
        const list = VIDEOS.filter((v) => v.person === p.key && v.category === 'tajweed');
        if (!list.length) return null;
        return (
          <Section key={p.key} title={personTitle(p)} note={p.note} link={{ href: channelUrl(p), label: 'القناة' }}>
            <Rail videos={list} onPlay={onPlay} />
          </Section>
        );
      })}
    </>
  );
}

function Talks({ onPlay }: { onPlay: (v: LibVideo) => void }) {
  return (
    <>
      {PEOPLE.filter((p) => p.kind !== 'recitation' && p.kind !== 'khutba' && p.kind !== 'tajweed').map((p) => {
        const list = VIDEOS.filter((v) => v.person === p.key && isTalk(v));
        if (!list.length) return null;
        return (
          <Section key={p.key} title={personTitle(p)} note={p.note} link={{ href: channelUrl(p), label: 'القناة' }}>
            <Rail videos={list} onPlay={onPlay} />
          </Section>
        );
      })}
    </>
  );
}

function Khutbas({ onPlay }: { onPlay: (v: LibVideo) => void }) {
  const list = VIDEOS.filter((v) => v.category === 'khutba');
  if (!list.length) return null;
  return (
    <Section title="خطب الجمعة" note="من المنابر الكبرى">
      <Rail videos={list} onPlay={onPlay} />
    </Section>
  );
}

function Sites() {
  if (!SITES.length) return null;
  return (
    <Section title="مواقع مفيدة" note="مكتبات ومراجع موثوقة للقراءة والبحث">
      <ul class="lib-sites">
        {SITES.map((s) => (
          <li key={s.url}>
            <a class="lib-site" href={s.url} target="_blank" rel="noopener noreferrer">
              <span class="lib-site-name">{s.name}</span>
              <span class="lib-site-note">{s.note}</span>
              <span class="lib-site-host" dir="ltr">
                {new URL(s.url).hostname.replace(/^www\./, '')}
              </span>
            </a>
          </li>
        ))}
      </ul>
    </Section>
  );
}

export default function LibraryPage() {
  const tab = useSignal<Tab>('all');
  const playing = useSignal<LibVideo | null>(null);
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

  const play = (v: LibVideo) => {
    // One sound at a time: pause the Quran player before the video starts.
    if (status.value === 'playing' || status.value === 'loading') pause();
    playing.value = v;
  };
  const v = playing.value;
  const t = tab.value;

  return (
    <div class="library">
      <PageHeader
        banner="reading"
        kicker="جديد"
        title="المكتبة المرئية"
        subtitle="تلاوات مصورة، ودروس في التجويد، ومحاضرات، وبودكاست، وخطب مختارة من يوتيوب"
      />

      <div class="lib-tabs">
        <Segmented value={t} options={TABS} onChange={(x) => (tab.value = x)} label="أقسام المكتبة" scroll />
      </div>

      {!online.value && (
        <p class="lib-offline" role="status">
          <Icon name="info" size={18} /> المقاطع تحتاج إلى اتصال بالإنترنت، أما بقية تراتيل فتعمل دونه.
        </p>
      )}

      {(t === 'all' || t === 'recitation') && <Recitations onPlay={play} />}
      {(t === 'all' || t === 'tajweed') && <Tajweed onPlay={play} />}
      {(t === 'all' || t === 'talks') && <Talks onPlay={play} />}
      {(t === 'all' || t === 'khutba') && <Khutbas onPlay={play} />}
      {(t === 'all' || t === 'sites') && <Sites />}

      <p class="lib-fine">المقاطع تُعرض من يوتيوب وحقوقها لأصحابها.</p>

      <Sheet open={!!v} onClose={() => (playing.value = null)} title={v?.title} class="lib-sheet">
        {v && (
          <div class="lib-player">
            <div class="lib-frame">
              <iframe
                src={embedUrl(v.id)}
                title={v.title}
                allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                allowFullScreen
                referrerpolicy="strict-origin-when-cross-origin"
              />
            </div>
            <p class="lib-player-author">{v.author}</p>
            <a class="btn btn-outline btn-sm" href={watchUrl(v.id)} target="_blank" rel="noopener noreferrer">
              <Icon name="share" size={16} /> فتح في يوتيوب
            </a>
          </div>
        )}
      </Sheet>
    </div>
  );
}
