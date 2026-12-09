#!/usr/bin/env node
/**
 * Builds public/data/hisn.json — the whole of «حصن المسلم» (Hisn al-Muslim,
 * Saʿīd ibn ʿAlī ibn Wahf al-Qaḥṭānī) from the book's developer API at
 * hisnmuslim.com: 132 chapters, grouped by occasion for the app.
 *   node scripts/build-hisn.mjs
 * The texts are kept exactly as published; only chapter titles are tidied
 * (PDF-extraction artefacts such as presentation forms and stray vowels).
 */
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public', 'data', 'hisn.json');
const API = 'https://www.hisnmuslim.com/api/ar';

/** Our grouping of the book's chapters (by the API's chapter ids), in reading order. */
const GROUPS = [
  { id: 'day', title: 'اليوم والليلة', chapters: [27, 28, 1, 29, 30, 31] },
  { id: 'prayer', title: 'الطهارة والصلاة', chapters: [6, 7, 8, 9, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 32, 33] },
  { id: 'home', title: 'البيت واللباس والطعام', chapters: [10, 11, 2, 3, 4, 5, 69, 70, 71, 72, 73, 76] },
  { id: 'travel', title: 'السفر والركوب', chapters: [95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105] },
  {
    id: 'distress',
    title: 'الهم والكرب والتحصين',
    chapters: [34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 53, 82, 88, 92, 94, 124, 125, 126, 128],
  },
  { id: 'sick', title: 'المرض والموت والتعزية', chapters: [49, 50, 51, 52, 54, 55, 56, 57, 58, 59, 60, 83] },
  { id: 'sky', title: 'المطر والريح والهلال', chapters: [61, 62, 63, 64, 65, 66, 67, 110, 111] },
  { id: 'seasons', title: 'الصيام والحج والأضحية', chapters: [68, 74, 75, 115, 116, 117, 118, 119, 120, 121, 127] },
  {
    id: 'people',
    title: 'مع الناس وفي المناسبات',
    chapters: [47, 48, 77, 78, 79, 80, 81, 84, 85, 86, 87, 89, 90, 91, 93, 106, 107, 108, 109, 112, 113, 114, 122, 123],
  },
  { id: 'dhikr', title: 'الاستغفار والتسبيح', chapters: [129, 130, 131, 132] },
];

/** Titles whose source spelling is broken beyond the generic clean-up. */
const TITLE_FIX = {
  15: 'أذكار الأذان',
  104: 'الدعاء إذا نزل منزلًا في سفر أو غيره',
  110: 'الدعاء عند سماع صياح الديك ونهيق الحمار',
};

const TASHKEEL = /[ً-ْٰ]/g;

function cleanTitle(id, raw) {
  if (TITLE_FIX[id]) return TITLE_FIX[id];
  return raw
    .normalize('NFKC') // presentation forms (ﺗﻬ, ﻟﻤﺠ) → letters
    .replace(TASHKEEL, '')
    .replace(/ و (?=\S)/g, ' و') // "و" is joined to the next word
    .replace(/\s+([؟،])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanText(raw) {
  return raw
    .normalize('NFC')
    .replace(/[ \t ]+/g, ' ')
    .replace(/\s*\n\s*/g, '\n')
    .trim();
}

async function getJSON(url) {
  for (let attempt = 1; ; attempt++) {
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`${r.status} ${url}`);
      return JSON.parse((await r.text()).replace(/^﻿/, ''));
    } catch (e) {
      if (attempt >= 3) throw e;
      await new Promise((res) => setTimeout(res, 1000 * attempt));
    }
  }
}

const index = (await getJSON(`${API}/husn_ar.json`))['العربية'];
const ids = index.map((c) => c.ID);
const grouped = GROUPS.flatMap((g) => g.chapters);
const missing = ids.filter((id) => !grouped.includes(id));
const extra = grouped.filter((id) => !ids.includes(id));
const dupes = grouped.filter((id, i) => grouped.indexOf(id) !== i);
if (missing.length || extra.length || dupes.length) {
  throw new Error(`grouping out of sync: missing ${missing} extra ${extra} dupes ${dupes}`);
}

const chapters = {};
for (const c of index) {
  const body = await getJSON(`${API}/${c.ID}.json`);
  const items = Object.values(body)[0].map((x) => ({
    t: cleanText(x.ARABIC_TEXT),
    n: Math.max(1, Number(x.REPEAT) || 1),
  }));
  if (!items.length || items.some((i) => !i.t)) throw new Error(`empty item in chapter ${c.ID}`);
  chapters[c.ID] = { title: cleanTitle(c.ID, c.TITLE), items };
}

const total = Object.values(chapters).reduce((n, c) => n + c.items.length, 0);
writeFileSync(
  OUT,
  `${JSON.stringify({
    source: {
      book: 'حصن المسلم من أذكار الكتاب والسنة',
      author: 'سعيد بن علي بن وهف القحطاني',
      url: 'https://www.hisnmuslim.com',
    },
    groups: GROUPS.map(({ id, title, chapters: list }) => ({ id, title, chapters: list })),
    chapters,
  })}\n`,
);
console.log(`hisn.json: ${ids.length} chapters, ${total} azkar`);
