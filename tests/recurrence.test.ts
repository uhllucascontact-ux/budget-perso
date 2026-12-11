import { describe, expect, it } from 'vitest';
import { calculeOccurrences, libelleFrequence } from '../src/engine/recurrence';
import type { ParametresRecurrence } from '../src/types';

function mensuelle(jourDebut: string, dateFin: string | null = null): ParametresRecurrence {
  return {
    frequence_unite: 'mois',
    frequence_valeur: 1,
    date_debut: jourDebut,
    date_fin: dateFin,
  };
}

describe('récurrence — critère 1 : mois courts, jour ancre 31 (§2.4)', () => {
  it('mensuelle jour 31 en 2026 : 31 jan, 28 fév, 31 mars, 30 avr… aucun mois sauté', () => {
    const occ = calculeOccurrences(mensuelle('2026-01-31'), '2026-01-01', '2026-12-31');
    expect(occ).toEqual([
      '2026-01-31',
      '2026-02-28',
      '2026-03-31',
      '2026-04-30',
      '2026-05-31',
      '2026-06-30',
      '2026-07-31',
      '2026-08-31',
      '2026-09-30',
      '2026-10-31',
      '2026-11-30',
      '2026-12-31',
    ]);
  });

  it('février bissextile : jour 31 borné à 29 (2024)', () => {
    const occ = calculeOccurrences(mensuelle('2024-01-31'), '2024-01-01', '2024-03-31');
    expect(occ).toEqual(['2024-01-31', '2024-02-29', '2024-03-31']);
  });

  it('aucune occurrence ne déborde au mois suivant', () => {
    const occ = calculeOccurrences(mensuelle('2026-01-31'), '2026-01-01', '2026-12-31');
    for (const d of occ) {
      // Le jour de l'occurrence est ≤ dernier jour du mois, jamais le mois + 1.
      const moisOccurrence = d.slice(0, 7);
      const index = occ.indexOf(d);
      expect(moisOccurrence >= '2026-01').toBe(true);
      expect(Number(d.slice(8)) <= 31).toBe(true);
      if (index > 0) {
        const precedent = occ[index - 1];
        expect(moisOccurrence > precedent.slice(0, 7)).toBe(true);
      }
    }
  });
});

describe('récurrence — critère 2 : trimestrielle / semestrielle / annuelle (§2.1)', () => {
  it('seuls les mois où (mois − mois0) mod N == 0 ont une occurrence', () => {
    const trimestrielle = calculeOccurrences(
      { frequence_unite: 'mois', frequence_valeur: 3, date_debut: '2026-01-15', date_fin: null },
      '2026-01-01',
      '2026-12-31',
    );
    expect(trimestrielle).toEqual(['2026-01-15', '2026-04-15', '2026-07-15', '2026-10-15']);

    const semestrielle = calculeOccurrences(
      { frequence_unite: 'mois', frequence_valeur: 6, date_debut: '2026-01-15', date_fin: null },
      '2026-01-01',
      '2026-12-31',
    );
    expect(semestrielle).toEqual(['2026-01-15', '2026-07-15']);

    const annuelle = calculeOccurrences(
      { frequence_unite: 'mois', frequence_valeur: 12, date_debut: '2026-01-15', date_fin: null },
      '2026-01-01',
      '2026-12-31',
    );
    expect(annuelle).toEqual(['2026-01-15']);
  });

  it('jour borné pour une trimestrielle jour 31', () => {
    const occ = calculeOccurrences(
      { frequence_unite: 'mois', frequence_valeur: 3, date_debut: '2026-01-31', date_fin: null },
      '2026-01-01',
      '2026-12-31',
    );
    expect(occ).toEqual(['2026-01-31', '2026-04-30', '2026-07-31', '2026-10-31']);
  });
});

describe('récurrence — critère 3 : fréquences personnalisées (§2.1)', () => {
  it('tous les 2 mois jour 31 : janvier, mars, mai, juillet, septembre 30, novembre 30 (§2.4)', () => {
    const occ = calculeOccurrences(
      { frequence_unite: 'mois', frequence_valeur: 2, date_debut: '2026-01-31', date_fin: null },
      '2026-01-01',
      '2026-12-31',
    );
    expect(occ).toEqual([
      '2026-01-31',
      '2026-03-31',
      '2026-05-31',
      '2026-07-31',
      '2026-09-30',
      '2026-11-30',
    ]);
  });

  it('toutes les 2 semaines : pas exact de +14 jours', () => {
    const occ = calculeOccurrences(
      { frequence_unite: 'semaines', frequence_valeur: 2, date_debut: '2026-01-01', date_fin: null },
      '2026-01-01',
      '2026-02-28',
    );
    expect(occ).toEqual(['2026-01-01', '2026-01-15', '2026-01-29', '2026-02-12', '2026-02-26']);
  });

  it('tous les 2 jours : pas exact, franchit les mois sans les bornes de mois', () => {
    const occ = calculeOccurrences(
      { frequence_unite: 'jours', frequence_valeur: 2, date_debut: '2026-01-30', date_fin: null },
      '2026-01-01',
      '2026-02-04',
    );
    expect(occ).toEqual(['2026-01-30', '2026-02-01', '2026-02-03']);
  });
});

describe('récurrence — critère 4 : date de fin (§2.6)', () => {
  it('mensuelle jour 15, fin 2026-03-10 : dernière occurrence le 15-02', () => {
    const occ = calculeOccurrences(mensuelle('2026-01-15', '2026-03-10'), '2026-01-01', '2026-12-31');
    expect(occ).toEqual(['2026-01-15', '2026-02-15']);
  });

  it('date_fin égale à date_debut : une seule occurrence', () => {
    const occ = calculeOccurrences(mensuelle('2026-05-15', '2026-05-15'), '2026-01-01', '2026-12-31');
    expect(occ).toEqual(['2026-05-15']);
  });

  it('date_fin antérieure à date_debut : aucune occurrence', () => {
    const occ = calculeOccurrences(mensuelle('2026-05-15', '2026-04-01'), '2026-01-01', '2026-12-31');
    expect(occ).toEqual([]);
  });

  it('date_fin s’applique aussi aux pas en jours', () => {
    const occ = calculeOccurrences(
      { frequence_unite: 'jours', frequence_valeur: 3, date_debut: '2026-02-25', date_fin: '2026-03-03' },
      '2026-01-01',
      '2026-12-31',
    );
    expect(occ).toEqual(['2026-02-25', '2026-02-28', '2026-03-03']);
  });
});

describe('récurrence — fenêtre, ordre, unicité', () => {
  it('aucune occurrence hors fenêtre [debut, fin]', () => {
    const occ = calculeOccurrences(mensuelle('2026-01-10'), '2026-02-01', '2026-04-30');
    expect(occ).toEqual(['2026-02-10', '2026-03-10', '2026-04-10']);
  });

  it('sortie chronologique stricte, sans doublon', () => {
    const occ = calculeOccurrences(
      { frequence_unite: 'mois', frequence_valeur: 1, date_debut: '2025-01-31', date_fin: null },
      '2025-01-01',
      '2027-12-31',
    );
    for (let i = 1; i < occ.length; i++) {
      expect(occ[i] > occ[i - 1]).toBe(true);
    }
    expect(new Set(occ).size).toBe(occ.length);
  });

  it('paramètres invalides refusés', () => {
    expect(() =>
      calculeOccurrences(
        { frequence_unite: 'mois', frequence_valeur: 0, date_debut: '2026-01-01', date_fin: null },
        '2026-01-01',
        '2026-12-31',
      ),
    ).toThrow();
    expect(() =>
      calculeOccurrences(
        { frequence_unite: 'mois', frequence_valeur: 1, date_debut: '2026-02-30', date_fin: null },
        '2026-01-01',
        '2026-12-31',
      ),
    ).toThrow();
  });

  it('libellés de fréquence en français', () => {
    expect(libelleFrequence({ frequence_unite: 'mois', frequence_valeur: 1 })).toBe('Mensuelle');
    expect(libelleFrequence({ frequence_unite: 'mois', frequence_valeur: 3 })).toBe('Trimestrielle');
    expect(libelleFrequence({ frequence_unite: 'mois', frequence_valeur: 6 })).toBe('Semestrielle');
    expect(libelleFrequence({ frequence_unite: 'mois', frequence_valeur: 12 })).toBe('Annuelle');
    expect(libelleFrequence({ frequence_unite: 'jours', frequence_valeur: 2 })).toBe('Tous les 2 jours');
    expect(libelleFrequence({ frequence_unite: 'semaines', frequence_valeur: 2 })).toBe('Toutes les 2 semaines');
    expect(libelleFrequence({ frequence_unite: 'mois', frequence_valeur: 5 })).toBe('Tous les 5 mois');
  });
});
