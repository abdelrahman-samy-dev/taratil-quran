// Types for the parts of build-family-trees.mjs the unit tests use.

/** The words of a text without diacritics, punctuation or footnote numbers, one space apart. */
export declare const bare: (s: string) => string;
/** Where the pieces of a quotation («…» between them) are in `text`: [start, end] or null. */
export declare function findQuote(text: string, quote: string, from?: number): [number, number] | null;
