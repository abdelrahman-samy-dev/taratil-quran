/**
 * «حديث اليوم»: one complete hadith per calendar day, alternating between
 * An-Nawawi's forty and the forty Qudsi hadith. Deterministic for a given
 * local date, so every screen and every device shows the same one.
 * Import-safe for the Home screen: nothing runs until the function is called.
 */
import { fetchJSON } from '../../lib/net';
import { editionUrl, type RawEdition } from './api';
import { cleanText } from './clean';
import { pickDaily } from './pick';

export { dayNumber, pickDaily } from './pick';

export interface DailyHadith {
  text: string;
  number: number;
  bookName: string;
  /** Book slug, e.g. 'nawawi'. */
  book: string;
  /** Link to the hadith inside its book. */
  href: string;
}

export async function hadithOfTheDay(date: Date = new Date()): Promise<DailyHadith> {
  const pick = pickDaily(date);
  const data = await fetchJSON<RawEdition>(editionUrl(pick.book));
  const h = data.hadiths.find((x) => x.hadithnumber === pick.number && x.text?.trim()) ?? data.hadiths[0];
  return {
    text: cleanText(h.text),
    number: h.hadithnumber,
    bookName: pick.bookName,
    book: pick.book,
    href: `/hadith/${pick.book}?n=${h.hadithnumber}`,
  };
}
