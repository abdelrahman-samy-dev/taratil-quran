/**
 * The browser tab's title: «<page> — تراتيل». The shell sets the section's name; a page
 * with more to say (a surah, a book) sets its own while it is shown.
 */
import { signal } from '@preact/signals';
import { useEffect } from 'preact/hooks';

export const APP_TITLE = 'تراتيل — المصحف والتلاوة والأذكار';
export const pageTitle = signal<string | null>(null);

export function titleFor(page: string | null | undefined): string {
  return page ? `${page} — تراتيل` : APP_TITLE;
}

/** Use the given title for the tab while the calling page is shown. */
export function usePageTitle(title: string | null | undefined) {
  useEffect(() => {
    pageTitle.value = title || null;
    return () => {
      if (pageTitle.value === (title || null)) pageTitle.value = null;
    };
  }, [title]);
}
