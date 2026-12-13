import { defineConfig } from 'vitest/config';
import preact from '@preact/preset-vite';
import { VitePWA } from 'vite-plugin-pwa';
import { copyFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * dist/404.html: the app again, which Vercel serves with status 404 for any address
 * outside its sections (vercel.json rewrites only those to index.html), so a wrong
 * address or a missing file is a real «not found» rather than the home page.
 */
const notFoundPage = () => ({
  name: 'taratil-404',
  apply: 'build' as const,
  writeBundle(options: { dir?: string }) {
    const dir = options.dir ?? 'dist';
    copyFileSync(join(dir, 'index.html'), join(dir, '404.html'));
  },
});

export default defineConfig({
  plugins: [
    preact(),
    notFoundPage(),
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
