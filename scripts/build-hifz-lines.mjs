// Builds public/data/quran/lines.json: how many mushaf lines each ayah takes
// (Madinah mushaf, QCF v2 layout in public/data/mushaf). Used by the
// memorisation plan to cut daily portions by lines while ending on a full ayah.
// Output: [[w1, w2, ...] per surah], weights rounded to 2 decimals.
import { readFileSync, writeFileSync } from 'node:fs';

const chapters = JSON.parse(readFileSync('src/data/chapters.json', 'utf8'));
const weights = chapters.map((c) => new Array(c.verses).fill(0));

for (let p = 1; p <= 604; p++) {
  const page = JSON.parse(readFileSync(`public/data/mushaf/${p}.json`, 'utf8'));
  for (const line of page.l) {
    if (line.t !== 'a') continue; // surah titles and basmala lines are not memorised text
    const n = line.w.length;
    for (const [, vi] of line.w) {
      const [s, a] = page.k[vi].split(':').map(Number);
      weights[s - 1][a - 1] += 1 / n;
    }
  }
}

let total = 0;
const out = weights.map((ws, i) =>
  ws.map((w, j) => {
    if (w <= 0) throw new Error(`ayah ${i + 1}:${j + 1} has no words in the mushaf data`);
    total += w;
    return Math.round(w * 100) / 100;
  }),
);
writeFileSync('public/data/quran/lines.json', JSON.stringify(out));
console.log(`lines.json: ${out.flat().length} ayat, ${total.toFixed(1)} lines`);
