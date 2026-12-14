import '@fontsource-variable/readex-pro/wght.css';
import '@fontsource-variable/reem-kufi/wght.css';
// Aref Ruqaa (the wordmark) is declared in index.html so the launch screen can use it.
import '@fontsource/amiri/arabic-400.css';
import '@fontsource/amiri/arabic-700.css';
import './styles/tokens.css';
import './styles/base.css';
import './styles/layout.css';
import './styles/components.css';
import './styles/art.css';

import { render } from 'preact';
import { App } from './app';
import { startPrayerNight } from './features/prayer/night';
import { initAchievements } from './features/werd/achievements';
import { updateReady } from './layout/UpdateBanner';
import './state/prefs';

// #app holds the page's text for search engines (scripts/build-seo.mjs); the app takes its place.
const root = document.getElementById('app')!;
root.textContent = '';
render(<App />, root);

// Let the launch screen (index.html) know the app is on screen.
(window as Window & { taratilReady?: () => void }).taratilReady?.();

initAchievements();
startPrayerNight();

// Push notifications: keep the server in step with the settings (e.g. a new city).
if (localStorage.getItem('taratil:notify')?.includes('"on":true')) {
  void import('./features/notify/push').then((m) => m.startPushSync());
}

// Linked to other devices: sync now and whenever the app comes back.
const syncLink = localStorage.getItem('taratil:sync');
if (syncLink && syncLink !== 'null') {
  void import('./features/sync/sync').then((m) => m.startSync());
}

// In-app prayer reminders (browsers without push) run app-wide once turned on.
if (localStorage.getItem('taratil:prayer:settings')?.includes('"notify":true')) {
  void import('./features/prayer/reminders').then((m) => m.startPrayerReminders());
}

if ('serviceWorker' in navigator) {
  // The service worker asks us to open a screen (e.g. a tapped prayer reminder).
  navigator.serviceWorker.addEventListener('message', (e: MessageEvent) => {
    if (e.data?.type === 'NAVIGATE' && typeof e.data.url === 'string' && e.data.url.startsWith('/')) {
      history.pushState(null, '', e.data.url);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  });
}

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  void import('workbox-window').then(({ Workbox }) => {
    const wb = new Workbox('/sw.js');
    wb.addEventListener('waiting', () => {
      updateReady.value = () => {
        wb.addEventListener('controlling', () => location.reload());
        wb.messageSkipWaiting();
      };
    });
    void wb.register();
  });
}
