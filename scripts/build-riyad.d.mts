// Types for the parts of build-riyad.mjs the unit tests use.
import type { RiyadData } from '../src/features/hadith/riyad';

export interface Correction {
  bab: number;
  raw: string;
  n: number;
}

export interface TextFix {
  at: string;
  from: string;
  to: string;
  p: number;
  why: string;
}

export declare const SOURCE_URL: string;
export declare const SOURCE: RiyadData['source'];
export declare const CORRECTIONS: Correction[];
export declare function parseHeader(h: string): { n: number; raw: string; inBab: boolean } | null;
export declare function parseRiyad(src: string, corrections?: Correction[]): { notes: string[]; kutub: RiyadData['kutub'] };
export declare function applyFixes(kutub: RiyadData['kutub'], fixes: Pick<TextFix, 'at' | 'from' | 'to'>[]): RiyadData['kutub'];
