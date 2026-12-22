import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

// VITE_PREVIEW is the number of a pull request: its preview lives in a folder of the real site.
const preview = process.env.VITE_PREVIEW;
const base = preview ? `/speedcubing/pr-${preview}/` : '/speedcubing/';

export default defineConfig({
  base,
  plugins: [
    react(),
    // Previews have no offline copy: they must always show the latest build.
    !preview && VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'Speedcubing',
        short_name: 'Speedcubing',
        description: 'Free 2x2 and 3x3 training: coach, timer and algorithms.',
        theme_color: '#14171d',
        background_color: '#14171d',
        display: 'standalone',
        icons: [
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml' },
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      injectRegister: false,
      injectManifest: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,wasm}'],
        maximumFileSizeToCacheInBytes: 6_000_000,
      },
    }),
  ],
  worker: { format: 'es' },
  build: {
    target: 'es2022',
    // cubing.js starts its worker from one of our own chunks. Without these two settings that chunk
    // would pull in the page's code and preload links, which need a document, and scrambles would fail.
    modulePreload: false,
    rolldownOptions: {
      output: { codeSplitting: { groups: [{ name: 'preload-helper', test: /vite\/preload-helper/ }] } },
    },
  },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
});
