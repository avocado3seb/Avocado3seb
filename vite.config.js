import { defineConfig } from 'vite';
import { resolve } from 'path';

// base './' damit die Spiele auf GitHub Pages (Unterpfad /<repo>/) funktionieren.
// Seiten: Vice City (Wurzel), Europa-Achterbahn-Simulator (coaster/), ULTRA MOTOCROSS SIMULATOR (motocross/), Brawl Arena (brawl/)
// Zusätzlich kopiert Vite public/ unverändert (z. B. public/ultra-motocross/).
export default defineConfig({
  base: './',
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 4000,
    sourcemap: false,
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        coaster: resolve(__dirname, 'coaster/index.html'),
        motocross: resolve(__dirname, 'motocross/index.html'),
        brawl: resolve(__dirname, 'brawl/index.html'),
      },
    },
  },
  worker: { format: 'es' },
  server: { host: true, port: 5173 },
});
