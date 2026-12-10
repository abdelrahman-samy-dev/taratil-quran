import { expect, test } from '@playwright/test';

test.describe('core screens', () => {
  test('home shows the reading card and ayah of the day', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.home-hero')).toBeVisible();
    await expect(page.locator('.home-ayah-text')).not.toBeEmpty();
    await expect(page.locator('.home-ayah-text .ayah-num')).toBeVisible();
  });

  test('mushaf renders a full page with its font and opens ayah actions', async ({ page }) => {
    await page.goto('/mushaf/50');
    const lines = page.locator('.mp-page[data-page="50"] .ln');
    await expect(lines).toHaveCount(15, { timeout: 20_000 });
    await expect(page.locator('.mp-page[data-page="50"]')).toHaveClass(/ready/);
    await page.locator('.mp-page[data-page="50"] .ln-a .w').nth(3).click();
    await expect(page.getByRole('dialog')).toContainText('سورة آل عمران');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('mushaf keyboard navigation moves forward (RTL)', async ({ page, isMobile }) => {
    test.skip(isMobile, 'keyboard only');
    await page.goto('/mushaf/10');
    await expect(page.locator('.mp-page.ready').first()).toBeVisible({ timeout: 20_000 });
    await page.keyboard.press('ArrowLeft');
    await expect(page).toHaveURL(/\/mushaf\/1[12]$/);
  });

  test('listen screen lists all surahs', async ({ page }) => {
    await page.goto('/listen');
    await expect(page.locator('.surah-card')).toHaveCount(114);
    await page.getByRole('searchbox', { name: 'ابحث عن سورة' }).fill('الكهف');
    await expect(page.locator('.surah-card')).toHaveCount(1);
  });

  test('every route renders without errors', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    for (const path of ['/', '/mushaf', '/listen', '/tafsir', '/azkar', '/azkar/hisn', '/azkar/hisn/68', '/prayer', '/qibla', '/tasbeeh', '/radio', '/hadith', '/werd', '/search', '/settings']) {
      await page.goto(path);
      await expect(page.locator('#main')).toBeVisible();
      await expect(page.locator('#main h1, #main .mushaf-bar').first()).toBeVisible({ timeout: 15_000 });
    }
    expect(errors).toEqual([]);
  });
});

test.describe('حصن المسلم', () => {
  test('finds a chapter, opens it and moves to the next one', async ({ page }) => {
    await page.goto('/azkar/hisn');
    await expect(page.getByRole('heading', { level: 1, name: 'حصن المسلم' })).toBeVisible();
    await expect(page.locator('.hisn-row')).toHaveCount(132);
    await page.getByRole('searchbox', { name: 'ابحث في حصن المسلم' }).fill('المطر');
    const rows = page.locator('.hisn-row');
    await expect(rows.first()).toContainText('المطر');
    await rows.first().click();
    await expect(page.locator('#main h1.azkar-title')).toContainText('المطر');
    const title = await page.locator('#main h1.azkar-title').textContent();
    await page.locator('.hisn-pager-link.is-next').click();
    await expect(page.locator('#main h1.azkar-title')).not.toHaveText(title ?? '');
  });

  test('the quick index opens a daily chapter in one tap', async ({ page }) => {
    await page.goto('/azkar/hisn');
    await page.getByRole('link', { name: 'السفر', exact: true }).click();
    await expect(page.locator('#main h1.azkar-title')).toHaveText('دعاء السفر');
  });
});

test.describe('theme with the prayer times', () => {
  // Cairo (the default place on a device in Cairo's zone): Maghrib is before 17:00 in December.
  for (const [time, theme] of [
    ['2026-12-10T12:00:00+02:00', 'light'],
    ['2026-12-10T19:00:00+02:00', 'dark'],
    ['2026-12-11T03:30:00+02:00', 'dark'],
  ] as const) {
    test(`is ${theme} at ${time.slice(11, 16)}`, async ({ page }) => {
      await page.clock.install({ time: new Date(time) });
      await page.goto('/');
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    });
  }
});

test.describe('upgrade from v3', () => {
  test('keeps the last page, bookmarks, theme and werd of a v3 user', async ({ page }) => {
    await page.addInitScript(() => {
      if (sessionStorage.getItem('seeded')) return;
      sessionStorage.setItem('seeded', '1');
      localStorage.clear();
      localStorage.setItem('prefs_theme', 'dark');
      localStorage.setItem('mushaf_last_page', '250');
      localStorage.setItem('mushaf_bookmarks', JSON.stringify([{ page: 100, label: 'حفظ', date: '1' }]));
      localStorage.setItem('mushaf_werd_2026-11-10', JSON.stringify({ goal: 10, pagesRead: ['5', '6'], completed: false }));
      localStorage.setItem('mushaf_werd_2026-11-09', 'null'); // malformed legacy value must not break anything
      localStorage.setItem('gami_data', JSON.stringify({ azkarTotal: 120, unlockedBadges: ['azkar_100'] }));
    });
    await page.goto('/mushaf');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.locator('.mp-page[data-page="250"]').first()).toBeVisible({ timeout: 20_000 });
    const stored = await page.evaluate(() => ({
      lastRead: JSON.parse(localStorage.getItem('taratil:lastRead') || '{}').page,
      marks: JSON.parse(localStorage.getItem('taratil:bookmarks') || '[]').map((b: { page: number }) => b.page),
      log: Object.keys(JSON.parse(localStorage.getItem('taratil:log') || '{}')),
      azkar: JSON.parse(localStorage.getItem('taratil:stats') || '{}').azkarTotal,
      done: !!localStorage.getItem('taratil:migrated:v3'),
    }));
    expect(stored).toEqual({ lastRead: 250, marks: [100], log: ['2026-11-10'], azkar: 120, done: true });
  });
});

test.describe('الإشعارات', () => {
  test('settings opens at the notifications section, and choices are kept before enabling', async ({ page }) => {
    await page.goto('/settings#set-notify');
    const sec = page.locator('#set-notify');
    await expect(sec.getByRole('heading', { name: 'الإشعارات' })).toBeVisible();
    await expect(sec.getByRole('button', { name: 'تفعيل الإشعارات' })).toBeVisible();
    await sec.getByRole('radio', { name: 'كل ساعة', exact: true }).check();
    await sec.getByRole('checkbox', { name: 'العصر', exact: true }).uncheck();
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('taratil:notify') || '{}'));
    expect(saved.salawat).toBe(1);
    expect(saved.prayers).toEqual(['fajr', 'dhuhr', 'maghrib', 'isha']);
    expect(saved.on).toBe(false);
  });

  test('the prayer settings sheet links to it', async ({ page }) => {
    await page.goto('/prayer');
    await page.getByRole('button', { name: 'الإعدادات', exact: true }).click();
    await page.getByRole('link', { name: /إشعارات الصلاة/ }).click();
    await expect(page).toHaveURL(/\/settings#set-notify$/);
    await expect(page.locator('#set-notify')).toBeInViewport();
  });
});