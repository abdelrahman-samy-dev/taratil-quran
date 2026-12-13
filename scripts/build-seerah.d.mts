// Types for the parts of build-seerah.mjs the unit tests use.

/** A run of mushaf words (index range in the word list), or what the author put between two runs. */
export type Run = { i: number; j: number } | { sep: string };

export declare function skeleton(word: string): string;
export declare const skeletonOf: (text: string) => string;
export declare function locate(quote: string, hint: [number, number] | null): Run[] | null;
