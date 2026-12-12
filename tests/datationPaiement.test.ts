/**
 * Datation des paiements dans les formulaires : la date de paiement par défaut
 * est celle de l'opération (jamais « aujourd'hui »), resynchronisée à tout
 * changement de date, sauf saisie explicite de l'utilisateur (§3.1).
 */
import { describe, expect, it } from 'vitest';
import {
  datePaiementParDefaut,
  datePaiementSoumise,
  resynchroniseDatePaiement,
} from '../src/formulaires/datation';

describe('datePaiementParDefaut', () => {
  it('défaut = date de l’opération (jamais aujourd’hui)', () => {
    expect(datePaiementParDefaut('2026-12-13', null)).toBe('2026-12-13');
    expect(datePaiementParDefaut('2026-12-13', undefined)).toBe('2026-12-13');
  });

  it('une date de paiement déjà enregistrée est conservée', () => {
    expect(datePaiementParDefaut('2026-12-13', '2026-12-20')).toBe('2026-12-20');
  });
});

describe('resynchroniseDatePaiement', () => {
  it('suit la date de l’opération quand l’utilisateur n’a rien saisi', () => {
    expect(
      resynchroniseDatePaiement({ dateOperation: '2026-12-15', datePaiement: '2026-12-13', touchee: false }),
    ).toBe('2026-12-15');
  });

  it('conserve la saisie explicite de l’utilisateur (paiement tardif/anticipé réel)', () => {
    expect(
      resynchroniseDatePaiement({ dateOperation: '2026-12-15', datePaiement: '2026-12-31', touchee: true }),
    ).toBe('2026-12-31');
  });
});

describe('datePaiementSoumise', () => {
  it('jamais vide pour un payé : retombe sur la date de l’opération', () => {
    expect(datePaiementSoumise('', '2026-12-13')).toBe('2026-12-13');
    expect(datePaiementSoumise('2026-12-31', '2026-12-13')).toBe('2026-12-31');
  });
});
