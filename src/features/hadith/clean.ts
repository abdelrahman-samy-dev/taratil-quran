/**
 * Display clean-up of the source text: drop the invisible direction marks it sprinkles
 * around quotes, turn its <br> into a line break and drop any other tag, and drop the
 * footnote marks «(1)» whose notes it leaves out (الأحاديث القدسية، الموطأ).
 */
export function cleanText(text: string): string {
  return text
    .replace(/[‎‏]/g, '')
    .replace(/[^\S\n]*<br\s*\/?>[^\S\n]*/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/[^\S\n]*\(\d+\)/g, '')
    .replace(/[^\S\n]{2,}/g, ' ')
    .trim();
}
