/**
 * «تلاواتي»: everything the listener made their own — the downloads, per reciter
 * and all together, their playlists, and what they played lately. Every list
 * plays in order with each surah in the voice it was saved with.
 */
import { useSignal } from '@preact/signals';
import { useEffect, useMemo } from 'preact/hooks';
import { surahCount } from '../../audio/AddToList';
import { toneFor } from '../../audio/featured';
import {
  deletePlaylist,
  groupDownloads,
  movePlaylistItem,
  playlists,
  recent,
  removeFromPlaylist,
  renamePlaylist,
  addToPlaylist,
  createPlaylist,
  shuffled,
  type DownloadGroup,
  type Playlist,
  type QueueItem,
} from '../../audio/library';
import {
  batchDownload,
  downloadMany,
  downloads,
  downloadState,
  removeDownloadSoftly,
  removeDownloads,
  stopBatchDownload,
} from '../../audio/offline';
import { lastSession, playQueue, playSurah, queue, resumeLast, track } from '../../audio/player';
import { findRecitation, loadRecitations, recitations, styleLabel, surahUrl } from '../../audio/reciters';
import { photoFor } from '../../data/photos';
import { arNum, plural } from '../../lib/arabic';
import { bytes } from '../../lib/format';
import { chapter } from '../../quran/data';
import { prefs } from '../../state/prefs';
import { CoverBadge } from '../../ui/art/Cover';
import { Icon } from '../../ui/Icon';
import { PageHeader } from '../../ui/kit';
import { Sheet } from '../../ui/Sheet';
import { SurahPicker } from '../../ui/SurahPicker';
import { toast } from '../../ui/toast';
import { ListenTabs } from './ListenTabs';
import './listen.css';
import './mine.css';

/** Juz 'Amma: an-Naba' to an-Nas. */
const JUZ_AMMA = Array.from({ length: 37 }, (_, i) => 78 + i);

const itemsOf = (g: DownloadGroup): QueueItem[] => g.items.map((i) => ({ rec: g.rec, surah: i.surah }));
const isCurrent = (it: QueueItem) => {
  const t = track.value;
  return t?.kind === 'surah' && t.surah === it.surah && t.recitation.id === it.rec;
};

function downloaded(it: QueueItem): boolean {
  const r = findRecitation(it.rec);
  return !!r && downloadState.value[surahUrl(r, it.surah)] === 'done';
}

function Avatar({ reciterId, size = 48 }: { reciterId: number; size?: number }) {
  return reciterId ? (
    <CoverBadge seed={reciterId} tone={toneFor(reciterId)} size={size} photo={photoFor(reciterId)} />
  ) : (
    <span class="mine-tile" style={{ width: `${size}px`, height: `${size}px` }} aria-hidden="true">
      <Icon name="mic" size={20} />
    </span>
  );
}

export default function MinePage() {
  useEffect(() => {
    void loadRecitations().catch(() => {});
  }, []);

  const groups = useMemo(() => groupDownloads(downloads.value, recitations.value), [downloads.value, recitations.value]);
  const playableGroups = groups.filter((g) => g.rec);
  const allItems = playableGroups.flatMap(itemsOf);
  const total = groups.reduce((t, g) => t + g.size, 0);
  const count = groups.reduce((t, g) => t + g.items.length, 0);

  const openGroup = useSignal<number | null>(null);
  const openList = useSignal<string | null>(null);
  const group = openGroup.value != null ? groups.find((g) => g.rec === openGroup.value) : undefined;
  const list = openList.value ? playlists.value.find((p) => p.id === openList.value) : undefined;
  const current = findRecitation(prefs.value.reciter);

  const recentItems = recent.value.filter((r) => findRecitation(r.rec));

  return (
    <div class="listen mine">
      <PageHeader
        banner="domes"
        kicker="مجلس التلاوة"
        title="الاستماع للقرآن"
        subtitle="أكثر من مئتي قارئ بتسجيلاتهم الكاملة، والآية تتظلل أمامك مع التلاوة"
      />
      <ListenTabs current="mine" />

      <BatchBar />

      {recentItems.length > 0 && (
        <section class="mine-section" aria-labelledby="mine-recent">
          <h2 class="section-title" id="mine-recent">
            استمعت مؤخرًا
          </h2>
          <ul class="mine-recent">
            {recentItems.map((r) => {
              const rec = findRecitation(r.rec)!;
              const last = lastSession.value;
              const resume = last && last.recitation === r.rec && last.surah === r.surah;
              return (
                <li key={`${r.rec}-${r.surah}`}>
                  <button
                    type="button"
                    class={`mine-recent-card card${isCurrent(r) ? ' on' : ''}`}
                    onClick={() => (resume ? resumeLast() : void playSurah(r.surah, { recitationId: r.rec }))}
                  >
                    <Avatar reciterId={rec.reciterId} size={40} />
                    <span class="mine-recent-name display">{chapter(r.surah).ar}</span>
                    <span class="mine-recent-voice">{rec.name}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section class="mine-section" aria-labelledby="mine-dl">
        <div class="mine-head">
          <div>
            <h2 class="section-title" id="mine-dl">
              المحمّلة
            </h2>
            {count > 0 && (
              <p class="mine-sub">
                {surahCount(count)} بصوت {plural(groups.length, 'قارئ واحد', 'قارئين', 'قرّاء', 'قارئًا')} · {bytes(total)}
              </p>
            )}
          </div>
          {allItems.length > 0 && (
            <div class="mine-actions">
              <button type="button" class="btn btn-primary btn-sm" onClick={() => playQueue(allItems, 'كل المحمّل')}>
                <Icon name="play" size={16} /> شغّل الكل
              </button>
              <button
                type="button"
                class="icon-btn"
                onClick={() => playQueue(shuffled(allItems), 'كل المحمّل')}
                aria-label="شغّل كل المحمّل بترتيب عشوائي"
                title="ترتيب عشوائي"
              >
                <Icon name="shuffle" size={20} />
              </button>
            </div>
          )}
        </div>

        {groups.length ? (
          <ul class="mine-rows">
            {groups.map((g) => (
              <li key={g.rec || g.name} class="mine-row card">
                <button type="button" class="mine-row-main" onClick={() => (openGroup.value = g.rec)} disabled={!g.rec}>
                  <Avatar reciterId={g.reciterId} />
                  <span class="mine-row-text">
                    <strong>{g.name}</strong>
                    <span>
                      {g.style && <>{styleLabel(g)} · </>}
                      {surahCount(g.items.length)} · {bytes(g.size)}
                    </span>
                  </span>
                  {g.rec > 0 && <Icon name="chevronLeft" size={18} class="mine-chev" />}
                </button>
                {g.rec > 0 && (
                  <button
                    type="button"
                    class="play-btn"
                    onClick={() => playQueue(itemsOf(g), g.name)}
                    aria-label={`تشغيل ما حمّلته بصوت ${g.name}`}
                  >
                    <Icon name="play" size={18} />
                  </button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <div class="mine-empty card">
            <Icon name="download" size={22} />
            <p>
              <strong>لم تحمّل أي تلاوة بعد.</strong> حمّل السور من «القرّاء والسور» بزر التحميل بجوار كل سورة، فتسمعها هنا ولو بلا
              إنترنت.
            </p>
            {current && (
              <button
                type="button"
                class="btn btn-outline btn-sm"
                disabled={!!batchDownload.value}
                onClick={() => void downloadMany(JUZ_AMMA.map((s) => ({ rec: current, surah: s })), `جزء عمّ بصوت ${current.name}`)}
              >
                <Icon name="download" size={16} /> حمّل جزء عمّ بصوت {current.name}
              </button>
            )}
          </div>
        )}
      </section>

      <Playlists onOpen={(id) => (openList.value = id)} />

      <GroupSheet group={group} onClose={() => (openGroup.value = null)} />
      <ListSheet list={list} onClose={() => (openList.value = null)} />
    </div>
  );
}

function BatchBar() {
  const b = batchDownload.value;
  if (!b) return null;
  return (
    <div class="mine-batch card" role="status">
      <span class="mine-batch-text">
        <strong>يحمّل {b.label}</strong>
        <span>
          {arNum(b.done)} من {arNum(b.total)}
        </span>
      </span>
      <span class="mine-batch-bar" aria-hidden="true">
        <i style={{ width: `${(b.done / b.total) * 100}%` }} />
      </span>
      <button type="button" class="btn btn-ghost btn-sm" onClick={stopBatchDownload}>
        إيقاف
      </button>
    </div>
  );
}

function Playlists({ onOpen }: { onOpen: (id: string) => void }) {
  const lists = playlists.value;
  return (
    <section class="mine-section" aria-labelledby="mine-lists">
      <div class="mine-head">
        <div>
          <h2 class="section-title" id="mine-lists">
            قوائمي
          </h2>
          <p class="mine-sub">سور تختارها بأي صوت، محمّلة أو غير محمّلة، وتسمعها متتابعة.</p>
        </div>
        <div class="mine-actions">
          <button
            type="button"
            class="btn btn-outline btn-sm"
            onClick={() => onOpen(createPlaylist(`قائمة ${arNum(lists.length + 1)}`).id)}
          >
            <Icon name="plus" size={16} /> قائمة جديدة
          </button>
        </div>
      </div>
      {lists.length ? (
        <ul class="mine-rows">
          {lists.map((p) => {
            const voices = new Set(p.items.map((i) => i.rec)).size;
            const one = voices === 1 ? findRecitation(p.items[0].rec) : undefined;
            return (
              <li key={p.id} class="mine-row card">
                <button type="button" class="mine-row-main" onClick={() => onOpen(p.id)}>
                  <span class="mine-tile" aria-hidden="true">
                    <Icon name="list" size={20} />
                  </span>
                  <span class="mine-row-text">
                    <strong>{p.name}</strong>
                    <span>
                      {p.items.length ? surahCount(p.items.length) : 'فارغة'}
                      {one ? ` · بصوت ${one.name}` : voices > 1 ? ` · ${plural(voices, 'صوت واحد', 'صوتان', 'أصوات', 'صوتًا')}` : ''}
                    </span>
                  </span>
                  <Icon name="chevronLeft" size={18} class="mine-chev" />
                </button>
                {p.items.length > 0 && (
                  <button type="button" class="play-btn" onClick={() => playQueue(p.items, p.name)} aria-label={`تشغيل قائمة ${p.name}`}>
                    <Icon name="play" size={18} />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <div class="mine-empty card">
          <Icon name="listPlus" size={22} />
          <p>
            اجمع السور التي تحب سماعها في قائمة، كل سورة بالصوت الذي تختاره. أضفها بزر <Icon name="listPlus" size={14} /> بجوار
            السورة في «القرّاء والسور» أو في المشغّل.
          </p>
        </div>
      )}
    </section>
  );
}

function GroupSheet({ group: g, onClose }: { group?: DownloadGroup; onClose: () => void }) {
  const confirm = useSignal(false);
  useEffect(() => {
    confirm.value = false;
  }, [g?.rec]);
  const rec = g ? findRecitation(g.rec) : undefined;
  const items = g ? itemsOf(g) : [];
  const missingAmma = rec ? JUZ_AMMA.filter((s) => rec.surahs.has(s) && !g!.items.some((i) => i.surah === s)) : [];

  return (
    <Sheet open={!!g} onClose={onClose} title={g?.name ?? ''} class="mine-sheet">
      {g && (
        <div class="mine-detail">
          <p class="mine-sub">
            {rec ? `${rec.style} · ` : ''}
            {surahCount(g.items.length)} · {bytes(g.size)}
          </p>
          <div class="mine-actions">
            <button type="button" class="btn btn-primary btn-sm" onClick={() => playQueue(items, g.name)}>
              <Icon name="play" size={16} /> شغّل الكل
            </button>
            <button type="button" class="btn btn-ghost btn-sm" onClick={() => playQueue(shuffled(items), g.name)}>
              <Icon name="shuffle" size={16} /> عشوائي
            </button>
            {rec && missingAmma.length > 0 && (
              <button
                type="button"
                class="btn btn-ghost btn-sm"
                disabled={!!batchDownload.value}
                onClick={() => void downloadMany(missingAmma.map((s) => ({ rec, surah: s })), `جزء عمّ بصوت ${rec.name}`)}
              >
                <Icon name="download" size={16} /> أكمل جزء عمّ
              </button>
            )}
          </div>
          <BatchBar />
          <ol class="mine-items">
            {g.items.map((i, n) => (
              <li key={i.surah} class={`mine-item${isCurrent({ rec: g.rec, surah: i.surah }) ? ' on' : ''}`}>
                <button type="button" class="mine-item-main" onClick={() => playQueue(items, g.name, n)}>
                  <span class="mine-item-num">{arNum(i.surah)}</span>
                  <span class="mine-item-text">
                    <strong>سورة {chapter(i.surah).ar}</strong>
                    <span>{bytes(i.size)}</span>
                  </span>
                </button>
                <button
                  type="button"
                  class="icon-btn"
                  onClick={() => removeDownloadSoftly(i.url)}
                  aria-label={`حذف تحميل سورة ${chapter(i.surah).ar}`}
                >
                  <Icon name="trash" size={18} />
                </button>
              </li>
            ))}
          </ol>
          <button
            type="button"
            class={`btn btn-sm ${confirm.value ? 'btn-danger' : 'btn-ghost'} mine-danger`}
            onClick={() => {
              if (!confirm.value) return void (confirm.value = true);
              void removeDownloads(g.items.map((i) => i.url));
              onClose();
            }}
          >
            <Icon name="trash" size={16} />{' '}
            {confirm.value ? `اضغط مرة أخرى لحذف ${surahCount(g.items.length)}` : `حذف كل ما حمّلته بصوت ${g.name}`}
          </button>
        </div>
      )}
    </Sheet>
  );
}

function ListSheet({ list: p, onClose }: { list?: Playlist; onClose: () => void }) {
  const editing = useSignal(false);
  const confirm = useSignal(false);
  const picking = useSignal(false);
  const name = useSignal('');
  useEffect(() => {
    editing.value = false;
    confirm.value = false;
    name.value = p?.name ?? '';
  }, [p?.id]);

  const current = findRecitation(prefs.value.reciter);
  const saved = p ? p.items.filter(downloaded).length : 0;
  const recsOf = (items: QueueItem[]) =>
    items.flatMap((it) => {
      const rec = findRecitation(it.rec);
      return rec ? [{ rec, surah: it.surah }] : [];
    });

  const finishEdit = () => {
    if (p) renamePlaylist(p.id, name.value);
    editing.value = false;
    confirm.value = false;
  };

  return (
    <Sheet open={!!p} onClose={onClose} title={p?.name ?? ''} class="mine-sheet">
      {p && (
        <div class="mine-detail">
          <p class="mine-sub">
            {p.items.length ? surahCount(p.items.length) : 'القائمة فارغة'}
            {p.items.length > 0 && <> · {saved === p.items.length ? 'كلها محمّلة' : `المحمّل منها ${arNum(saved)}`}</>}
          </p>

          {editing.value ? (
            <form
              class="atl-new"
              onSubmit={(e) => {
                e.preventDefault();
                finishEdit();
              }}
            >
              <input
                class="input"
                value={name.value}
                onInput={(e) => (name.value = e.currentTarget.value)}
                aria-label="اسم القائمة"
                maxLength={40}
              />
              <button type="submit" class="btn btn-primary">
                <Icon name="check" size={18} /> تم
              </button>
            </form>
          ) : (
            <div class="mine-actions">
              {p.items.length > 0 && (
                <>
                  <button type="button" class="btn btn-primary btn-sm" onClick={() => playQueue(p.items, p.name)}>
                    <Icon name="play" size={16} /> تشغيل
                  </button>
                  <button type="button" class="btn btn-ghost btn-sm" onClick={() => playQueue(shuffled(p.items), p.name)}>
                    <Icon name="shuffle" size={16} /> عشوائي
                  </button>
                  {saved < p.items.length && (
                    <button
                      type="button"
                      class="btn btn-ghost btn-sm"
                      disabled={!!batchDownload.value}
                      onClick={() => void downloadMany(recsOf(p.items), `قائمة «${p.name}»`)}
                    >
                      <Icon name="download" size={16} /> حمّل القائمة
                    </button>
                  )}
                </>
              )}
              <button type="button" class="btn btn-ghost btn-sm" onClick={() => (editing.value = true)}>
                <Icon name="pencil" size={16} /> تعديل
              </button>
            </div>
          )}
          <BatchBar />

          {p.items.length > 0 && (
            <ol class="mine-items">
              {p.items.map((it, n) => {
                const rec = findRecitation(it.rec);
                return (
                  <li key={`${it.rec}-${it.surah}`} class={`mine-item${isCurrent(it) ? ' on' : ''}`}>
                    <button
                      type="button"
                      class="mine-item-main"
                      onClick={() => playQueue(p.items, p.name, n)}
                      disabled={editing.value}
                    >
                      <span class="mine-item-num">{arNum(n + 1)}</span>
                      <span class="mine-item-text">
                        <strong>سورة {chapter(it.surah).ar}</strong>
                        <span>{rec ? `${rec.name} · ${styleLabel(rec)}` : '…'}</span>
                      </span>
                      {!editing.value && downloaded(it) && <Icon name="checkCircle" size={16} class="mine-saved" label="محمّلة" />}
                    </button>
                    {editing.value && (
                      <span class="mine-item-edit">
                        <button
                          type="button"
                          class="icon-btn"
                          disabled={n === 0}
                          onClick={() => movePlaylistItem(p.id, n, n - 1)}
                          aria-label={`تقديم سورة ${chapter(it.surah).ar}`}
                        >
                          <Icon name="chevronUp" size={18} />
                        </button>
                        <button
                          type="button"
                          class="icon-btn"
                          disabled={n === p.items.length - 1}
                          onClick={() => movePlaylistItem(p.id, n, n + 1)}
                          aria-label={`تأخير سورة ${chapter(it.surah).ar}`}
                        >
                          <Icon name="chevronDown" size={18} />
                        </button>
                        <button
                          type="button"
                          class="icon-btn"
                          onClick={() => removeFromPlaylist(p.id, n)}
                          aria-label={`إزالة سورة ${chapter(it.surah).ar} من القائمة`}
                        >
                          <Icon name="x" size={18} />
                        </button>
                      </span>
                    )}
                  </li>
                );
              })}
            </ol>
          )}

          {current && (
            <button type="button" class="btn btn-outline btn-sm mine-add" onClick={() => (picking.value = true)}>
              <Icon name="plus" size={16} /> أضف سورة بصوت {current.name}
            </button>
          )}

          {editing.value && (
            <button
              type="button"
              class={`btn btn-sm ${confirm.value ? 'btn-danger' : 'btn-ghost'} mine-danger`}
              onClick={() => {
                if (!confirm.value) return void (confirm.value = true);
                if (queue.value?.title === p.name) queue.value = null;
                deletePlaylist(p.id);
                onClose();
              }}
            >
              <Icon name="trash" size={16} /> {confirm.value ? 'اضغط مرة أخرى لحذف القائمة' : 'حذف القائمة'}
            </button>
          )}

          <SurahPicker
            open={picking.value}
            onClose={() => (picking.value = false)}
            title={`أضف سورة بصوت ${current?.name ?? ''}`}
            onPick={(c) => {
              picking.value = false;
              if (!current) return;
              if (!current.surahs.has(c.id)) return toast(`${current.name} لم يسجّل سورة ${c.ar} في هذه الرواية`);
              if (!addToPlaylist(p.id, { rec: current.id, surah: c.id })) toast(`سورة ${c.ar} بصوت ${current.name} في القائمة من قبل`);
            }}
          />
        </div>
      )}
    </Sheet>
  );
}
