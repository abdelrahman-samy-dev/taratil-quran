// Types for the parts of build-sahaba.mjs the unit tests use.

/** Short names for lists, by the entry's number in the book. */
export declare const NAMES: Record<number, string>;
/** Entries the book does not name. */
export declare const UNNAMED: number[];
/** Words typed together in the source, and how they are written apart. */
export declare const GLUED: Record<string, string>;
/** A hamza written on a wasl alif, and the word without it. */
export declare const WASL: Record<string, string>;
/** Slips of the digitisation: [wrong, right, how many times, why]. */
export declare const FIXES: [string, string, number, string][];
/** The author's word is the mushaf's, letter for letter (the dagger alif read either way). */
export declare function sameWord(author: string, mushaf: string): boolean;
