import { useSignal } from '@preact/signals';
import { useEffect, useMemo } from 'preact/hooks';
import { arNum, plural } from '../../lib/arabic';
import { chapter } from '../../quran/data';
import { BOOK_SHORT, type GharibRow, gharibRows, searchGharib, withoutPauses } from '../../quran/gharib';
import { Icon } from '../../ui/Icon';
import { GharibCredit, Meaning } from './GharibList';
import './gharib.css';

/** Shown before «عرض الكل». */
const FIRST = 3;

// The rows live for the session once loaded.
let rowsPromise: Promise<GharibRow[]> | null = null;
function loadRows(): Promise<GharibRow[]> {
  rowsPromise ??= gharibRows().catch((err: unknown) => {
    rowsPromise = null;
    throw err;
  });
  return rowsPromise;
}

/** The search page's «معاني الكلمات»: words of the Quran spelt like the query, with their meanings. */
export function GharibResults({ term }: { term: string }) {
  const rows = useSignal<GharibRow[] | null>(null);
  const all = useSignal(false);

  useEffect(() => {
    let live = true;
    loadRows()
      .then((r) => live && (rows.value = r))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    all.value = false;
  }, [term]);

  // One item per word of an ayah, with each book's meaning of it.
  const groups = useMemo(() => {
    if (!rows.value) return [];
    const out: GharibRow[][] = [];
    for (const r of searchGharib(rows.value, term)) {
      const last = out[out.length - 1]?.[0];
      if (last && last[0] === r[0] && last[1] === r[1] && last[2] === r[2]) out[out.length - 1].push(r);
      else out.push([r]);
    }
    return out;
  }, [rows.value, term]);

  if (!groups.length) return null;
  const shown = all.value ? groups : groups.slice(0, FIRST);
  return (
    <section class="gh-results" aria-label="معاني الكلمات">
      <div class="sr-head">
        <h2 class="section-title sr-title">معاني الكلمات</h2>
        <span class="sr-count">{plural(groups.length, 'كلمة واحدة', 'كلمتان', 'كلمات', 'كلمة')}</span>
      </div>
      <ul class="gh-res-list">
        {shown.map((g) => {
          const [s, a, words] = g[0];
          const name = chapter(s).ar;
          return (
            <li key={`${s}:${a}:${words}`} class="gh-res">
              <div class="gh-res-head">
                <span class="gh-word quran-text">{withoutPauses(words)}</span>
                <a class="sr-act" href={`/tafsir/${s}?a=${a}`} aria-label={`معنى «${withoutPauses(words)}» في تفسير سورة ${name} الآية ${arNum(a)}`}>
                  <Icon name="scroll" size={18} />
                  <span>
                    {name} · {arNum(a)}
                  </span>
                </a>
              </div>
              {g.map((r) => (
                <p key={r[3]} class="gh-meaning gh-res-meaning">
                  <span class="gh-book">{BOOK_SHORT[r[3]]}</span> <Meaning text={r[4]} />
                </p>
              ))}
            </li>
          );
        })}
      </ul>
      {groups.length > FIRST && !all.value && (
        <button class="btn btn-ghost btn-block sr-more" onClick={() => (all.value = true)}>
          عرض كل الكلمات ({arNum(groups.length)})
        </button>
      )}
      <GharibCredit />
    </section>
  );
}
