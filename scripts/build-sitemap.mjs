#!/usr/bin/env node
/**
 * public/sitemap.xml: the app's sections, every surah's tafsir, the hadith books and
 * the «تعلّم» courses, the seerah chapters and the Companions' entries. Run again when a
 * book or a course is added.
 *   node scripts/build-sitemap.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://taratil-quran.vercel.app';
const SECTIONS = ['', 'mushaf', 'listen', 'tafsir', 'azkar', 'azkar/morning', 'azkar/evening', 'azkar/hisn', 'prayer', 'qibla', 'tasbeeh', 'asma', 'radio', 'hadith', 'werd', 'search', 'library', 'learn', 'seerah', 'seerah/fusul', 'seerah/tree', 'seerah/tree/nasab', 'sahaba', 'sahaba/videos'];

const catalog = readFileSync(join(ROOT, 'src/features/hadith/catalog.ts'), 'utf8');
const books = [...catalog.matchAll(/slug: '([a-z]+)'/g)].map((m) => m[1]);
const learn = JSON.parse(readFileSync(join(ROOT, 'src/data/learn.json'), 'utf8'));
const courses = learn.courses.map((c) => c.id ?? c.slug ?? c.key);
const seerah = ['qisas', 'fusul'].flatMap((b) =>
  JSON.parse(readFileSync(join(ROOT, `public/data/seerah/${b}/index.json`), 'utf8')).parts.flatMap((p) => p.ch.map((c) => `seerah/${b}/${c.n}`)),
);
const sahaba = JSON.parse(readFileSync(join(ROOT, 'public/data/sahaba/index.json'), 'utf8')).groups.flatMap((g) =>
  g.list.map((e) => `sahaba/${e.n}`),
);

const paths = [
  ...SECTIONS,
  ...Array.from({ length: 114 }, (_, i) => `tafsir/${i + 1}`),
  ...books.map((b) => `hadith/${b}`),
  ...courses.map((c) => `learn/${c}`),
  ...seerah,
  ...sahaba,
];
const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${paths.map((p) => `  <url><loc>${SITE}/${p}</loc></url>`).join('\n')}
</urlset>
`;
writeFileSync(join(ROOT, 'public/sitemap.xml'), xml);
console.log(`✓ sitemap.xml: ${paths.length} addresses`);
