/**
 * «شجرة الأنبياء» and «نسب النبي ﷺ»: the people, the links between them and the words of
 * the sources for each link. trees.json is built by scripts/build-family-trees.mjs from
 * scripts/family-trees.mjs, which checks every quotation against its source file.
 */
import raw from './trees.json';

export type SourceId = 'bidaya' | 'fusul' | 'hisham' | 'bukhari' | 'tabari';
export type AppBook = 'qisas' | 'fusul';

export interface Source {
  title: string;
  author: string;
  edition: string;
  url: string;
  license: string;
  licenseUrl: string;
}

export interface Cite {
  s: SourceId;
  /** The source's words; «…» leaves out words of the same passage. */
  q: string;
  /** Volume and page(s) of the printed edition. */
  v?: number;
  pg?: number[];
  /** The chapter or heading the passage is under. */
  bab?: string;
  /** The place, where the edition's pages are not usable (a hadith book: its book, chapter and number). */
  loc?: string;
  /** The paragraph in the app's own copy of the book. */
  at?: { b: AppBook; n: number; p: number };
}

export interface Link {
  cites: string[];
  /** The fathers between, from the parent down, as the sources list them alike. */
  via?: string[];
  /** Generations between that the sources do not list, or list differently. */
  gap?: boolean;
  /** The sources disagree: the views, in a sentence. */
  disputed?: string;
  text?: string;
}

export interface Note {
  text: string;
  cites: string[];
  disputed?: boolean;
}

export interface Person {
  id: string;
  name: string;
  aka?: string;
  hon?: string;
  /** A prophet named in the Quran. */
  prophet?: boolean;
  /** group: a label over a set of people («أعمامه»); spouse: a wife (or the mother of a child). */
  kind?: 'group' | 'spouse';
  role?: string;
  parent?: string;
  link?: Link;
  note?: Note;
  story?: { b: AppBook; n?: number };
  /** Folded when the page opens. */
  collapsed?: boolean;
  /** Has the full lineage in «نسب النبي ﷺ». */
  nasab?: boolean;
}

export interface Trees {
  sources: Record<SourceId, Source>;
  cites: Record<string, Cite>;
  prophets: Person[];
  unplaced: Person[];
  nasab: Person[];
}

export const TREES = raw as unknown as Trees;

export interface TreeNode extends Person {
  kids: TreeNode[];
}

/** The people as a tree, children in the order they are listed. Throws on a missing parent or a second root. */
export function buildTree(people: Person[]): TreeNode {
  const nodes = new Map<string, TreeNode>(people.map((p) => [p.id, { ...p, kids: [] }]));
  let root: TreeNode | undefined;
  for (const p of people) {
    const node = nodes.get(p.id)!;
    if (!p.parent) {
      if (root) throw new Error(`two roots: ${root.id}, ${p.id}`);
      root = node;
      continue;
    }
    const parent = nodes.get(p.parent);
    if (!parent) throw new Error(`${p.id}: no parent ${p.parent}`);
    parent.kids.push(node);
  }
  if (!root) throw new Error('no root');
  return root;
}

/** Everyone below a node. */
export const descendants = (n: TreeNode): number => n.kids.reduce((sum, k) => sum + 1 + descendants(k), 0);

/** Every node of a tree, depth first. */
export const walk = (n: TreeNode): TreeNode[] => [n, ...n.kids.flatMap(walk)];

/** The app's address of a person's story. */
export function storyHref(story: NonNullable<Person['story']>): string {
  if (story.n === undefined) return story.b === 'qisas' ? '/seerah' : `/seerah/${story.b}`;
  return `/seerah/${story.b}/${story.n}`;
}

/** The app's address of a quoted passage. */
export const citeHref = (at: NonNullable<Cite['at']>) => `/seerah/${at.b}/${at.n}?p=${at.p}`;
