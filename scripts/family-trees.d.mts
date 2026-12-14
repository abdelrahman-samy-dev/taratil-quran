// Types for family-trees.mjs, the hand-written spec of the two trees (see that file).

import type { AppBook, Person } from '../src/features/seerah/tree/data';

/** A source; `app`: the app's own copy of it, if any (its pinned address is build-seerah.mjs's). */
export declare const SOURCES: Record<string, { title: string; author: string; edition: string; url?: string; app?: AppBook }>;
export declare const CITES: Record<string, { s: string; q: string; loc?: string }>;
export declare const PROPHETS: Person[];
export declare const UNPLACED: Person[];
export declare const NASAB: Person[];
