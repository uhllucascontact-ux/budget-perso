import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base relative : compatible avec une publication future sur GitHub Pages.
export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    target: 'es2022',
    sourcemap: true,
  },
});
