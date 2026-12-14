import { usePageTitle } from '../lib/title';
import { Empty } from '../ui/kit';

/** An address the app doesn't know, including a known section with a wrong detail (/tafsir/115). */
export function NotFound() {
  usePageTitle('الصفحة غير موجودة');
  return (
    <Empty icon="info" title="الصفحة غير موجودة" heading>
      <a class="btn" href="/">
        العودة للرئيسية
      </a>
    </Empty>
  );
}
