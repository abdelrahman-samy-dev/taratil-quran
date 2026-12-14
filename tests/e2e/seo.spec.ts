import { expect, test } from '@playwright/test';

/**
 * scripts/build-seo.mjs writes one HTML file per address. A search engine reads that file
 * before (or without) running the app, so its title and canonical address must be the
 * ones the app shows once it runs. (`vite preview` finds a page's folder only with a
 * trailing slash; Vercel is told the folder in vercel.json.)
 */
const SITE = 'https://taratil-quran.vercel.app';
const SAMPLE = ['/', '/tafsir/2', '/mushaf/50', '/listen', '/hadith/riyad', '/azkar/hisn/1', '/seerah/fusul/3', '/sahaba/2', '/learn/tajweed-hamed', '/radio'];

const file = (path: string) => (path === '/' ? '/' : `${path}/`);
const decode = (s: string) => s.replace(/&quot;/g, '"').replace(/&amp;/g, '&');

test.describe('صفحات محركات البحث', () => {
  test('each address has its own title, description, canonical address and text before the app runs', async ({ request }) => {
    for (const path of SAMPLE) {
      const html = await (await request.get(file(path))).text();
      const url = path === '/' ? `${SITE}/` : SITE + path;
      expect(html, path).toContain(`<link rel="canonical" href="${url}" />`);
      expect(html, path).toContain(`<meta property="og:url" content="${url}" />`);
      expect(html.match(/<meta name="description" content="([^"]{40,})"/), path).not.toBeNull();
      expect(html, path).toMatch(/<div id="app"><div class="seo-page">.*<h1>/s);
      expect(html, path).toContain('<meta name="google-site-verification" content="PU9mBj_DRKsR4h5HcqbLBEqFPOir-3g7WkWePM1kMeM" />');
      for (const m of html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)) {
        const data = JSON.parse(m[1]);
        expect(['WebSite', 'BreadcrumbList'], path).toContain(data['@type']);
      }
    }
  });

  test('the app shows the same title and canonical address, and only its own content', async ({ page, request }, info) => {
    test.skip(info.project.name !== 'desktop', 'once is enough');
    for (const path of SAMPLE) {
      const html = await (await request.get(file(path))).text();
      const title = decode(html.match(/<title>([^<]*)<\/title>/)![1]);
      await page.goto(path);
      await expect(page, path).toHaveTitle(title);
      await expect(page.locator('link[rel="canonical"]'), path).toHaveAttribute('href', path === '/' ? `${SITE}/` : SITE + path);
      await expect(page.locator('.seo-page'), path).toHaveCount(0);
      await expect(page.locator('h1'), path).toHaveCount(1);
    }
  });

  test('a wrong detail in a known section asks not to be indexed', async ({ page }) => {
    await page.goto('/tafsir/115');
    await expect(page.locator('h1')).toHaveText('الصفحة غير موجودة');
    await expect(page.locator('meta[name="robots"][content="noindex"]')).toHaveCount(1);
    await page.getByRole('link', { name: 'العودة للرئيسية' }).click();
    await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
  });

  test('the sitemap lists every page, from the first mushaf page to the last companion', async ({ request }) => {
    const xml = await (await request.get('/sitemap.xml')).text();
    const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    expect(urls.length).toBeGreaterThan(1100);
    for (const p of ['/', '/mushaf/1', '/mushaf/604', '/tafsir/114', '/azkar/hisn/1', '/hadith/riyad', '/seerah/qisas/1', '/sahaba/2']) {
      expect(urls).toContain(p === '/' ? `${SITE}/` : SITE + p);
    }
    expect(urls).not.toContain(`${SITE}/mushaf`);
    expect(urls).not.toContain(`${SITE}/settings`);
    expect(new Set(urls).size).toBe(urls.length);
  });
});
