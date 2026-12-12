import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import pkg from './package.json';

// Date de build figée à la compilation (constante, jamais new Date() à
// l'exécution : la date reste identique entre deux rechargements). Partagée
// entre la constante `__DATE_BUILD__` du bundle et `version.json`.
const DATE_BUILD = new Date().toISOString();

/**
 * Émet `version.json` à la racine de `dist/` à chaque build : version publiée
 * + date de build. Le bouton « Vérifier les mises à jour » compare ce fichier
 * à la version du bundle installé. Généré (et non statique dans `public/`) :
 * il doit changer à chaque publication.
 */
function fichierVersion(): Plugin {
  return {
    name: 'budgetperso-fichier-version',
    apply: 'build',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: `${JSON.stringify({ version: pkg.version, date_build: DATE_BUILD }, null, 2)}\n`,
      });
    },
  };
}

// base relative : compatible avec une publication future sur GitHub Pages.
export default defineConfig({
  plugins: [react(), fichierVersion()],
  base: './',
  define: {
    // Date de build figée à la compilation (constante, jamais new Date() à
    // l'exécution : la date reste identique entre deux rechargements).
    __DATE_BUILD__: JSON.stringify(DATE_BUILD),
  },
  build: {
    target: 'es2022',
    sourcemap: true,
  },
});
