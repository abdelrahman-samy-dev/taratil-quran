import { useSignal } from '@preact/signals';
import { prefs, resolvedTheme } from '../../state/prefs';
import './tajweed.css';

/**
 * What each colour of the tajweed mushaf means: the colours and counts of
 * Quran.com's guide for the same QCF v4 fonts, one set per palette.
 */
const RULES: { id: string; label: string; about: string }[] = [
  {
    id: 'mad-6',
    label: 'مدّ لازم: ٦ حركات',
    about: 'حرف مدّ بعده سكون أصلي ثابت في الوصل والوقف، فيُمدّ ستّ حركات، مثل ﴿الضَّالِّينَ﴾ و«لام» و«ميم» في ﴿الم﴾.',
  },
  {
    id: 'mad-4-5',
    label: 'مدّ ٤ أو ٥ حركات',
    about:
      'حرف مدّ بعده همزة: في كلمته (المتصل، مثل ﴿جَاءَ﴾ و﴿السَّمَاءِ﴾) أو في أول الكلمة التالية (المنفصل، مثل ﴿بِمَا أُنزِلَ﴾). ويُمدّ في رواية حفص من طريق الشاطبية أربع حركات أو خمسًا.',
  },
  {
    id: 'mad-2-4-6',
    label: 'مدّ ٢ أو ٤ أو ٦ حركات',
    about: 'حرف مدّ بعده حرف يُسكَّن للوقف (العارض للسكون)، مثل ﴿الرَّحِيمِ﴾ و﴿نَسْتَعِينُ﴾ عند الوقف عليهما؛ فيجوز فيه حركتان أو أربع أو ست.',
  },
  {
    id: 'mad-2',
    label: 'مدّ طبيعي: حركتان',
    about: 'حرف المدّ (الألف بعد فتح، والواو الساكنة بعد ضم، والياء الساكنة بعد كسر) إذا لم يأتِ بعده همز ولا سكون، مثل ﴿قَالَ﴾ و﴿يَقُولُ﴾ و﴿قِيلَ﴾.',
  },
  {
    id: 'ekhfa',
    label: 'غُنّة وإخفاء',
    about:
      'الغنّة صوت يخرج من الخيشوم مقداره حركتان: في النون والميم المشددتين ﴿إِنَّ﴾ ﴿ثُمَّ﴾، وفي إخفاء النون الساكنة والتنوين ﴿مِن قَبْلِ﴾، والإخفاء الشفوي ﴿تَرْمِيهِم بِحِجَارَةٍ﴾، والإقلاب ﴿مِن بَعْدِ﴾، والإدغام بغنّة.',
  },
  {
    id: 'qalqala',
    label: 'قلقلة',
    about: 'نبرة قوية عند النطق بالحرف ساكنًا، في حروف «قُطْبُ جَدٍ» (ق ط ب ج د)، مثل ﴿يَقْطَعُونَ﴾، وتقوى عند الوقف مثل ﴿أَحَدٌ﴾.',
  },
  {
    id: 'tafkhim',
    label: 'تفخيم',
    about: 'تسمين صوت الحرف حتى يمتلئ الفم بصداه، ويكون في حروف الاستعلاء «خُصَّ ضَغْطٍ قِظْ»، وفي الراء واللام من اسم الجلالة في مواضعهما.',
  },
  {
    id: 'edgham',
    label: 'حرف لا يُنطق',
    about: 'حرف مكتوب لا يُنطق في الوصل: يُدغم فيما بعده كالنون في ﴿مِن رَّبِّهِمْ﴾، أو يُحذف لفظًا كالألف في ﴿قَالُوا﴾ وهمزة الوصل في درج الكلام.',
  },
];

const COLORS: Record<'light' | 'dark' | 'sepia', Record<string, string>> = {
  light: { 'mad-6': '#b50000', 'mad-4-5': '#f40000', 'mad-2-4-6': '#ff7b00', 'mad-2': '#ce9e00', ekhfa: '#09b000', qalqala: '#2fadff', tafkhim: '#3f48e6', edgham: '#a5a5a5' },
  dark: { 'mad-6': '#e30000', 'mad-4-5': '#ff5e8e', 'mad-2-4-6': '#ff8e3b', 'mad-2': '#ffc1e0', ekhfa: '#26b55d', qalqala: '#00deff', tafkhim: '#3c84d5', edgham: '#999999' },
  sepia: { 'mad-6': '#b7001c', 'mad-4-5': '#ff0000', 'mad-2-4-6': '#e67b00', 'mad-2': '#c09725', ekhfa: '#09b000', qalqala: '#00b4e0', tafkhim: '#134fe1', edgham: '#ababab' },
};

/** The colours and their rules; tapping one explains it, with a way to the tajweed lessons. */
export function TajweedLegend() {
  const look = resolvedTheme.value !== 'light' ? 'dark' : prefs.value.mushafTone === 'sepia' ? 'sepia' : 'light';
  const open = useSignal<string | null>(null);
  const rule = RULES.find((r) => r.id === open.value);
  return (
    <div class="tj-legend-wrap">
      <ul class="tj-legend" aria-label="دليل ألوان التجويد">
        {RULES.map((r) => (
          <li key={r.id}>
            <button
              type="button"
              class={`tj-rule${open.value === r.id ? ' on' : ''}`}
              aria-expanded={open.value === r.id}
              aria-controls="tj-about"
              onClick={() => (open.value = open.value === r.id ? null : r.id)}
            >
              <span class="tj-dot" style={{ background: COLORS[look][r.id] }} aria-hidden="true" />
              {r.label}
            </button>
          </li>
        ))}
      </ul>
      <div id="tj-about" class="tj-about" aria-live="polite">
        {rule ? (
          <>
            <p>
              <span class="tj-dot" style={{ background: COLORS[look][rule.id] }} aria-hidden="true" /> <b>{rule.label}</b>
            </p>
            <p>{rule.about}</p>
            <a href="/learn/musawwar-swaid">دروس التجويد مع د. أيمن سويد</a>
          </>
        ) : (
          <p class="hint">اضغط لونًا لترى حكمه ومثاله.</p>
        )}
      </div>
    </div>
  );
}
