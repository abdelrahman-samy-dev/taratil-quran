/**
 * Painted reciter portraits shipped with the app. Each one was painted from a
 * reference photo: most references are freely licensed on Wikimedia Commons;
 * the few marked «مرجع للرسم فقط» are published photos used only as a drawing
 * reference and are not shipped. The credits list is shown in Settings →
 * «مصادر الصور».
 */

export interface PhotoCredit {
  /** mp3quran reciter id. */
  id: number;
  /** The reciter's name as stations and lists write it (matched loosely). */
  name: string;
  author: string;
  license: string;
  source: string;
}

export const RECITER_PHOTOS: PhotoCredit[] = [
  { id: 1, name: 'إبراهيم الأخضر', author: 'TVQuran', license: 'مرجع للرسم فقط', source: 'https://www.tvquran.com/ar/scholar/7/profile/%D8%A5%D8%A8%D8%B1%D8%A7%D9%87%D9%8A%D9%85-%D8%A7%D9%84%D8%A3%D8%AE%D8%B6%D8%B1' },
  { id: 5, name: 'أحمد بن علي العجمي', author: 'أحمد زين', license: 'CC BY-SA 3.0', source: 'https://commons.wikimedia.org/wiki/File:Ahmad_bin_Ali_Al-Ajmi.png' },
  { id: 9, name: 'أحمد نعينع', author: 'NeinaaQari', license: 'CC BY-SA 4.0', source: 'https://commons.wikimedia.org/wiki/File:DrAhmedNeinaa.jpg' },
  { id: 10, name: 'أكرم العلاقمي', author: 'TVQuran', license: 'مرجع للرسم فقط', source: 'https://www.tvquran.com/ar/scholar/199/profile/%D8%A3%D9%83%D8%B1%D9%85-%D8%A7%D9%84%D8%B9%D9%84%D8%A7%D9%82%D9%85%D9%8A' },
  { id: 11, name: 'الحسيني العزازي', author: 'TVQuran', license: 'مرجع للرسم فقط', source: 'https://www.tvquran.com/ar/scholar/231/profile/%D8%A7%D9%84%D8%AD%D8%B3%D9%8A%D9%86%D9%8A-%D8%A7%D9%84%D8%B9%D8%B2%D8%A7%D8%B2%D9%8A' },
  { id: 12, name: 'إدريس أبكر', author: 'Quran Central', license: 'مرجع للرسم فقط', source: 'https://castbox.fm/channel/207131' },
  { id: 30, name: 'سعد الغامدي', author: 'الشيخ هيثم الدخين', license: 'CC BY-SA 4.0', source: 'https://commons.wikimedia.org/wiki/File:Saad_al_Ghamdi.jpg' },
  { id: 31, name: 'سعود الشريم', author: 'Sobi2203', license: 'CC BY-SA 4.0', source: 'https://commons.wikimedia.org/wiki/File:Saud_Shuraim_doing_the_Khutbah.png' },
  { id: 51, name: 'عبد الباسط عبد الصمد', author: '', license: 'Public domain', source: 'https://commons.wikimedia.org/wiki/File:Abdul_Basit_Abd_us-Samad_in_South_Africa_in_1966_(3)_(cropped).jpg' },
  { id: 54, name: 'عبد الرحمن السديس', author: 'Prime Minister’s Office', license: 'GODL-India', source: 'https://commons.wikimedia.org/wiki/File:Abdul-Rahman_Al-Sudais_(Cropped,_2011).jpg' },
  { id: 74, name: 'علي الحذيفي', author: 'سعوديبيديا', license: 'مرجع للرسم فقط', source: 'https://saudipedia.com/%D8%B9%D9%84%D9%8A-%D8%A7%D9%84%D8%AD%D8%B0%D9%8A%D9%81%D9%8A' },
  { id: 86, name: 'ناصر القطامي', author: 'Ayman dhū alghiná', license: 'CC BY-SA 4.0', source: 'https://commons.wikimedia.org/wiki/File:%D8%B5%D9%88%D8%B1%D8%A9_%D8%B4%D8%AE%D8%B5%D9%8A%D8%A9_%D8%A7%D9%84%D8%B4%D9%8A%D8%AE_%D9%86%D8%A7%D8%B5%D8%B1_%D8%A7%D9%84%D9%82%D8%B7%D8%A7%D9%85%D9%8A.jpg' },
  { id: 92, name: 'ياسر الدوسري', author: 'MAL MALDIVE', license: 'CC BY-SA 4.0', source: 'https://commons.wikimedia.org/wiki/File:Yasser_Al-Dosari_(cropped).jpg' },
  { id: 102, name: 'ماهر المعيقلي', author: 'وليد أيوب', license: 'CC BY-SA 3.0', source: 'https://commons.wikimedia.org/wiki/File:Maher_Al_Mueaqly.png' },
  { id: 104, name: 'محمد الأيراوي', author: 'TVQuran', license: 'مرجع للرسم فقط', source: 'https://www.tvquran.com/ar/scholar/288/profile/%D9%85%D8%AD%D9%85%D8%AF-%D8%A7%D9%84%D8%A7%D9%8A%D8%B1%D8%A7%D9%88%D9%8A' },
  { id: 105, name: 'محمد البراك', author: 'TVQuran', license: 'مرجع للرسم فقط', source: 'https://www.tvquran.com/ar/scholar/71/profile/%D9%85%D8%AD%D9%85%D8%AF-%D8%A7%D9%84%D8%A8%D8%B1%D8%A7%D9%83' },
  { id: 106, name: 'محمد محمود الطبلاوي', author: 'العين الإخبارية', license: 'مرجع للرسم فقط', source: 'https://al-ain.com/article/quran-egypt-voice' },
  { id: 107, name: 'محمد اللحيدان', author: 'TVQuran', license: 'مرجع للرسم فقط', source: 'https://www.tvquran.com/ar/scholar/74/profile/%D9%85%D8%AD%D9%85%D8%AF-%D8%A7%D9%84%D9%84%D8%AD%D9%8A%D8%AF%D8%A7%D9%86' },
  { id: 108, name: 'محمد المحيسني', author: 'TVQuran', license: 'مرجع للرسم فقط', source: 'https://www.tvquran.com/ar/scholar/75/profile/%D9%85%D8%AD%D9%85%D8%AF-%D8%A7%D9%84%D9%85%D8%AD%D9%8A%D8%B3%D9%86%D9%8A' },
  { id: 109, name: 'محمد أيوب', author: 'حساب الشيخ على تويتر', license: 'مرجع للرسم فقط', source: 'https://en.wikipedia.org/wiki/File:Muhammad_Ayyub.jpeg' },
  { id: 111, name: 'محمد جبريل', author: 'Alhidaya Croydon', license: 'CC BY 3.0', source: 'https://commons.wikimedia.org/wiki/File:Qari_Muhammad_Jebril,_Ramadan_2019.png' },
  { id: 112, name: 'محمد صديق المنشاوي', author: '', license: 'Public domain', source: 'https://commons.wikimedia.org/wiki/File:Elminshwey.jpg' },
  { id: 115, name: 'محمد عبدالكريم', author: 'TVQuran', license: 'مرجع للرسم فقط', source: 'https://www.tvquran.com/ar/scholar/80/profile/%D9%85%D8%AD%D9%85%D8%AF-%D8%B9%D8%A8%D8%AF-%D8%A7%D9%84%D9%83%D8%B1%D9%8A%D9%85' },
  { id: 116, name: 'محمد عبدالحكيم سعيد العبدالله', author: 'Assabile', license: 'مرجع للرسم فقط', source: 'https://ar.assabile.com/mohamed-abdel-hakim-saad-al-abdullah' },
  { id: 118, name: 'محمود خليل الحصري', author: 'Zubairkhan1', license: 'Public domain', source: 'https://commons.wikimedia.org/wiki/File:Hussary.jpg' },
  { id: 121, name: 'محمود علي البنا', author: '', license: 'Public domain', source: 'https://commons.wikimedia.org/wiki/File:President_Sadat_welcomes_Sheikh_Mahmoud_Ali_al-Banna_at_a_religious_celebration_(cropped).jpg' },
  { id: 123, name: 'مشاري العفاسي', author: 'http://quranic.ru/', license: 'Copyrighted free use', source: 'https://commons.wikimedia.org/wiki/File:%D0%9C%D0%B8%D1%88%D0%B0%D1%80%D0%B8_%D0%A0%D0%B0%D1%88%D0%B8%D0%B4.jpg' },
  { id: 125, name: 'مصطفى إسماعيل', author: 'Riad Shehata', license: 'Public domain', source: 'https://commons.wikimedia.org/wiki/File:Mostafa_Ismaeel.jpg' },
  { id: 126, name: 'مصطفى اللاهوني', author: 'TVQuran', license: 'مرجع للرسم فقط', source: 'https://www.tvquran.com/ar/scholar/87/profile/%D9%85%D8%B5%D8%B7%D9%81%D9%89-%D8%A7%D9%84%D9%84%D8%A7%D9%87%D9%88%D9%86%D9%8A' },
  { id: 241, name: 'محمد رفعت', author: '', license: 'CC BY-SA 3.0', source: 'https://commons.wikimedia.org/wiki/File:Great_Rifat.jpg' },
];

const BASE = import.meta.env.BASE_URL;
const HAS = new Set(RECITER_PHOTOS.map((p) => p.id));

/** A painted portrait (4:5, 480×600 WebP) for the reciter, when we have one. */
export function photoFor(reciterId: number): string | undefined {
  return HAS.has(reciterId) ? `${BASE}img/reciters/${reciterId}.webp` : undefined;
}

/** Loose Arabic form for matching names: no harakat or spaces, one alef/ya/ha. */
const loose = (s: string) =>
  s
    .replace(/[ً-ٰٟـ]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, '');

const BY_NAME = RECITER_PHOTOS.map((p) => [loose(p.name), p.id] as const);

/** The portrait for a station or list item that names one of our reciters. */
export function photoForName(name: string): string | undefined {
  const n = loose(name);
  const hit = BY_NAME.find(([k]) => n.includes(k));
  return hit ? photoFor(hit[1]) : undefined;
}
