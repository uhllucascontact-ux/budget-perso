import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base relative : compatible avec une publication future sur GitHub Pages.
export default defineConfig({
  plugins: [react()],
  base: './',
  define: {
    // Date de build figée à la compilation (constante, jamais new Date() à
    // l'exécution : la date reste identique entre deux rechargements).
    __DATE_BUILD__: JSON.stringify(new Date().toISOString()),
  },
  build: {
    target: 'es2022',
    sourcemap: true,
  },
});
