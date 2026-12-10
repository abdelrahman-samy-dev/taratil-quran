import { prefs, resolvedTheme } from '../../state/prefs';
import './tajweed.css';

/**
 * What each colour of the tajweed mushaf means: the colours and counts of
 * Quran.com's guide for the same QCF v4 fonts, one set per palette.
 */
const RULES: { id: string; label: string }[] = [
  { id: 'mad-6', label: 'مدّ لازم: ٦ حركات' },
  { id: 'mad-4-5', label: 'مدّ ٤ أو ٥ حركات' },
  { id: 'mad-2-4-6', label: 'مدّ ٢ أو ٤ أو ٦ حركات' },
  { id: 'mad-2', label: 'مدّ طبيعي: حركتان' },
  { id: 'ekhfa', label: 'غُنّة وإخفاء' },
  { id: 'qalqala', label: 'قلقلة' },
  { id: 'tafkhim', label: 'تفخيم' },
  { id: 'edgham', label: 'حرف لا يُنطق' },
];

const COLORS: Record<'light' | 'dark' | 'sepia', Record<string, string>> = {
  light: { 'mad-6': '#b50000', 'mad-4-5': '#f40000', 'mad-2-4-6': '#ff7b00', 'mad-2': '#ce9e00', ekhfa: '#09b000', qalqala: '#2fadff', tafkhim: '#3f48e6', edgham: '#a5a5a5' },
  dark: { 'mad-6': '#e30000', 'mad-4-5': '#ff5e8e', 'mad-2-4-6': '#ff8e3b', 'mad-2': '#ffc1e0', ekhfa: '#26b55d', qalqala: '#00deff', tafkhim: '#3c84d5', edgham: '#999999' },
  sepia: { 'mad-6': '#b7001c', 'mad-4-5': '#ff0000', 'mad-2-4-6': '#e67b00', 'mad-2': '#c09725', ekhfa: '#09b000', qalqala: '#00b4e0', tafkhim: '#134fe1', edgham: '#ababab' },
};

export function TajweedLegend() {
  const look = resolvedTheme.value !== 'light' ? 'dark' : prefs.value.mushafTone === 'sepia' ? 'sepia' : 'light';
  return (
    <ul class="tj-legend" aria-label="دليل ألوان التجويد">
      {RULES.map((r) => (
        <li key={r.id}>
          <span class="tj-dot" style={{ background: COLORS[look][r.id] }} aria-hidden="true" />
          {r.label}
        </li>
      ))}
    </ul>
  );
}
