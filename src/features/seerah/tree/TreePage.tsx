import { useSignal, type Signal } from '@preact/signals';
import { createContext, type JSX } from 'preact';
import { useContext, useMemo } from 'preact/hooks';
import { useLocation, useRoute } from 'preact-iso';
import { NotFound } from '../../../layout/NotFound';
import { arNum, plural } from '../../../lib/arabic';
import { usePageTitle } from '../../../lib/title';
import { Icon } from '../../../ui/Icon';
import { Segmented } from '../../../ui/kit';
import {
  TREES,
  buildTree,
  citeHref,
  descendants,
  storyHref,
  walk,
  type Cite,
  type Person,
  type SourceId,
  type TreeNode,
} from './data';
import { TREE_TABS, type TreeId } from './tabs';
import '../seerah.css';
import './tree.css';

interface TreeState {
  /** Nodes whose children are folded away. */
  folded: Signal<Set<string>>;
  /** Open panels: `src:<id>` (the sources) and `via:<id>` (the fathers between). */
  open: Signal<Set<string>>;
  prefix: string;
}

const Ctx = createContext<TreeState | null>(null);
const useTree = () => useContext(Ctx)!;

function flip(s: Signal<Set<string>>, key: string) {
  const next = new Set(s.value);
  if (next.has(key)) next.delete(key);
  else next.add(key);
  s.value = next;
}

const fathers = (n: number) => plural(n, 'أب واحد', 'أبوان', 'آباء', 'أبًا');

/** «ج١ ص٢٣٧–٢٣٨ («نوح عليه السلام»)» or the place given by hand (a hadith book). */
function where(c: Cite): string {
  if (c.loc) return c.loc;
  const pages = c.pg ? `ص${c.pg.map((p) => arNum(p)).join('–')}` : '';
  return [c.v ? `ج${arNum(c.v)} ${pages}` : pages, c.bab && `«${c.bab}»`].filter(Boolean).join('، ');
}

function CiteList({ keys }: { keys: string[] }) {
  return (
    <ol class="tr-cites">
      {keys.map((k) => {
        const c = TREES.cites[k];
        return (
          <li key={k}>
            <blockquote class="tr-quote">«{c.q}»</blockquote>
            <p class="tr-where">
              <cite>{TREES.sources[c.s].title}</cite>، {where(c)}
              {c.at && (
                <>
                  {' '}
                  <a href={citeHref(c.at)}>اقرأ الموضع</a>
                </>
              )}
            </p>
          </li>
        );
      })}
    </ol>
  );
}

/** What the sources say of a person's link to the parent, and of the person. */
function Sources({ node }: { node: Person }) {
  const { link, note } = node;
  const noteCites = note ? note.cites.filter((k) => !link?.cites.includes(k)) : [];
  return (
    <div class="tr-src-body">
      {link && (
        <section>
          <h4 class="tr-src-h">صلة النسب</h4>
          {link.disputed && (
            <p class="tr-dispute">
              <span class="tag tag-accent">مختلف فيه</span> {link.disputed}
            </p>
          )}
          {link.text && <p>{link.text}</p>}
          {link.via && (
            <p>
              بينهما {fathers(link.via.length)}: {link.via.join('، ')}.
            </p>
          )}
          <CiteList keys={link.cites} />
        </section>
      )}
      {note && (
        <section>
          <h4 class="tr-src-h">{node.kind === 'group' ? 'عددهم' : 'ملاحظة'}</h4>
          <p class={note.disputed ? 'tr-dispute' : undefined}>
            {note.disputed && <span class="tag tag-accent">مختلف فيه</span>} {note.text}
          </p>
          {noteCites.length > 0 && <CiteList keys={noteCites} />}
          {!noteCites.length && <p class="tr-same">المصدر أعلاه.</p>}
        </section>
      )}
    </div>
  );
}

function Card({ node, kidsId }: { node: TreeNode; kidsId: string }) {
  const st = useTree();
  const folded = st.folded.value.has(node.id);
  const srcOpen = st.open.value.has(`src:${node.id}`);
  const viaOpen = st.open.value.has(`via:${node.id}`);
  const srcId = `${st.prefix}-src-${node.id}`;
  const viaId = `${st.prefix}-via-${node.id}`;
  const { link } = node;
  const disputed = Boolean(link?.disputed || node.note?.disputed);
  const hasKids = node.kids.length > 0;
  const label = `${node.name}${node.aka ? ` (${node.aka})` : ''}`;
  const cls = [
    'tr-card',
    node.prophet && 'is-prophet',
    node.hon === 'ﷺ' && 'is-seal',
    node.kind && `is-${node.kind}`,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div class={cls}>
      <div class="tr-row">
        {hasKids ? (
          <button
            type="button"
            class="tr-fold"
            aria-expanded={!folded}
            aria-controls={kidsId}
            aria-label={`ما تحت ${label}`}
            onClick={() => flip(st.folded, node.id)}
          >
            <Icon name="chevronDown" size={18} />
          </button>
        ) : (
          <span class="tr-fold is-leaf" aria-hidden="true" />
        )}
        <div class="tr-main">
          {node.role && <span class="tr-role">{node.role}</span>}
          <span class="tr-name">
            {node.story ? (
              <a href={storyHref(node.story)} aria-label={`قصة ${node.name}${node.hon ? ` ${node.hon}` : ''}`}>
                {node.name}
              </a>
            ) : (
              node.name
            )}
            {node.hon && <span class="tr-hon"> {node.hon}</span>}
            {node.aka && <span class="tr-aka"> ({node.aka})</span>}
          </span>
        </div>
        {hasKids && folded && (
          <span class="tr-count" title="من تحته">
            +{arNum(descendants(node))}
          </span>
        )}
        {(link || node.note) && (
          <button
            type="button"
            class={`tr-src-btn${srcOpen ? ' on' : ''}`}
            aria-expanded={srcOpen}
            aria-controls={srcId}
            aria-label={`مصادر ${label}`}
            onClick={() => flip(st.open, `src:${node.id}`)}
          >
            <Icon name="scroll" size={18} />
          </button>
        )}
      </div>
      {(link?.via || link?.gap || disputed || node.nasab) && (
        <div class="tr-sub">
          {disputed && <span class="tag tag-accent">مختلف فيه</span>}
          {link?.via && (
            <button
              type="button"
              class="tr-via-btn"
              aria-expanded={viaOpen}
              aria-controls={viaId}
              onClick={() => flip(st.open, `via:${node.id}`)}
            >
              … بينهما {fathers(link.via.length)}
              <Icon name="chevronDown" size={14} />
            </button>
          )}
          {link?.gap && <span class="tr-gap">… {link.disputed ? 'بينهما أجيال' : 'بينهما أجيال لم تُذكر'}</span>}
          {node.nasab && (
            <a class="tr-nasab" href="/seerah/tree/nasab">
              نسبه كاملًا
            </a>
          )}
        </div>
      )}
      {link?.via && (
        <ol class="tr-via" id={viaId} hidden={!viaOpen} aria-label={`الآباء بين ${node.name} ومن فوقه`}>
          {link.via.map((v, i) => (
            <li key={i}>{v}</li>
          ))}
        </ol>
      )}
      {(link || node.note) && (
        <div class="tr-src" id={srcId} hidden={!srcOpen}>
          {srcOpen && <Sources node={node} />}
        </div>
      )}
    </div>
  );
}

/**
 * One person and the people under them. An only child continues straight down without a
 * new indent, unless a younger sibling's rail runs past: then it is indented like any
 * branch, so it never sits level with its father's brothers.
 */
function Branch({ node, last = true }: { node: TreeNode; last?: boolean }) {
  const st = useTree();
  const kidsId = `${st.prefix}-kids-${node.id}`;
  const { link } = node;
  const cls = ['tr-item', link?.disputed ? 'is-disputed' : link?.via || link?.gap ? 'is-gap' : ''].filter(Boolean).join(' ');
  return (
    <li class={cls}>
      <Card node={node} kidsId={kidsId} />
      {node.kids.length > 0 && (
        <ul class={`tr-kids${node.kids.length === 1 && last ? ' is-line' : ''}`} id={kidsId} hidden={st.folded.value.has(node.id)}>
          {node.kids.map((k, i) => (
            <Branch key={k.id} node={k} last={i === node.kids.length - 1} />
          ))}
        </ul>
      )}
    </li>
  );
}

function Tree({ id, root, label }: { id: TreeId; root: TreeNode; label: string }) {
  const all = useMemo(() => walk(root), [root]);
  const st: TreeState = {
    folded: useSignal(new Set(all.filter((n) => n.collapsed).map((n) => n.id))),
    open: useSignal(new Set<string>()),
    prefix: `tr-${id}`,
  };
  const parents = all.filter((n) => n.kids.length > 0).map((n) => n.id);
  return (
    <Ctx.Provider value={st}>
      <div class="tr-tools" role="group" aria-label="عرض الشجرة">
        <button type="button" class="btn btn-ghost btn-sm" onClick={() => (st.folded.value = new Set())}>
          إظهار الكل
        </button>
        <button type="button" class="btn btn-ghost btn-sm" onClick={() => (st.folded.value = new Set(parents))}>
          طيّ الكل
        </button>
      </div>
      <ul class="tr-tree" aria-label={label}>
        <Branch node={root} />
      </ul>
    </Ctx.Provider>
  );
}

/** People the sources do not place in the tree, as cards with their sources. */
function Unplaced({ people }: { people: Person[] }) {
  const st: TreeState = { folded: useSignal(new Set()), open: useSignal(new Set()), prefix: 'tr-unplaced' };
  return (
    <Ctx.Provider value={st}>
      <section class="tr-unplaced" aria-labelledby="tr-unplaced-h">
        <h2 id="tr-unplaced-h" class="sr-part-title">
          لم تذكر المصادر نسبه
        </h2>
        <ul class="tr-unplaced-list">
          {people.map((p) => (
            <li key={p.id}>
              <Card node={{ ...p, kids: [] }} kidsId="" />
            </li>
          ))}
        </ul>
      </section>
    </Ctx.Provider>
  );
}

function Legend() {
  return (
    <ul class="tr-legend" aria-label="مفتاح الخطوط">
      <li>
        <span class="tr-key" aria-hidden="true" /> ابن أو بنت
      </li>
      <li>
        <span class="tr-key is-gap" aria-hidden="true" /> بينهما أجيال
      </li>
      <li>
        <span class="tr-key is-disputed" aria-hidden="true" /> مختلف فيه
      </li>
    </ul>
  );
}

/** The sources a tree quotes, with their editions and licence. */
function Credits({ people }: { people: Person[] }) {
  const used = new Set<SourceId>(
    people.flatMap((p) => [...(p.link?.cites ?? []), ...(p.note?.cites ?? [])]).map((k) => TREES.cites[k].s),
  );
  const list = (Object.keys(TREES.sources) as SourceId[]).filter((s) => used.has(s));
  const first = TREES.sources[list[0]];
  return (
    <section class="tr-credits" aria-labelledby="tr-credits-h">
      <h2 id="tr-credits-h" class="tr-credits-h">
        المصادر
      </h2>
      <ul>
        {list.map((s) => {
          const src = TREES.sources[s];
          return (
            <li key={s}>
              «{src.title}»، {src.author}. {src.edition}.{' '}
              <a href={src.url} target="_blank" rel="noopener noreferrer">
                النص
              </a>
            </li>
          );
        })}
      </ul>
      <p>
        النصوص من مدوّنة OpenITI برخصة{' '}
        <a href={first.licenseUrl} target="_blank" rel="noopener noreferrer">
          <bdi>{first.license}</bdi>
        </a>
        . الصفحات صفحات الطبعات المذكورة.
      </p>
    </section>
  );
}

const INTRO: Record<TreeId, string> = {
  prophets:
    'الأنبياء المذكورون في القرآن في مواضعهم من النسب، من آدم عليه السلام، كما ذكرتها كتب السيرة والتاريخ. الأسماء كما كتبتها المصادر، ولكل صلة مصدرها وموضعها. وما طال من الأجيال بين الأب وابنه طُوي في سطر واحد يُفتح بلمسة.',
  nasab:
    'نسب النبي ﷺ من عدنان إليه ثابت متفق عليه، وأما ما بين عدنان وإسماعيل عليه السلام فمختلف فيه، فلم تُسرد أسماؤه. ومعه أمه وأعمامه وعماته وأزواجه وأولاده.',
};

export default function TreePage(): JSX.Element {
  const { params } = useRoute();
  const { route } = useLocation();
  const which: TreeId | null = params.which === undefined ? 'prophets' : params.which === 'nasab' ? 'nasab' : null;
  const tab = TREE_TABS.find((t) => t.id === which);
  usePageTitle(tab?.label ?? null);
  const root = useMemo(() => (which ? buildTree(TREES[which]) : null), [which]);
  if (!which || !tab || !root) return <NotFound />;
  const people = which === 'prophets' ? [...TREES.prophets, ...TREES.unplaced] : TREES.nasab;

  return (
    <div class="seerah tr-page">
      <nav class="sr-crumbs" aria-label="مسار الصفحة">
        <a href="/seerah">
          <Icon name="list" size={16} /> السيرة وقصص الأنبياء
        </a>
      </nav>
      <header class="sr-head">
        <p class="page-kicker">شجرات النسب</p>
        <h1 class="page-title">{tab.label}</h1>
      </header>
      <Segmented
        label="الشجرة"
        value={which}
        options={TREE_TABS.map((t) => ({ value: t.id, label: t.label }))}
        onChange={(v) => route(TREE_TABS.find((t) => t.id === v)!.path)}
      />
      <div class="tr-intro card">
        <p>{INTRO[which]}</p>
        <Legend />
      </div>
      <Tree key={which} id={which} root={root} label={tab.label} />
      {which === 'prophets' && <Unplaced people={TREES.unplaced} />}
      <Credits people={people} />
    </div>
  );
}
