/**
 * QCF v2 (King Fahd Complex, Madinah 1421 print) ships one font per page; each
 * word of the page is a single glyph in that font. Fonts are cached by the SW.
 * QCF v1 is the same for the Complex's 1405 print (its own pages: src/quran/layout.ts).
 *
 * The tajweed mushaf (QCF v4) uses the same glyph codes with colour fonts: COLRv1
 * with three built-in palettes (0 light, 1 dark, 2 sepia) chosen by CSS
 * `font-palette`. Firefox draws the palettes wrongly, so it gets the OT-SVG files
 * that have one theme baked in each.
 */

/** 'v2' = plain mushaf (1421 print), 'v1' = the 1405 print, 'tajweed' = the 1421 print in colour. */
export type FontKind = 'v1' | 'v2' | 'tajweed';
export type TajweedLook = 'light' | 'dark' | 'sepia';

const V2_SOURCES = [
  (p: number) => `https://static.qurancdn.com/fonts/quran/hafs/v2/woff2/p${p}.woff2`,
  (p: number) => `https://verses.quran.foundation/fonts/quran/hafs/v2/woff2/p${p}.woff2`,
];

const V1_SOURCES = [
  (p: number) => `https://static.qurancdn.com/fonts/quran/hafs/v1/woff2/p${p}.woff2`,
  (p: number) => `https://verses.quran.foundation/fonts/quran/hafs/v1/woff2/p${p}.woff2`,
];

const V4 = 'https://verses.quran.foundation/fonts/quran/hafs/v4';

const isFirefox = typeof navigator !== 'undefined' && /firefox/i.test(navigator.userAgent);

/** Firefox needs one font file per look; everywhere else one COLRv1 file serves all looks. */
function variant(kind: FontKind, look: TajweedLook): string {
  if (kind !== 'tajweed') return kind;
  return isFirefox ? `svg-${look}` : 'colr';
}

function sources(v: string, p: number): string[] {
  if (v === 'v2') return V2_SOURCES.map((s) => s(p));
  if (v === 'v1') return V1_SOURCES.map((s) => s(p));
  if (v === 'colr') return [`${V4}/colrv1/woff2/p${p}.woff2`, `${V4}/colrv1/woff/p${p}.woff`];
  return [`${V4}/ot-svg/${v.slice(4)}/woff2/p${p}.woff2`];
}

const familyOf = (v: string, p: number) =>
  v === 'v2' ? `qcf-p${p}` : v === 'v1' ? `qcf1-p${p}` : v === 'colr' ? `qcf4-p${p}` : `qcf4${v.slice(4)}-p${p}`;

const loading = new Map<string, Promise<string>>();
const ready = new Set<string>();

export const fontFamily = (p: number, kind: FontKind = 'v2', look: TajweedLook = 'light') => familyOf(variant(kind, look), p);

export const isFontReady = (p: number, kind: FontKind = 'v2', look: TajweedLook = 'light') => ready.has(fontFamily(p, kind, look));

/** The palette to set with `font-palette` (only the COLRv1 files have palettes). */
export function tajweedPalette(kind: FontKind, look: TajweedLook): string | undefined {
  return variant(kind, look) === 'colr' ? `--tj-${look}` : undefined;
}

// One @font-palette-values rule per look, listing every COLRv1 family loaded so far.
const colrFamilies: string[] = [];

function updatePalettes(family: string): void {
  colrFamilies.push(family);
  let el = document.getElementById('tj-palettes');
  if (!el) {
    el = document.createElement('style');
    el.id = 'tj-palettes';
    document.head.appendChild(el);
  }
  const list = colrFamilies.map((f) => `'${f}'`).join(', ');
  el.textContent = (['light', 'dark', 'sepia'] as const)
    .map((look, i) => `@font-palette-values --tj-${look} { font-family: ${list}; base-palette: ${i}; }`)
    .join('\n');
}

/** The Complex's Unicode font for the Warsh or Qalun text, shipped with the app. */
export const riwayaFontFamily = (r: string) => `kfgqpc-${r}`;

export const isRiwayaFontReady = (r: string) => ready.has(riwayaFontFamily(r));

export function loadRiwayaFont(r: string): Promise<string> {
  const family = riwayaFontFamily(r);
  const existing = loading.get(family);
  if (existing) return existing;
  const face = new FontFace(family, `url(/fonts/riwayat/${r}.ttf)`, { display: 'block' });
  const run = face.load().then(() => {
    document.fonts.add(face);
    ready.add(family);
    return family;
  });
  loading.set(family, run);
  run.catch(() => loading.delete(family));
  return run;
}

export function loadPageFont(p: number, kind: FontKind = 'v2', look: TajweedLook = 'light'): Promise<string> {
  const v = variant(kind, look);
  const family = familyOf(v, p);
  const existing = loading.get(family);
  if (existing) return existing;
  const run = (async () => {
    let lastErr: unknown;
    for (const src of sources(v, p)) {
      try {
        const face = new FontFace(family, `url(${src})`, { display: 'block' });
        await face.load();
        document.fonts.add(face);
        ready.add(family);
        if (v === 'colr') updatePalettes(family);
        return family;
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr;
  })();
  loading.set(family, run);
  run.catch(() => loading.delete(family));
  return run;
}
