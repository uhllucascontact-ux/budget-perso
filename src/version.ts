/**
 * Version de l'application, lue dans package.json au build (Vite embarque la
 * valeur ; aucune requête réseau).
 *
 * Date de build : constante `__DATE_BUILD__` injectée par Vite à la compilation
 * (`define` dans vite.config.ts) — figée dans le bundle, identique entre deux
 * rechargements d'une même version installée.
 */
import pkg from '../package.json';

export const VERSION_APPLI: string = pkg.version;

/**
 * Date de compilation au format ISO 8601 UTC. Chaîne vide hors d'un build Vite
 * (tests, exécution directe) : l'interface affiche alors la version seule.
 */
export const DATE_BUILD: string =
  typeof __DATE_BUILD__ !== 'undefined' ? __DATE_BUILD__ : '';

/**
 * Formate une date ISO de build en français (jj/mm/aaaa). Le fuseau UTC est
 * figé pour rester fidèle au jour de compilation, quel que soit le fuseau du
 * navigateur. Retourne une chaîne vide si la date est absente ou invalide.
 */
export function formateDateBuild(iso: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('fr-FR', { timeZone: 'UTC' });
}
