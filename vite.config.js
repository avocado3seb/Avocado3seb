import { defineConfig } from 'vite';
import { resolve } from 'node:path';

// base './' damit die Spiele auf GitHub Pages (Unterpfad /<repo>/) funktionieren.
// Zwei Seiten: Vice City (Wurzel) und Brawl Arena (/brawl/).
export default defineConfig({
  base: './',
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 4000,
    sourcemap: false,
    rollupOptions: {
      input: { main: resolve(__dirname, 'index.html'), brawl: resolve(__dirname, 'brawl/index.html') },
    },
  },
  server: { host: true, port: 5173 },
});
