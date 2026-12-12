import { useSignal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { arNum, plural } from '../lib/arabic';
import { chapter } from '../quran/data';
import { Icon } from '../ui/Icon';
import { Sheet } from '../ui/Sheet';
import { toast } from '../ui/toast';
import { addToPlaylist, createPlaylist, playlists, sameItem, type QueueItem } from './library';
import { findRecitation, styleLabel } from './reciters';

export const surahCount = (n: number) => plural(n, 'سورة واحدة', 'سورتان', 'سور', 'سورة');

/** «أضف إلى قائمة»: puts one surah, in one voice, into a playlist (or a new one). */
export function AddToListSheet({ item, onClose }: { item: QueueItem | null; onClose: () => void }) {
  const name = useSignal('');
  useEffect(() => {
    if (item) name.value = '';
  }, [item]);
  const rec = item ? findRecitation(item.rec) : undefined;

  const create = (e: Event) => {
    e.preventDefault();
    if (!item) return;
    const p = createPlaylist(name.value || `قائمة ${arNum(playlists.value.length + 1)}`, [item]);
    toast(`أُنشئت قائمة «${p.name}» وفيها سورة ${chapter(item.surah).ar}`);
    onClose();
  };

  return (
    <Sheet open={!!item} onClose={onClose} title="أضف إلى قائمة">
      {item && (
        <div class="atl">
          <p class="atl-what">
            سورة {chapter(item.surah).ar}
            {rec && (
              <span>
                {' '}
                بصوت {rec.name} · {styleLabel(rec)}
              </span>
            )}
          </p>
          {playlists.value.length > 0 && (
            <ul class="atl-lists">
              {playlists.value.map((p) => {
                const has = p.items.some((x) => sameItem(x, item));
                return (
                  <li key={p.id}>
                    <button
                      type="button"
                      class={`atl-list${has ? ' on' : ''}`}
                      disabled={has}
                      onClick={() => {
                        addToPlaylist(p.id, item);
                        toast(`أُضيفت سورة ${chapter(item.surah).ar} إلى «${p.name}»`);
                        onClose();
                      }}
                    >
                      <span class="atl-icon" aria-hidden="true">
                        <Icon name="list" size={18} />
                      </span>
                      <span class="atl-text">
                        <strong>{p.name}</strong>
                        <span>{has ? 'فيها هذه السورة بهذا الصوت' : surahCount(p.items.length)}</span>
                      </span>
                      <Icon name={has ? 'check' : 'plus'} size={18} />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          <form class="atl-new" onSubmit={create}>
            <input
              class="input"
              value={name.value}
              onInput={(e) => (name.value = e.currentTarget.value)}
              placeholder="اسم القائمة الجديدة"
              aria-label="اسم القائمة الجديدة"
              maxLength={40}
            />
            <button type="submit" class="btn btn-primary">
              <Icon name="plus" size={18} /> قائمة جديدة
            </button>
          </form>
        </div>
      )}
    </Sheet>
  );
}
