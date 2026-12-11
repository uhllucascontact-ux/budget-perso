import { describe, expect, it } from 'vitest';
import {
  ajouteJours,
  ajouterMois,
  aujourdhui,
  compareDates,
  dernierJourDuMois,
  estBissextile,
  estDateISO,
  moisDe,
  ajouteMoisAuMois,
  diffJours,
} from '../src/engine/dates';

describe('dates — cas limites (§2.3/§7.7)', () => {
  it('bissextile : 2024 et 2000 oui, 1900 et 2026 non', () => {
    expect(estBissextile(2024)).toBe(true);
    expect(estBissextile(2000)).toBe(true);
    expect(estBissextile(1900)).toBe(false);
    expect(estBissextile(2026)).toBe(false);
  });

  it('dernier_jour : mois de 28/29/30/31 jours', () => {
    expect(dernierJourDuMois(2, 2026)).toBe(28);
    expect(dernierJourDuMois(2, 2024)).toBe(29);
    expect(dernierJourDuMois(4, 2026)).toBe(30);
    expect(dernierJourDuMois(1, 2026)).toBe(31);
    expect(dernierJourDuMois(12, 2026)).toBe(31);
  });

  it('ajouter_mois : passage d’année et bornage', () => {
    expect(ajouterMois(2026, 1, 1)).toEqual({ an: 2026, mois: 2 });
    expect(ajouterMois(2025, 12, 1)).toEqual({ an: 2026, mois: 1 });
    expect(ajouterMois(2026, 11, 3)).toEqual({ an: 2027, mois: 2 });
    expect(ajouterMois(2026, 1, 24)).toEqual({ an: 2028, mois: 1 });
  });

  it('addition de jours exacte, y compris autour du 29 février', () => {
    expect(ajouteJours('2026-02-27', 1)).toBe('2026-02-28');
    expect(ajouteJours('2026-02-28', 1)).toBe('2026-03-01');
    expect(ajouteJours('2024-02-28', 1)).toBe('2024-02-29');
    expect(ajouteJours('2026-01-30', 2)).toBe('2026-02-01');
    expect(ajouteJours('2026-12-31', 1)).toBe('2027-01-01');
    expect(diffJours('2026-01-01', '2026-03-01')).toBe(59);
    expect(diffJours('2026-01-01', ajouteJours('2026-01-01', 37))).toBe(37);
  });

  it('validation des dates', () => {
    expect(estDateISO('2026-02-28')).toBe(true);
    expect(estDateISO('2024-02-29')).toBe(true);
    expect(estDateISO('2026-02-30')).toBe(false);
    expect(estDateISO('2026-13-01')).toBe(false);
    expect(estDateISO('2026-1-1')).toBe(false);
    expect(estDateISO('')).toBe(false);
  });

  it('comparaison, mois et date du jour locale', () => {
    expect(compareDates('2026-02-01', '2026-02-02')).toBe(-1);
    expect(compareDates('2026-02-02', '2026-02-02')).toBe(0);
    expect(moisDe('2026-02-15')).toBe('2026-02');
    expect(ajouteMoisAuMois('2026-01', 1)).toBe('2026-02');
    expect(ajouteMoisAuMois('2026-01', -1)).toBe('2025-12');
    const auj = aujourdhui();
    expect(estDateISO(auj)).toBe(true);
  });
});
