import { defineConfig } from 'vitest/config';
import preact from '@preact/preset-vite';
import { VitePWA } from 'vite-plugin-pwa';

// dist/404.html, one HTML file per address and the sitemap are written
// after this build by scripts/build-seo.mjs (see the build script in package.json).

export default defineConfig({
  plugins: [
    preact(),
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      // Same URL as the legacy worker so existing installs pick up the new one.
      injectRegister: false,
      registerType: 'prompt',
      manifest: false, // public/manifest.webmanifest is hand-written
      injectManifest: {
        globPatterns: [
          '**/*.{js,css,html,webmanifest}',
          'icons/icon.svg',
          'icons/favicon.svg',
          'favicon.ico',
          'icons/icon-192.png',
          'fonts/*.woff2',
          'assets/readex-pro-arabic-wght-*.woff2',
          'assets/readex-pro-latin-wght-*.woff2',
          'assets/reem-kufi-arabic-wght-*.woff2',
          'assets/amiri-arabic-*.woff2',
        ],
        globIgnores: ['data/**', '404.html'],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
      },
      devOptions: { enabled: false },
    }),
  ],
  // The push server (push/, `npm run dev` there) behind the same path as on Vercel.
  server: { proxy: { '/api/push': 'http://127.0.0.1:8787', '/api/sync': 'http://127.0.0.1:8787' } },
  preview: { proxy: { '/api/push': 'http://127.0.0.1:8787', '/api/sync': 'http://127.0.0.1:8787' } },
  build: {
    target: 'es2022',
    cssCodeSplit: true,
    modulePreload: { polyfill: false },
  },
  test: {
    environment: 'jsdom',
    include: ['tests/unit/**/*.test.{ts,tsx}'],
    exclude: ['tests/e2e/**', 'node_modules/**'],
  },
});
