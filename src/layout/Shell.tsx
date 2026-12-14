import type { ComponentChildren } from 'preact';
import { useEffect } from 'preact/hooks';
import { useSignal } from '@preact/signals';
import { useLocation } from 'preact-iso';
import { track } from '../audio/player';
import { pageTitle, titleFor } from '../lib/title';
import { Icon } from '../ui/Icon';
import { Brand } from '../ui/Logo';
import { navigateAfterSheets, Sheet } from '../ui/Sheet';
import { Toaster } from '../ui/toast';
import { FullPlayer } from './FullPlayer';
import { MiniPlayer } from './MiniPlayer';
import { NAV, NAV_GROUPS, isActive } from './nav';
import { UpdateBanner } from './UpdateBanner';

export function Shell({ children }: { children: ComponentChildren }) {
  const { path, route } = useLocation();
  const moreOpen = useSignal(false);
  const scrolled = useSignal(false);
  const immersive = path.startsWith('/mushaf');

  const section = path.split('/')[1] ?? '';
  useEffect(() => {
    moreOpen.value = false;
  }, [path]);
  useEffect(() => {
    // New section: start at the top and move focus for screen readers. Sub-routes
    // (e.g. azkar tabs) keep focus where it is.
    window.scrollTo(0, 0);
    document.getElementById('main')?.focus({ preventScroll: true });
  }, [section]);
  useEffect(() => {
    let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        scrolled.value = window.scrollY > 4;
      });
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // The tab's title: the page's own when it set one, else its section's (none on the home page).
  const sectionItem = path === '/' ? undefined : NAV.find((n) => n.path !== '/' && isActive(n.path, path));
  const sectionLabel = sectionItem ? (sectionItem.title ?? sectionItem.label) : null;
  const title = titleFor(pageTitle.value ?? sectionLabel);
  useEffect(() => {
    document.title = title;
  }, [title]);
  useEffect(() => {
    // Each address is its own page for search engines. Its own HTML file already names
    // it (scripts/build-seo.mjs); the personal pages and 404.html have none, so add one.
    let canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.rel = 'canonical';
      document.head.appendChild(canonical);
    }
    canonical.href = `https://taratil-quran.vercel.app${path}`;
  }, [path]);

  const primary = NAV.filter((n) => n.primary);
  const secondary = NAV.filter((n) => !n.primary);
  const moreActive = secondary.some((n) => isActive(n.path, path));

  return (
    <div class={`app${track.value ? ' has-player' : ''}${immersive ? ' immersive' : ''}${scrolled.value ? ' is-scrolled' : ''}`}>
      <a class="skip-link" href="#main">
        تخطَّ إلى المحتوى
      </a>

      <aside class="sidebar" aria-label="التنقل الرئيسي">
        <Brand size={40} />
        <nav class="side-nav">
          {NAV_GROUPS.map((g) => (
            <div class="side-group" key={g.id}>
              <p class="side-group-label">{g.label}</p>
              {NAV.filter((n) => n.group === g.id).map((n) => {
                const on = isActive(n.path, path);
                return (
                  <a key={n.path} href={n.path} class={`side-link${on ? ' active' : ''}`} aria-current={on ? 'page' : undefined}>
                    <span class="side-icon">
                      <Icon name={n.icon} size={19} />
                    </span>
                    <span>{n.label}</span>
                  </a>
                );
              })}
            </div>
          ))}
        </nav>
        <p class="side-note">
          <span class="hand">صدقة جارية</span>
          <span>عن جميع المسلمين، مجاني بلا إعلانات</span>
        </p>
      </aside>

      <header class="topbar">
        <Brand size={32} />
        <div class="topbar-actions">
          <a href="/search" class="icon-btn" aria-label="البحث في القرآن">
            <Icon name="search" size={21} />
          </a>
          <a href="/settings" class="icon-btn" aria-label="الإعدادات">
            <Icon name="settings" size={21} />
          </a>
        </div>
      </header>

      <main id="main" class="main" tabIndex={-1}>
        <UpdateBanner />
        {children}
      </main>

      <MiniPlayer />
      <FullPlayer />

      <nav class="bottombar" aria-label="التنقل">
        {primary.map((n) => {
          const on = isActive(n.path, path);
          return (
            <a key={n.path} href={n.path} class={`bottom-link${on ? ' active' : ''}`} aria-current={on ? 'page' : undefined}>
              <span class="bottom-icon">
                <Icon name={n.icon} size={22} />
              </span>
              <span>{n.short ?? n.label}</span>
            </a>
          );
        })}
        <button
          class={`bottom-link${moreActive || moreOpen.value ? ' active' : ''}`}
          onClick={() => (moreOpen.value = true)}
          aria-haspopup="dialog"
        >
          <span class="bottom-icon">
            <Icon name="grid" size={22} />
          </span>
          <span>المزيد</span>
        </button>
      </nav>

      <Sheet open={moreOpen.value} onClose={() => (moreOpen.value = false)} title="كل الأقسام">
        {NAV_GROUPS.map((g) => {
          const items = secondary.filter((n) => n.group === g.id);
          if (!items.length) return null;
          return (
            <section class="more-group" key={g.id}>
              <h3 class="more-group-label">{g.label}</h3>
              <div class="more-grid">
                {items.map((n) => (
                  <button
                    key={n.path}
                    class={`more-item${isActive(n.path, path) ? ' active' : ''}`}
                    onClick={() => {
                      moreOpen.value = false;
                      navigateAfterSheets(() => route(n.path));
                    }}
                  >
                    <span class="more-icon">
                      <Icon name={n.icon} size={22} />
                    </span>
                    <span class="more-text">
                      <strong>{n.short ?? n.label}</strong>
                      {n.blurb && <small>{n.blurb}</small>}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          );
        })}
      </Sheet>

      <Toaster />
    </div>
  );
}
