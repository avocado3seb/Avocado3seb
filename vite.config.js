import { defineConfig } from 'vite';
import { resolve } from 'path';

// base './' damit die Spiele auf GitHub Pages (Unterpfad /<repo>/) funktionieren.
// Zwei Seiten: Vice City (Wurzel) und das Motocross-Spiel unter /motocross/
export default defineConfig({
  base: './',
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 4000,
    sourcemap: false,
    rollupOptions: {
      input: { main: resolve(__dirname, 'index.html'), motocross: resolve(__dirname, 'motocross/index.html') },
    },
  },
  worker: { format: 'es' },
  server: { host: true, port: 5173 },
});
