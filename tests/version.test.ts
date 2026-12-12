/**
 * Mission « date de build » — logique pure de `src/version.ts`.
 * La date de build est une constante injectée par Vite (`define`) : figée à la
 * compilation, jamais `new Date()` à l'exécution. Ces tests couvrent le
 * formatage français et le repli hors build Vite (tests, exécution directe).
 */
import { describe, expect, it } from 'vitest';
import pkg from '../package.json';
import { DATE_BUILD, formateDateBuild, VERSION_APPLI } from '../src/version';

describe('formateDateBuild', () => {
  it('formate une date ISO en français (jj/mm/aaaa)', () => {
    expect(formateDateBuild('2026-12-12T08:00:00.000Z')).toBe('12/12/2026');
  });

  it('reste sur le jour UTC même tard dans la journée', () => {
    expect(formateDateBuild('2026-12-12T23:59:59.000Z')).toBe('12/12/2026');
    expect(formateDateBuild('2026-01-01T00:00:00.000Z')).toBe('01/01/2026');
  });

  it('retourne une chaîne vide si la date est absente ou invalide', () => {
    expect(formateDateBuild('')).toBe('');
    expect(formateDateBuild('pas-une-date')).toBe('');
  });

  it('est déterministe : même entrée, même sortie à chaque appel', () => {
    const iso = '2026-12-12T12:00:00.000Z';
    expect(formateDateBuild(iso)).toBe(formateDateBuild(iso));
  });
});

describe('constantes de version', () => {
  it('VERSION_APPLI correspond à la version de package.json (source unique)', () => {
    expect(VERSION_APPLI).toBe(pkg.version);
  });

  it('DATE_BUILD est une chaîne figée (constante de build ou repli vide)', () => {
    expect(typeof DATE_BUILD).toBe('string');
  });
});
