// Types for the parts of build-riyad.mjs the unit tests use.
import type { RiyadData } from '../src/features/hadith/riyad';

export interface Correction {
  bab: number;
  raw: string;
  n: number;
}

export declare const SOURCE_URL: string;
export declare const SOURCE: RiyadData['source'];
export declare const CORRECTIONS: Correction[];
export declare function parseHeader(h: string): { n: number; raw: string; inBab: boolean } | null;
export declare function parseRiyad(src: string, corrections?: Correction[]): { notes: string[]; kutub: RiyadData['kutub'] };
