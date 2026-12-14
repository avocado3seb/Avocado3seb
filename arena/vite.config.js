import { defineConfig } from 'vite';

// base './' → läuft auch unter GitHub Pages (Unterpfad /<repo>/arena/)
export default defineConfig({
  base: './',
  build: { target: 'es2020', chunkSizeWarningLimit: 2500, sourcemap: false },
  server: { host: true, port: 5174 },
  preview: { host: true, port: 4173 },
  test: { environment: 'node', include: ['tests/**/*.test.js'], testTimeout: 60000 },
});
