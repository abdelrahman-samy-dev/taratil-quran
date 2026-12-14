import { type Browser, type Page, type Route, expect, test } from '@playwright/test';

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
    for (const path of ['/', '/mushaf', '/listen', '/tafsir', '/azkar', '/azkar/hisn', '/azkar/hisn/68', '/prayer', '/qibla', '/tasbeeh', '/asma', '/radio', '/hadith', '/werd', '/search', '/settings']) {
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

  test('each dhikr shows the book\'s takhrij, folded, without counting the tap', async ({ page }) => {
    await page.goto('/azkar/hisn/1');
    const card = page.locator('.zekr').first();
    const src = card.locator('.zekr-src');
    await expect(src.locator('summary')).toHaveText('التخريج');
    await src.locator('summary').click();
    await expect(src).toContainText('البخاري مع الفتح');
    await expect(card.locator('.zekr-num')).toHaveText('١');
  });

  test('the quick index opens a daily chapter in one tap', async ({ page }) => {
    await page.goto('/azkar/hisn');
    await page.getByRole('link', { name: 'السفر', exact: true }).click();
    await expect(page.locator('#main h1.azkar-title')).toHaveText('دعاء السفر');
  });
});

test.describe('أسماء الله الحسنى', () => {
  test('finds a name, opens its explanation and moves to the next name', async ({ page }) => {
    await page.goto('/asma');
    await expect(page.getByRole('heading', { level: 1, name: 'أسماء الله الحسنى' })).toBeVisible();
    await expect(page.locator('.asma-card')).toHaveCount(100);
    await page.getByRole('searchbox', { name: 'ابحث في الأسماء' }).fill('الرحمن');
    const first = page.locator('.asma-card').first();
    await expect(first).toContainText('الرَّحْمَنُ');
    await first.click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.locator('.asma-detail-name')).toHaveText('الرَّحْمَنُ');
    await expect(dialog).toContainText('ذو الرحمة الشاملة التي وسعت الخلق');
    await dialog.locator('.asma-pager-btn.is-next').click();
    await expect(dialog.locator('.asma-detail-name')).toHaveText('الرَّحِيمُ');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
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

/** The sync Worker's routes, in the test: what it stores, and how it answers. */
function fakeSyncServer() {
  const spaces = new Map<string, { token: string; rev: number; blob: string }>();
  const pairs = new Map<string, string>();
  const handle = async (route: Route) => {
    const path = new URL(route.request().url()).pathname.replace('/api/sync/', '');
    const b = (route.request().postDataJSON() ?? {}) as Record<string, string & number>;
    const reply = (status: number, body: object) =>
      route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    const s = spaces.get(b.id);
    if (s && 'token' in b && s.token !== b.token) return reply(403, { ok: false });
    switch (path) {
      case 'get':
        return reply(200, { ok: true, rev: s?.rev ?? 0, blob: s?.blob ?? null });
      case 'put':
        if ((s?.rev ?? 0) !== b.base) return reply(409, { ok: false, rev: s?.rev ?? 0 });
        spaces.set(b.id, { token: b.token, rev: b.base + 1, blob: b.blob });
        return reply(200, { ok: true, rev: b.base + 1 });
      case 'delete':
        spaces.delete(b.id);
        return reply(200, { ok: true });
      case 'pair':
        pairs.set(b.pid, b.box);
        return reply(200, { ok: true, expires: Date.now() + 600_000 });
      case 'claim': {
        const box = pairs.get(b.pid);
        pairs.delete(b.pid);
        return box ? reply(200, { ok: true, box }) : reply(404, { ok: false });
      }
    }
    return reply(404, { ok: false });
  };
  return { spaces, handle };
}

/** A device of its own (seeded once) that talks to `server`, open at Settings › المزامنة. */
async function syncDevice(
  browser: Browser,
  baseURL: string | undefined,
  server: ReturnType<typeof fakeSyncServer>,
  seed: Record<string, unknown>,
): Promise<Page> {
  const ctx = await browser.newContext({ baseURL, locale: 'ar-EG', timezoneId: 'Africa/Cairo', serviceWorkers: 'block' });
  await ctx.route('**/api/sync/**', server.handle);
  await ctx.addInitScript((s) => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    for (const [k, v] of Object.entries(s)) localStorage.setItem(`taratil:${k}`, JSON.stringify(v));
  }, seed);
  const page = await ctx.newPage();
  await page.goto('/settings#set-sync');
  return page;
}

const stored = (page: Page, key: string) => page.evaluate((k) => JSON.parse(localStorage.getItem(`taratil:${k}`) ?? 'null'), key);
const synced = (page: Page) => expect(page.locator('#set-sync').getByText(/آخر مزامنة/)).toBeVisible({ timeout: 15_000 });

test.describe('المزامنة', () => {
  test('links a second device by a one-time code, merges, and restores with the recovery code', async ({ browser, baseURL }) => {
    test.slow(); // several devices: closing their contexts takes long on a busy machine
    const server = fakeSyncServer();
    const device = (seed: Record<string, unknown>) => syncDevice(browser, baseURL, server, seed);

    // The phone starts syncing and makes a code for the laptop.
    const phone = await device({
      hifz: { start: '2026-12-10', first: 114, last: 78, daily: 7.5, review: 30, pos: 0, rev: 0, days: {} },
      bookmarks: [{ id: 'a1', page: 50, label: 'من الهاتف', at: 1 }],
      log: { '2026-12-12': { pages: [1, 2], azkar: [], listen: 0 } },
    });
    await phone.getByRole('button', { name: 'ابدأ المزامنة من هذا الجهاز' }).click();
    await synced(phone);
    await phone.getByRole('button', { name: 'اربط جهازًا آخر' }).click();
    const code = (await phone.locator('.sync-pair output.sync-code').innerText()).trim();
    expect(code).toMatch(/^[0-9A-Z]{5}-[0-9A-Z]{5}$/);
    // …and a QR of the link that fills it in.
    await expect(phone.getByRole('img', { name: 'رمز QR لرابط الربط' })).toBeVisible();
    // The server only ever holds sealed bytes.
    const [space] = [...server.spaces.values()];
    expect(space.blob).not.toContain('من الهاتف');

    // The laptop joins with the code typed loosely: both devices' progress is kept.
    const laptop = await device({ log: { '2026-12-11': { pages: [9], azkar: ['morning'], listen: 60 } } });
    await laptop.locator('#sync-code').fill(code.toLowerCase().replace('-', ' '));
    await laptop.getByRole('button', { name: 'اربط', exact: true }).click();
    await synced(laptop);
    expect((await stored(laptop, 'bookmarks')).map((b: { label: string }) => b.label)).toEqual(['من الهاتف']);
    expect((await stored(laptop, 'hifz')).first).toBe(114);
    expect(Object.keys(await stored(laptop, 'log')).sort()).toEqual(['2026-12-11', '2026-12-12']);

    // The code works once.
    const tablet = await device({});
    await tablet.locator('#sync-code').fill(code);
    await tablet.getByRole('button', { name: 'اربط', exact: true }).click();
    await expect(tablet.locator('#set-sync .sync-error')).toContainText('انتهت صلاحيته');

    // A change on the laptop reaches the phone.
    const rev = [...server.spaces.values()][0].rev;
    await laptop.goto('/werd');
    await laptop.locator('section.hifz').getByRole('button', { name: 'حفظته' }).click();
    await expect.poll(() => [...server.spaces.values()][0].rev, { timeout: 15_000 }).toBeGreaterThan(rev);
    await phone.getByRole('button', { name: 'زامن الآن' }).click();
    await expect.poll(async () => (await stored(phone, 'hifz')).pos).toBeGreaterThan(0);

    // The recovery code links a new device too; stopping keeps its progress.
    await phone.locator('summary', { hasText: 'كود الاسترجاع' }).click();
    const secret = (await phone.locator('.sync-recovery output').innerText()).trim();
    await tablet.locator('#sync-code').fill(secret);
    await tablet.getByRole('button', { name: 'اربط', exact: true }).click();
    await synced(tablet);
    expect((await stored(tablet, 'hifz')).pos).toBeGreaterThan(0);
    await tablet.getByRole('button', { name: 'إيقاف المزامنة على هذا الجهاز' }).click();
    await tablet.getByRole('button', { name: 'إيقاف المزامنة', exact: true }).click();
    await expect(tablet.getByRole('button', { name: 'ابدأ المزامنة من هذا الجهاز' })).toBeVisible();
    expect(await stored(tablet, 'sync')).toBeNull();
    expect((await stored(tablet, 'bookmarks')).length).toBe(1);

    for (const p of [phone, laptop, tablet]) await p.context().close();
  });

  test('deleting the copy from one device stops sync on the others, and says why', async ({ browser, baseURL }) => {
    test.slow();
    const server = fakeSyncServer();
    const phone = await syncDevice(browser, baseURL, server, { bookmarks: [{ id: 'a1', page: 50, label: 'من الهاتف', at: 1 }] });
    await phone.getByRole('button', { name: 'ابدأ المزامنة من هذا الجهاز' }).click();
    await synced(phone);
    await phone.getByRole('button', { name: 'اربط جهازًا آخر' }).click();
    const code = (await phone.locator('.sync-pair output.sync-code').innerText()).trim();
    const laptop = await syncDevice(browser, baseURL, server, {});
    await laptop.locator('#sync-code').fill(code);
    await laptop.getByRole('button', { name: 'اربط', exact: true }).click();
    await synced(laptop);

    // The phone deletes the copy: it stops at once, with no note (it was its own choice).
    await phone.getByRole('button', { name: 'حذف نسختي من الخادم' }).click();
    await phone.getByRole('button', { name: 'حذف من الخادم', exact: true }).click();
    await expect(phone.getByRole('button', { name: 'ابدأ المزامنة من هذا الجهاز' })).toBeVisible();
    expect(server.spaces.size).toBe(0);
    await expect(phone.locator('.sync-ended')).toHaveCount(0);

    // The laptop's next sync finds no copy: it stops instead of uploading its own again.
    await laptop.getByRole('button', { name: 'زامن الآن' }).click();
    await expect(laptop.locator('.toaster')).toContainText('توقفت المزامنة على هذا الجهاز');
    await expect(laptop.locator('#set-sync .sync-ended')).toContainText('حُذفت من الخادم من جهاز آخر');
    await expect(laptop.getByRole('button', { name: 'ابدأ المزامنة من هذا الجهاز' })).toBeVisible();
    expect(server.spaces.size).toBe(0);
    expect(await stored(laptop, 'sync')).toBeNull();
    expect((await stored(laptop, 'bookmarks')).map((b: { label: string }) => b.label)).toEqual(['من الهاتف']);

    // The note stays until it is read.
    await laptop.reload();
    const note = laptop.locator('#set-sync .sync-ended');
    await expect(note).toBeVisible();
    await note.getByRole('button', { name: 'حسنًا' }).click();
    await expect(note).toHaveCount(0);
    expect(await stored(laptop, 'sync:ended')).toBe(false);

    for (const p of [phone, laptop]) await p.context().close();
  });

  test('a shared link fills the code in, and a wrong code says so', async ({ page }) => {
    await page.route('**/api/sync/**', (r) => r.fulfill({ status: 404, contentType: 'application/json', body: '{"ok":false}' }));
    await page.goto('/settings?pair=ab12c-de34f#set-sync');
    await expect(page.locator('#sync-code')).toHaveValue('AB12C-DE34F');
    await expect(page.getByText('وصل الكود من رابط الربط')).toBeVisible();
    await page.getByRole('button', { name: 'اربط', exact: true }).click();
    await expect(page.locator('#set-sync .sync-error')).toContainText('الكود غير صحيح');
    await page.locator('#sync-code').fill('ABC');
    await page.getByRole('button', { name: 'اربط', exact: true }).click();
    await expect(page.locator('#set-sync .sync-error')).toContainText('الكود غير مكتمل');
    expect(JSON.parse((await page.evaluate(() => localStorage.getItem('taratil:sync'))) ?? 'null')).toBeNull();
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

  test('the memorisation reminder needs a plan, then keeps its time', async ({ page }) => {
    await page.goto('/settings#set-notify');
    const sec = page.locator('#set-notify');
    const sw = sec.getByRole('checkbox', { name: /تذكير الحفظ/ });
    // No plan yet: a pointer to it instead of a switch.
    await expect(sec.getByText(/من صفحة الورد أولًا/)).toBeVisible();
    await expect(sw).toHaveCount(0);
    await page.evaluate(() =>
      localStorage.setItem(
        'taratil:hifz',
        JSON.stringify({ start: '2026-12-10', first: 114, last: 78, daily: 7.5, review: 30, pos: 0, rev: 0, days: {} }),
      ),
    );
    await page.reload();
    await sw.check();
    await expect(sw).toBeChecked();
    await sec.getByLabel('وقت التذكير').selectOption({ label: 'بعد المغرب' });
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('taratil:notify') || '{}'));
    expect(saved.hifz).toBe('maghrib');
    expect(saved.on).toBe(false);
    // The plan card offers it too.
    await page.goto('/werd');
    await expect(page.locator('section.hifz .hifz-remind')).toContainText('تذكير يومي بحصتك');
  });

  test('the prayer settings sheet links to it', async ({ page }) => {
    await page.goto('/prayer');
    await page.getByRole('button', { name: 'الإعدادات', exact: true }).click();
    await page.getByRole('link', { name: /إشعارات الصلاة/ }).click();
    await expect(page).toHaveURL(/\/settings#set-notify$/);
    await expect(page.locator('#set-notify')).toBeInViewport();
  });
});
test.describe('خطة الحفظ', () => {
  test('starts a plan, marks today and opens the portion in memorisation mode', async ({ page }) => {
    await page.goto('/werd');
    const card = page.locator('section.hifz');
    await card.getByRole('button', { name: 'ابدأ خطة الحفظ' }).click();
    // Juz Amma from An-Nas, half a page a day: the first day is An-Nas and Al-Falaq.
    await expect(card.getByText('الناس، الفلق')).toBeVisible();
    await card.getByRole('button', { name: 'حفظته' }).click();
    await expect(card.getByText('تمّ اليوم')).toBeVisible();
    await page.reload();
    await expect(page.locator('section.hifz').getByText('تمّ اليوم')).toBeVisible();
    // «سمّع» opens the whole portion, both surahs.
    await page.locator('section.hifz').getByRole('link', { name: 'سمّع' }).click();
    await expect(page).toHaveURL(/\/tafsir\/tasmee\?r=114-113$/);
    await expect(page.locator('.tz-title')).toHaveText('الناس، الفلق');
    await expect(page.locator('.tz-surah-name')).toHaveText(['سورة الناس', 'سورة الفلق']);
  });
});

test.describe('تسميع أكثر من سورة', () => {
  test('reveals the ayat in order across surahs and keeps the place', async ({ page }) => {
    await page.goto('/tafsir/tasmee?r=114-112');
    await expect(page.locator('.tz-title')).toHaveText('الناس، الفلق، الإخلاص');
    const next = page.getByRole('button', { name: 'أظهر التالية' });
    for (let i = 0; i < 7; i++) await next.click();
    await expect(page.locator('.tf-count')).toContainText('٧');
    // The seventh ayah is the first of Al-Falaq.
    const falaq1 = page.getByRole('button', { name: /سورة الفلق، الآية ١ ظاهرة/ });
    await expect(falaq1).toBeInViewport();
    await expect(page.getByRole('button', { name: /سورة الفلق، الآية ٢ مخفية/ })).toBeVisible();
    // Leaving and coming back carries on from the same place.
    await page.goto('/tafsir/tasmee');
    await expect(page.getByRole('link', { name: /تابع تسميعك/ })).toContainText('كشفت ٧ من ١٥');
    await page.getByRole('link', { name: /تابع تسميعك/ }).click();
    await expect(page.locator('.tf-count')).toContainText('٧');
    await page.getByRole('button', { name: 'إخفاء كل الآيات' }).click();
    await expect(page.locator('.tf-count')).toContainText('٠');
  });

  test('picks the surahs from the tafsir page', async ({ page }) => {
    await page.goto('/tafsir/78?mode=hifz');
    await page.getByRole('link', { name: 'سمّع أكثر من سورة' }).first().click();
    await expect(page).toHaveURL(/\/tafsir\/tasmee\?from=78$/);
    await page.getByLabel('وأنتهي بسورة').selectOption('80');
    await expect(page.locator('.tz-preview')).toContainText('٣ سور');
    await page.getByRole('button', { name: 'ابدأ التسميع' }).click();
    await expect(page).toHaveURL(/\/tafsir\/tasmee\?r=78-80$/);
    await expect(page.locator('.tz-title')).toHaveText('النبأ، النازعات، عبس');
    await expect(page.locator('.tz-surah-name').first()).toHaveText('سورة النبأ');
  });

  test('a broken address asks for the surahs again', async ({ page }) => {
    await page.goto('/tafsir/tasmee?r=115');
    await expect(page.getByRole('alert')).toContainText('الرابط لا يحدد سورًا صحيحة');
    await expect(page.getByRole('button', { name: 'ابدأ التسميع' })).toBeVisible();
  });
});

test.describe('ترجمة معاني القرآن', () => {
  test('the tafsir sheet lists translations and shows one left to right', async ({ page }) => {
    await page.goto('/tafsir/1');
    await page.getByRole('button', { name: /كتاب التفسير:/ }).click();
    await expect(page.getByRole('heading', { name: 'ترجمة معاني القرآن' })).toBeVisible();
    await page.getByRole('radio', { name: /الإنجليزية/ }).first().click();
    const english = page.locator('.tf-foreign [lang="en"]').first();
    await expect(english).toBeVisible({ timeout: 20_000 });
    await expect(english).toHaveAttribute('dir', 'ltr');
  });
});

test.describe('المصحف الملوّن بالتجويد', () => {
  test('the reading settings switch loads the tajweed font for the page', async ({ page }) => {
    await page.goto('/mushaf/50');
    await expect(page.locator('.mp-page[data-page="50"]')).toHaveClass(/ready/, { timeout: 20_000 });
    await page.getByRole('button', { name: 'إعدادات القراءة' }).click();
    await page.getByRole('checkbox', { name: /ألوان التجويد/ }).check();
    await expect(page.locator('.tj-legend')).toBeVisible();
    await page.keyboard.press('Escape');
    const lines = page.locator('.mp-page[data-page="50"] .mp-lines.tajweed');
    await expect(lines).toBeVisible({ timeout: 20_000 });
    await expect(lines).toHaveCSS('font-family', /qcf4/);
  });
});

test.describe('رواية ورش وقالون', () => {
  test('switches the page to Warsh and opens an ayah with its Hafs counterpart', async ({ page }) => {
    await page.goto('/mushaf/50');
    await expect(page.locator('.mp-page[data-page="50"]')).toHaveClass(/ready/, { timeout: 20_000 });
    await page.getByRole('button', { name: 'إعدادات القراءة' }).click();
    await page.getByRole('tab', { name: 'ورش' }).click();
    await expect(page.getByRole('checkbox', { name: /ألوان التجويد/ })).toHaveCount(0);
    await page.keyboard.press('Escape');

    const warsh = page.locator('.mp-page[data-page="50"][data-riwaya="warsh"]');
    await expect(warsh).toHaveClass(/ready/, { timeout: 20_000 });
    await expect(warsh.locator('.mp-lines')).toHaveCSS('font-family', /kfgqpc-warsh/);
    await expect(page.getByRole('button', { name: 'استمع لهذه الصفحة' })).toBeVisible();

    await warsh.locator('.w[data-v="0"]').first().click();
    await expect(page.getByText('برواية ورش عن نافع')).toBeVisible();
    await expect(page.getByText(/تقابلها في رواية حفص الآيتان/)).toBeVisible();
    await expect(page.getByText('استمع من هنا')).toBeVisible();
  });

  test('listening in Warsh picks a Warsh recitation and the player follows on the Warsh page', async ({ page }) => {
    // The test checks the choice of recording and the page, not the sound.
    await page.route(/\.mp3(\?|$)/, (r) => r.abort());
    await page.addInitScript(() => localStorage.setItem('taratil:prefs', JSON.stringify({ mushafRiwaya: 'warsh' })));
    await page.goto('/mushaf/50');
    const warsh = page.locator('.mp-page[data-page="50"][data-riwaya="warsh"]');
    await expect(warsh).toHaveClass(/ready/, { timeout: 20_000 });

    await page.getByRole('button', { name: 'استمع لهذه الصفحة' }).click();
    // From the first ayah on screen: Al Imran on a phone, al-Baqarah with two pages side by side.
    await page.getByRole('button', { name: /فتح المشغل: سورة (آل عمران|البقرة)/ }).click();
    const fp = page.locator('.fp');
    await expect(fp.locator('.fp-reciter')).toContainText('ورش عن نافع');
    await expect(fp.getByText(/برواية ورش عن نافع/)).toBeVisible();
    await expect(fp.locator('.mp-page[data-riwaya="warsh"]')).toHaveClass(/ready/, { timeout: 20_000 });
  });

  test('a link to Ayat al-Kursi lights both of its ayat in Qalun', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('taratil:prefs', JSON.stringify({ mushafRiwaya: 'qalun' })));
    await page.goto('/mushaf/42?k=2:255');
    const qalun = page.locator('.mp-page[data-page="42"][data-riwaya="qalun"]');
    await expect(qalun).toHaveClass(/ready/, { timeout: 20_000 });
    const lit = await qalun.locator('.w.sel').evaluateAll((els) => [...new Set(els.map((e) => (e as HTMLElement).dataset.v))]);
    expect(lit).toHaveLength(2);
  });
});

test.describe('تقليب الصفحات', () => {
  test('a swipe to the right turns to the next page (RTL)', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'touch only');
    await page.goto('/mushaf/50');
    await expect(page.locator('.mp-page[data-page="50"]')).toHaveClass(/ready/, { timeout: 20_000 });
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x = 0) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: 420 }] });
    await touch('touchStart', 150);
    for (let i = 1; i <= 10; i++) await touch('touchMove', 150 + i * 15);
    await touch('touchEnd');
    await expect(page.locator('.mp-page[data-page="51"]')).toBeVisible();
    await expect(page).toHaveURL(/\/mushaf\/51/);
  });
});

test.describe('رياض الصالحين', () => {
  test('opens the book, jumps to a hadith number and searches a word', async ({ page }) => {
    await page.goto('/hadith');
    await page.getByRole('link', { name: /رياض الصالحين/ }).click();
    await expect(page).toHaveURL(/\/hadith\/riyad$/);
    await expect(page.getByRole('heading', { level: 1, name: 'رياض الصالحين' })).toBeVisible();
    await expect(page.getByRole('heading', { name: /باب الإخلاص وإحضار النية/ })).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('.hadith-card').first()).toContainText('إنما الأعمال بالنيات');

    await page.getByRole('button', { name: 'انتقال إلى رقم' }).click();
    await page.getByLabel(/رقم الحديث/).fill('681');
    await page.getByRole('button', { name: 'انتقال', exact: true }).click();
    const card = page.locator('#h-680');
    await expect(card).toHaveAttribute('aria-label', 'رياض الصالحين، الحديث ٦٨١');
    await expect(card).toContainText('دعه فإن الحياء من الإيمان');
    await expect(card).toBeInViewport();
    await expect(page.getByRole('heading', { name: 'كتاب الأدب' })).toBeVisible();

    // The text has no tashkeel; a query with it still matches.
    await page.getByRole('searchbox', { name: 'البحث في رياض الصالحين' }).fill('الْحَيَاءُ');
    await expect(page.getByRole('status').filter({ hasText: /^(?:نتيجة واحدة|نتيجتان|[٠-٩]+ (?:نتائج|نتيجة)) لـ «الْحَيَاءُ»$/ })).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('.hadith-card mark').first()).toHaveText('الحياء');
  });

  test('numbers the source has no text for stay in place, and a jump to one shows it', async ({ page }) => {
    // A small Sahih Muslim: empty numbers before the first hadith, inside the introduction and inside a book.
    const entry = (n: number, book: number, text = `نص الحديث ${n}`) => ({ hadithnumber: n, text, reference: { book, hadith: 1 } });
    const hadiths = [entry(1, 0, ''), entry(2, 0, ''), entry(3, 0), entry(4, 0, '')];
    for (let n = 5; n <= 30; n++) hadiths.push(entry(n, 1, n >= 12 && n <= 14 ? '' : undefined));
    await page.context().route(/hadith-api@[^/]+\/editions\/ara-muslim\.min\.json/, (r) =>
      r.fulfill({
        contentType: 'application/json',
        body: JSON.stringify({
          metadata: {
            name: 'Sahih Muslim',
            sections: { '0': 'Introduction', '1': 'The Book of Faith' },
            section_details: {
              '0': { hadithnumber_first: 1, hadithnumber_last: 4 },
              '1': { hadithnumber_first: 5, hadithnumber_last: 30 },
            },
          },
          hadiths,
        }),
      }),
    );
    await page.goto('/hadith/muslim');
    const intro = page.locator('#sec-head-0');
    await expect(intro).toContainText('المقدمة');
    await expect(intro).toContainText('الأحاديث ١–٤');
    // Heading, then 1–2, the first hadith, 4, the next heading.
    const rows = page.locator('.hadith-list > *');
    await expect(rows.nth(1)).toHaveText('الحديثان ١ و٢: نصّهما غير متوفر في المصدر.');
    await expect(rows.nth(2)).toHaveAttribute('id', 'h-0');
    await expect(rows.nth(3)).toHaveText('الحديث ٤: نصّه غير متوفر في المصدر.');
    await expect(rows.nth(4)).toHaveAttribute('id', 'sec-head-1');

    // A jump to an empty number lands on its row, without the «nearest hadith» toast.
    await page.getByRole('button', { name: 'انتقال إلى رقم' }).click();
    await expect(page.getByText('رقم الحديث (من ١ إلى ٣٠)')).toBeVisible();
    await page.getByLabel(/رقم الحديث/).fill('13');
    await page.getByRole('button', { name: 'انتقال', exact: true }).click();
    const run = page.locator('#gap-12');
    await expect(run).toHaveText('الأحاديث من ١٢ إلى ١٤ (٣ أحاديث): نصوصها غير متوفرة في المصدر.');
    await expect(run).toHaveClass(/hd-flash/);
    await expect(run).toBeInViewport();
    await expect(page.getByText('وهذا أقرب حديث بعده')).toHaveCount(0);
    // The shown part now starts inside a book: its heading comes first, then the run.
    await expect(rows.nth(0)).toHaveAttribute('id', 'sec-head-1');
    await expect(rows.nth(1)).toHaveAttribute('id', 'gap-12');

    // So does a link to one.
    await page.goto('/hadith/muslim?n=2');
    await expect(page.locator('#gap-1')).toBeInViewport();
  });

  test('opens the explanation of a hadith, with its source and version', async ({ page }) => {
    await page.goto('/hadith/riyad');
    const first = page.locator('.hadith-card').first();
    await expect(first).toContainText('إنما الأعمال بالنيات', { timeout: 20_000 });
    await first.getByRole('button', { name: 'شرح الحديث' }).click();
    const sheet = page.getByRole('dialog', { name: 'شرح الحديث' });
    await expect(sheet.getByRole('heading', { name: 'الشرح' })).toBeVisible({ timeout: 20_000 });
    await expect(sheet).toContainText('الدرجة');
    await expect(sheet).toContainText(/الإصدار \d+\.\d+\.\d+/);
    await expect(sheet.getByRole('link', { name: 'HadeethEnc.com' })).toHaveAttribute('href', /^https:\/\/hadeethenc\.com\//);
    await page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();
  });
});

test.describe('السيرة وقصص الأنبياء', () => {
  test('reads a story with its ayat linked to the tafsir, then continues from it', async ({ page }) => {
    await page.goto('/seerah');
    await expect(page.locator('.sr-chapter')).toHaveCount(25, { timeout: 20_000 });
    await page.locator('.sr-chapter', { hasText: 'هود عليه السلام' }).click();
    await expect(page).toHaveURL(/\/seerah\/qisas\/4$/);
    await expect(page.getByRole('heading', { level: 1, name: 'هود عليه السلام' })).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('.sr-verse-text').first()).toBeVisible();
    await expect(page.getByRole('link', { name: 'تفسير الفجر: ٦–٧' }).first()).toHaveAttribute('href', '/tafsir/89?a=6');
    await expect(page.locator('.sr-pager-link.is-next')).toContainText('صالح عليه السلام');

    await page.getByRole('navigation', { name: 'مسار الصفحة' }).getByRole('link', { name: 'قصص الأنبياء' }).click();
    await expect(page.getByRole('link', { name: /أكمل: هود عليه السلام/ })).toBeVisible();
  });

  test('searches the seerah and opens the place found', async ({ page }) => {
    await page.goto('/seerah');
    await page.getByRole('tab', { name: 'السيرة النبوية' }).click();
    await expect(page).toHaveURL(/\/seerah\/fusul$/);
    await expect(page.locator('.sr-chapter')).toHaveCount(76, { timeout: 20_000 });
    await page.getByRole('searchbox').fill('بدر');
    await expect(page.locator('.sr-count')).toContainText('«بدر»', { timeout: 30_000 });
    await page.locator('.sr-hit').first().click();
    await expect(page).toHaveURL(/\/seerah\/fusul\/\d+\?p=\d+&q=/);
    await expect(page.locator('.sr-text mark').first()).toBeInViewport({ timeout: 20_000 });
  });
});

test.describe('شجرات النسب', () => {
  test('opens the prophets tree from the seerah and a prophet’s story from the tree', async ({ page }) => {
    await page.goto('/seerah');
    await page.getByRole('link', { name: /^شجرة الأنبياء/ }).click();
    await expect(page).toHaveURL(/\/seerah\/tree$/);
    await expect(page.getByRole('heading', { level: 1, name: 'شجرة الأنبياء' })).toBeVisible();
    const tree = page.getByRole('list', { name: 'شجرة الأنبياء' });
    await expect(tree.locator('.tr-card.is-prophet')).toHaveCount(24); // 25 named in the Quran; ذو الكفل has no lineage
    await expect(page.getByRole('heading', { name: 'لم تذكر المصادر نسبه' })).toBeVisible();

    await tree.getByRole('link', { name: 'قصة نوح عليه السلام' }).click();
    await expect(page).toHaveURL(/\/seerah\/qisas\/3$/);
    await expect(page.getByRole('heading', { level: 1, name: 'نوح عليه السلام' })).toBeVisible({ timeout: 20_000 });
  });

  test('shows a link’s sources, the views where they disagree, and the passage in the book', async ({ page }) => {
    await page.goto('/seerah/tree');
    const sources = page.getByRole('button', { name: 'مصادر هود' });
    await expect(sources).toHaveAttribute('aria-expanded', 'false');
    await sources.click();
    await expect(sources).toHaveAttribute('aria-expanded', 'true');
    const panel = page.locator(`#${await sources.getAttribute('aria-controls')}`);
    await expect(panel).toContainText('مختلف فيه');
    await expect(panel.locator('.tr-quote').first()).toContainText('هود بن شالخ');
    await expect(panel).toContainText('البداية والنهاية، ج١');
    const read = panel.getByRole('link', { name: 'اقرأ الموضع' });
    await expect(read).toHaveAttribute('href', /^\/seerah\/qisas\/4\?p=\d+$/);
    await read.click();
    await expect(page).toHaveURL(/\/seerah\/qisas\/4\?p=\d+$/);

    // The fathers between Idris and Nuh fold into one line, opened on demand.
    await page.goto('/seerah/tree');
    const nuh = page.locator('.tr-card', { has: page.getByRole('link', { name: 'قصة نوح عليه السلام' }) });
    const between = nuh.getByRole('button', { name: /بينهما أبوان/ });
    await between.click();
    await expect(page.locator(`#${await between.getAttribute('aria-controls')}`)).toContainText('متوشلخ');
  });

  test('the nasab stops at ʿAdnan, marked disputed beyond, and folds by keyboard', async ({ page }) => {
    await page.goto('/seerah/tree');
    await page.getByRole('tab', { name: 'نسب النبي ﷺ' }).click();
    await expect(page).toHaveURL(/\/seerah\/tree\/nasab$/);
    const tree = page.getByRole('list', { name: 'نسب النبي ﷺ' });
    const adnan = tree.locator('.tr-card', { hasText: 'عدنان' }).first();
    await expect(adnan).toContainText('مختلف فيه');
    await expect(adnan).toContainText('بينهما أجيال');
    await expect(tree.locator('li.is-disputed > .tr-card', { hasText: 'عدنان' })).toHaveCount(1);

    // «أعمامه» starts folded: Enter opens it, Space folds it again.
    const uncles = page.getByRole('button', { name: 'ما تحت أعمامه' });
    await expect(uncles).toHaveAttribute('aria-expanded', 'false');
    await expect(tree.getByText('حمزة', { exact: true })).toBeHidden();
    await uncles.focus();
    await page.keyboard.press('Enter');
    await expect(uncles).toHaveAttribute('aria-expanded', 'true');
    await expect(tree.getByText('حمزة', { exact: true })).toBeVisible();
    await page.keyboard.press('Space');
    await expect(uncles).toHaveAttribute('aria-expanded', 'false');
    await expect(tree.getByText('حمزة', { exact: true })).toBeHidden();
    await expect(page.locator('.tr-credits')).toContainText('صحيح البخاري');
  });

  test('fits a 360px phone with everything open', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    for (const path of ['/seerah/tree', '/seerah/tree/nasab']) {
      await page.goto(path);
      await page.getByRole('button', { name: 'إظهار الكل' }).click();
      const vias = await page.evaluate(() => {
        const all = document.querySelectorAll<HTMLElement>('.tr-via-btn');
        all.forEach((b) => b.click());
        return all.length;
      });
      await expect(page.locator('.tr-via:not([hidden])')).toHaveCount(vias);
      const width = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
      expect(width[0], path).toBeLessThanOrEqual(width[1]);
      for (const card of await page.locator('.tr-card').all()) {
        const box = (await card.boundingBox())!;
        expect(box.x, path).toBeGreaterThanOrEqual(0);
        expect(box.width, path).toBeGreaterThan(150);
      }
    }
  });
});

test.describe('سير الصحابة', () => {
  test.beforeEach(async ({ page }) => {
    // Only the embed address is checked: keep YouTube itself out of the test.
    await page.context().route(/youtube-nocookie\.com|youtube\.com|ytimg\.com/, (r) => r.abort());
  });

  test('lists the companions by class, reads one with its ayat, poetry and videos, then continues from it', async ({ page }) => {
    await page.goto('/sahaba');
    await expect(page.locator('.sh-entry')).toHaveCount(156, { timeout: 20_000 });
    await expect(page.getByRole('heading', { level: 2, name: /^الصحابيات/ })).toBeVisible();
    await page.locator('.sh-entry', { hasText: 'زيد بن حارثة' }).click();
    await expect(page).toHaveURL(/\/sahaba\/13$/);
    await expect(page.getByRole('heading', { level: 1, name: 'زيد بن حارثة' })).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('.page-kicker')).toContainText('الطبقة الأولى');
    await expect(page.getByRole('link', { name: 'تفسير الأحزاب: ٤٠' }).first()).toHaveAttribute('href', '/tafsir/33?a=40');
    await expect(page.locator('.sh-bayt').first()).toBeVisible();
    await expect(page.locator('.sr-pager-link.is-next')).toContainText('سالم مولى أبي حذيفة');

    await page.locator('.sh-vid').first().click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.locator('iframe')).toHaveAttribute('src', /^https:\/\/www\.youtube-nocookie\.com\/embed\/[\w-]{11}\?/);
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();

    await page.getByRole('navigation', { name: 'مسار الصفحة' }).getByRole('link', { name: 'سير الصحابة' }).click();
    await expect(page.getByRole('link', { name: /أكمل: زيد بن حارثة/ })).toBeVisible();
  });

  test('finds a companion by name and a word in the text', async ({ page }) => {
    await page.goto('/sahaba');
    await page.getByRole('searchbox', { name: 'البحث في سير الصحابة' }).fill('بلال');
    await expect(page.getByRole('region', { name: 'في الأسماء' }).locator('.sh-entry')).toContainText(['بلال بن رباح']);
    await expect(page.locator('.sr-count')).toContainText('«بلال»', { timeout: 30_000 });
    await page.locator('.sr-hit').first().click();
    await expect(page).toHaveURL(/\/sahaba\/\d+\?p=\d+&q=/);
    await expect(page.locator('.sr-text mark').first()).toBeInViewport({ timeout: 20_000 });
  });

  test('plays a lesson from the videos tab and links it to the text', async ({ page }) => {
    await page.goto('/sahaba');
    await page.getByRole('tab', { name: 'الدروس المرئية' }).click();
    await expect(page).toHaveURL(/\/sahaba\/videos$/);
    const series = page.locator('.sh-series').first();
    await series.locator('summary').click();
    await series.locator('.sh-ep').nth(1).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.locator('iframe')).toHaveAttribute('src', /^https:\/\/www\.youtube-nocookie\.com\/embed\/[\w-]{11}\?/);
    await page.keyboard.press('Escape');
    await series.locator('.sh-ep-text').first().click();
    await expect(page).toHaveURL(/\/sahaba\/\d+$/);
    await expect(page.locator('#videos')).toBeAttached({ timeout: 20_000 });
  });
});

test.describe('تعلّم القرآن', () => {
  test.beforeEach(async ({ page }) => {
    // Only the embed address is checked: keep YouTube itself out of the test.
    await page.route(/youtube-nocookie\.com|ytimg\.com/, (r) => r.abort());
  });

  test('opens a course, plays the first lesson and remembers where to continue', async ({ page }) => {
    await page.goto('/learn');
    await page.getByRole('tab', { name: 'المتون' }).click();
    await expect(page.locator('.learn-matn')).toHaveCount(5);
    await page.getByRole('tab', { name: 'تجويد رواية حفص' }).click();
    await page.locator('a.learn-card[href="/learn/jazariyya-swaid"]').click();
    await expect(page).toHaveURL(/\/learn\/jazariyya-swaid$/);

    await page.getByRole('button', { name: 'ابدأ الدرس الأول' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.locator('iframe')).toHaveAttribute('src', /^https:\/\/www\.youtube-nocookie\.com\/embed\/[\w-]{11}\?/);
    await expect(dialog).toContainText('الدرس ١ من');
    await dialog.getByRole('button', { name: 'الدرس التالي' }).click();
    await expect(dialog).toContainText('الدرس ٢ من');
    await page.keyboard.press('Escape');

    await expect(page.getByRole('button', { name: 'تابع: الدرس ٣' })).toBeVisible();
    await expect(page.locator('.learn-lesson.seen')).toHaveCount(2);
    await page.reload();
    await expect(page.getByRole('button', { name: 'تابع: الدرس ٣' })).toBeVisible();
  });

  test('lists the short tajweed course with clean lesson labels', async ({ page }) => {
    await page.goto('/learn');
    await page.locator('a.learn-card[href="/learn/tajweed-hamed"]').click();
    await expect(page).toHaveURL(/\/learn\/tajweed-hamed$/);
    await expect(page.locator('.learn-lesson')).toHaveCount(6);
    await expect(page.locator('.learn-lesson-label').first()).toHaveText('الدرس الأول');
    await page.getByRole('button', { name: 'ابدأ الدرس الأول' }).click();
    await expect(page.getByRole('dialog').locator('iframe')).toHaveAttribute('src', /^https:\/\/www\.youtube-nocookie\.com\/embed\/[\w-]{11}\?/);
  });
});

test.describe('تلاواتي', () => {
  const MINSHAWI = 'https://cdn.mp3quran.net/audio/muhammad-minshawi/r1/';

  test.beforeEach(async ({ page }) => {
    // The test checks the lists, not the sound: keep the recordings out of it.
    await page.route(/\.mp3(\?|$)/, (r) => r.abort());
    await page.addInitScript((server) => {
      if (sessionStorage.getItem('seeded')) return;
      sessionStorage.setItem('seeded', '1');
      const entry = (surah: number) => ({
        url: `${server}${String(surah).padStart(3, '0')}.mp3`,
        title: 'x',
        size: 1_000_000,
        at: 1,
        rec: 112,
        surah,
        name: 'محمد صديق المنشاوي',
        style: 'حفص عن عاصم - مرتل',
      });
      localStorage.setItem('taratil:downloads', JSON.stringify([entry(1), entry(18)]));
    }, MINSHAWI);
  });

  test('plays all downloads as one list, and builds a playlist from the surah list', async ({ page }) => {
    await page.goto('/listen/mine');
    await expect(page.locator('.mine-row', { hasText: 'المنشاوي' })).toContainText('سورتان');
    await page.getByRole('button', { name: 'شغّل الكل' }).click();
    await expect
      .poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('taratil:player:queue') ?? 'null')))
      .toMatchObject({ title: 'كل المحمّل', index: 0, items: [{ rec: 112, surah: 1 }, { rec: 112, surah: 18 }] });

    await page.getByRole('link', { name: 'القرّاء والسور' }).click();
    await page.getByRole('button', { name: 'أضف سورة الكهف إلى قائمة' }).click();
    const sheet = page.getByRole('dialog');
    await sheet.getByLabel('اسم القائمة الجديدة').fill('ليلة الجمعة');
    await sheet.getByRole('button', { name: 'قائمة جديدة' }).click();
    await expect(page.getByText('أُنشئت قائمة «ليلة الجمعة»')).toBeVisible();

    await page.getByRole('link', { name: /تلاواتي/ }).click();
    await page.locator('.mine-row-main', { hasText: 'ليلة الجمعة' }).click();
    await expect(page.getByRole('dialog').locator('.mine-item')).toHaveCount(1);
    await expect(page.getByRole('dialog')).toContainText('سورة الكهف');
  });

  test('offline, a surah that was not downloaded does not try to play', async ({ page, context }) => {
    await page.goto('/listen');
    await expect(page.getByRole('button', { name: 'أضف سورة البقرة إلى قائمة' })).toBeVisible({ timeout: 20_000 });
    await context.setOffline(true);
    await page.getByRole('button', { name: 'تشغيل سورة البقرة' }).click();
    await expect(page.getByText(/غير محمّلة، والجهاز غير متصل بالإنترنت/)).toBeVisible();
    await context.setOffline(false);
  });
});

test.describe('تحميل عدة سور', () => {
  // The recordings are stood in for by small files (the worker is kept out so the page's routes see them).
  test.use({ serviceWorkers: 'block' });
  const SIZE = 2048;
  const fake = (delay = 0) => async (route: import('@playwright/test').Route) => {
    if (delay) await new Promise((r) => setTimeout(r, delay));
    await route
      .fulfill({
        status: 200,
        headers: { 'content-type': 'audio/mpeg', 'content-length': String(SIZE), 'access-control-allow-origin': '*' },
        body: Buffer.alloc(SIZE),
      })
      .catch(() => {}); // stopped meanwhile
  };

  test('the whole mushaf shows its size first; chosen surahs download together', async ({ page }) => {
    await page.route(/\.mp3(\?|$)/, fake());
    await page.goto('/listen');
    await page.getByRole('button', { name: 'حمّل المصحف كاملًا' }).click({ timeout: 20_000 });
    const whole = page.getByRole('dialog', { name: 'تحميل المصحف كاملًا' });
    await expect(whole.locator('.bulk-facts')).toContainText('١١٤ سورة');
    // 114 files of 2 KB each.
    await expect(whole.locator('.bulk-facts')).toContainText('٢٢٨ ك.ب', { timeout: 20_000 });
    await expect(whole.getByText(/جارٍ الحساب/)).toHaveCount(0);
    await whole.getByRole('button', { name: 'إلغاء' }).click();

    await page.getByRole('button', { name: 'حدّد سورًا لتحميلها' }).click();
    await page.getByRole('checkbox', { name: /سورة الفلق/ }).click();
    await page.getByRole('checkbox', { name: /سورة الناس/ }).click();
    await expect(page.locator('.sel-count')).toHaveText('المحدد: سورتان');
    await page.getByRole('button', { name: 'حمّل المحدد' }).click();
    const chosen = page.getByRole('dialog', { name: 'تحميل السور المحددة' });
    await expect(chosen.locator('.bulk-facts')).toContainText('سورتان');
    await chosen.getByRole('button', { name: 'ابدأ التحميل' }).click();
    await expect(page.getByText(/تم تحميل سورتين بصوت/)).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('.sel-bar')).toHaveCount(0);

    await page.getByRole('tab', { name: 'المحمّلة' }).click();
    await expect(page.locator('.surah-card .surah-name')).toHaveText(['سورة الفلق', 'سورة الناس']);
    // Chosen again, they are not offered: they are downloaded.
    await page.getByRole('button', { name: 'حدّد سورًا لتحميلها' }).click();
    await expect(page.getByRole('checkbox', { name: /سورة الناس/ })).toBeDisabled();
  });

  test('a running download can be stopped, and says where it stopped', async ({ page }) => {
    await page.route(/\.mp3(\?|$)/, async (route) => (route.request().method() === 'HEAD' ? fake()(route) : fake(1500)(route)));
    await page.goto('/listen');
    await page.getByRole('button', { name: 'حمّل المصحف كاملًا' }).click({ timeout: 20_000 });
    await page.getByRole('dialog').getByRole('button', { name: 'ابدأ التحميل' }).click();
    const bar = page.locator('.batch-bar');
    await expect(bar).toContainText('يحمّل المصحف كاملًا بصوت');
    await expect(bar).toContainText('الآن سورة الفاتحة');
    await bar.getByRole('button', { name: 'إيقاف' }).click();
    await expect(page.getByText(/أُوقف التحميل بعد/)).toBeVisible();
    await expect(bar).toHaveCount(0);
  });
});

test.describe('طبعة المصحف', () => {
  test('reads the 1405 print in its own font and pages, and an ayah link lands on its page there', async ({ page }) => {
    // 5:77 is on page 120 of the 1421 print and opens page 121 in the 1405 one.
    // Each page sets its own page font; a spread shows two pages.
    const pageIn = (family: string) => page.locator(`.mp-lines[style*="font-family: ${family},"] .ln-a`).first();
    await page.goto('/mushaf/120?k=5:77');
    await expect(pageIn('qcf-p120')).toBeVisible({ timeout: 30_000 });

    await page.getByRole('button', { name: 'إعدادات القراءة' }).click();
    const sheet = page.getByRole('dialog', { name: 'إعدادات القراءة' });
    const tajweed = sheet.getByRole('checkbox', { name: /^ألوان التجويد/ });
    await expect(tajweed).toBeVisible();
    await sheet.getByRole('tab', { name: 'طبعة ١٤٠٥هـ' }).click();
    await expect(tajweed).toBeHidden();
    await page.keyboard.press('Escape');

    await expect(pageIn('qcf1-p120')).toBeVisible({ timeout: 30_000 });
    await page.goto('/mushaf/120?k=5:77');
    await expect(page).toHaveURL(/\/mushaf\/121$/);
    await expect(pageIn('qcf1-p121')).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('.mushaf-title')).toContainText('المائدة');
  });
});

test.describe('معاني الكلمات', () => {
  test('a tapped word in the mushaf shows its meaning, marked in the ayah', async ({ page }) => {
    await page.goto('/mushaf/582');
    const pg = page.locator('.mp-page[data-page="582"]');
    await expect(pg).toHaveClass(/ready/, { timeout: 30_000 });
    // The page's ayat are listed in order for screen readers: the index of 78:25 is its data-v.
    const vi = await pg.locator('.mp-ayat li').evaluateAll((lis) => lis.findIndex((li) => li.textContent!.trim().endsWith('﴿٢٥﴾')));
    expect(vi).toBeGreaterThanOrEqual(0);
    // «وَغَسَّاقٗا», the ayah's last word.
    await pg.locator(`.mp-lines [data-v="${vi}"][data-w="-1"]`).click();
    const sheet = page.getByRole('dialog', { name: /سورة النبأ، الآية ٢٥/ });
    await expect(sheet.locator('.gh-hit')).toContainText('صديد أهل النار', { timeout: 15_000 });
    // The tapped word, letters only (the order of a letter's marks may differ between texts).
    const letters = (t: string | null) => (t ?? '').replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '');
    expect(letters(await sheet.locator('.gh-hit .gh-word').textContent())).toBe('وغساقا');
    expect(letters(await sheet.locator('.gh-mark').textContent())).toBe('وغساقا');
    await expect(sheet.getByRole('link', { name: 'الموسوعة القرآنية' })).toHaveAttribute('href', 'https://quranpedia.net');
  });

  test('a word only Ibn Qutayba explains shows his meaning, under his book\'s name', async ({ page }) => {
    await page.goto('/mushaf/529');
    const pg = page.locator('.mp-page[data-page="529"]');
    await expect(pg).toHaveClass(/ready/, { timeout: 30_000 });
    const vi = await pg.locator('.mp-ayat li').evaluateAll((lis) => lis.findIndex((li) => li.textContent!.trim().endsWith('﴿١٦﴾')));
    expect(vi).toBeGreaterThanOrEqual(0);
    // «وَنُذُرِ», the last word of 54:16, in the refrain «فكيف كان عذابي ونذر».
    await pg.locator(`.mp-lines [data-v="${vi}"][data-w="-1"]`).click();
    const sheet = page.getByRole('dialog', { name: /سورة القمر، الآية ١٦/ });
    const hit = sheet.locator('.gh-hit');
    await expect(hit).toContainText('جمع نذير', { timeout: 15_000 });
    await expect(hit.locator('.gh-book')).toHaveText('غريب ابن قتيبة');
    // Its text, at a pinned commit.
    await expect(sheet.getByRole('link', { name: 'OpenITI' })).toHaveAttribute('href', /^https:\/\/github\.com\/OpenITI\/0300AH\/blob\/[0-9a-f]{40}\//);
  });

  test('search finds a word\'s meaning, and its link opens the tafsir with the meanings open', async ({ page }) => {
    await page.goto('/search?q=' + encodeURIComponent('غساق'));
    const section = page.getByRole('region', { name: 'معاني الكلمات' });
    await expect(section.locator('.gh-res').first()).toBeVisible({ timeout: 20_000 });
    await section.getByRole('link', { name: /سورة النبأ الآية ٢٥/ }).click();
    await expect(page).toHaveURL(/\/tafsir\/78\?a=25/);
    const meanings = page.locator('#ayah-25 details.tf-gharib');
    await expect(meanings).toHaveAttribute('open', '');
    await expect(meanings).toContainText('صديد أهل النار');
    // The other ayat keep theirs closed.
    await expect(page.locator('details.tf-gharib:not([open])').first()).toBeAttached();
  });
});

test.describe('review fixes (December 2026)', () => {
  test('a wrong surah or azkar address is «not found», and each page names the tab', async ({ page }) => {
    await page.goto('/tafsir/115');
    await expect(page.getByText('الصفحة غير موجودة')).toBeVisible();
    await expect(page).toHaveTitle('الصفحة غير موجودة — تراتيل');
    await page.goto('/azkar/foo');
    await expect(page.getByText('الصفحة غير موجودة')).toBeVisible();
    await page.goto('/tafsir/2');
    await expect(page).toHaveTitle('تفسير سورة البقرة — تراتيل');
    await page.goto('/qibla');
    await expect(page).toHaveTitle('اتجاه القبلة — تراتيل');
  });

  test('the Hafs page carries its real text for screen readers and the keyboard', async ({ page }) => {
    await page.goto('/mushaf/50');
    const pg = page.locator('.mp-page[data-page="50"]');
    await expect(pg).toHaveClass(/ready/, { timeout: 20_000 });
    await expect(pg.locator('.ln-a').first()).toHaveAttribute('aria-hidden', 'true');
    const first = pg.locator('.mp-ayat button').first();
    await expect(first).toContainText('الٓمٓ');
    await first.focus();
    await expect(pg.locator('.w.sel').first()).toBeVisible();
    await first.press('Enter');
    await expect(page.getByRole('dialog')).toContainText('سورة آل عمران');
  });

  test('a page whose font cannot load offers to try again', async ({ page }) => {
    await page.route(/qurancdn|quran\.foundation/, (r) => r.abort());
    await page.goto('/mushaf/77');
    const retry = page.locator('.mp-page[data-page="77"]').getByRole('button', { name: 'إعادة المحاولة' });
    await expect(retry).toBeVisible({ timeout: 20_000 });
    await page.unroute(/qurancdn|quran\.foundation/);
    await retry.click();
    await expect(page.locator('.mp-page[data-page="77"]')).toHaveClass(/ready/, { timeout: 20_000 });
  });

  test('a tajweed colour explains its rule', async ({ page }) => {
    await page.goto('/mushaf/50');
    await page.getByRole('button', { name: 'إعدادات القراءة' }).click();
    await page.getByRole('checkbox', { name: /ألوان التجويد/ }).check();
    await page.getByRole('button', { name: 'قلقلة' }).click();
    await expect(page.locator('.tj-about')).toContainText('قُطْبُ جَدٍ');
  });

  test('the reciter filter chip stays on screen beside the search', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto('/listen');
    await page.locator('.reciter-card').click();
    const chip = page.locator('.picker-tools .chip');
    await expect(chip).toBeVisible();
    const box = (await chip.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(360);
  });

  test('the streak sits beside the greeting without covering it', async ({ page }) => {
    await page.addInitScript(() => {
      const d = new Date();
      const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      localStorage.setItem('taratil:log', JSON.stringify({ [k]: { pages: [1], azkar: [], listen: 0 } }));
    });
    await page.setViewportSize({ width: 375, height: 800 });
    await page.goto('/');
    const pill = page.locator('.streak-pill');
    await expect(pill).toBeVisible();
    const p = (await pill.boundingBox())!;
    const g = (await page.locator('.hero-greet').boundingBox())!;
    expect(p.x + p.width <= g.x || g.x + g.width <= p.x).toBe(true);
  });

  test('the radio tabs show the live stations only under «مميزة»', async ({ page }) => {
    await page.goto('/radio');
    await expect(page.locator('.rd-live-grid')).toBeVisible();
    await page.getByRole('tab', { name: 'التفسير' }).click();
    await expect(page.locator('.rd-live-grid')).toHaveCount(0);
  });

  test('a streak of nothing invites a start instead of showing «٠ يوم»', async ({ page }) => {
    await page.goto('/werd');
    const streaks = page.locator('.werd-streaks');
    await expect(streaks).toContainText('ابدأ اليوم');
    await expect(streaks).not.toContainText('٠');
  });

  test('the mushaf tab names the page in the address, and a phone shows the whole juz and hizb line', async ({ page }, info) => {
    await page.goto('/mushaf/50');
    await expect(page).toHaveTitle('سورة آل عمران، صفحة ٥٠ — تراتيل');
    if (info.project.name !== 'mobile') return;
    await page.goto('/mushaf/530');
    const meta = page.locator('.mushaf-meta');
    await expect(meta).toContainText('الجزء ٢٧، الحزب');
    expect(await meta.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  });

  test('the 404 and the mushaf each have one main heading for screen readers', async ({ page }) => {
    await page.goto('/nope');
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('h1')).toHaveText('الصفحة غير موجودة');
    await page.goto('/mushaf/50');
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('h1')).toHaveText('سورة آل عمران، صفحة ٥٠');
  });

  test('the home page heading names the app, not the date', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('h1')).toHaveText('تراتيل');
    await expect(page.locator('.hero-date')).toBeVisible();
  });
});
