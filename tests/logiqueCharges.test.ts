/**
 * Tests de la logique d'affichage Charges/Crédits (UI C1).
 */
import { describe, expect, it } from 'vitest';
import {
  montantMensuelEquivalent,
  syntheseCredit,
  totalMensuelEquivalent,
} from '../src/pages/logiqueCharges';
import type { Charge, Credit } from '../src/types';

function charge(surcharge: Partial<Charge> & { id: string }): Charge {
  return {
    libelle: 'Test',
    montant: 120,
    categorie_id: 'cat',
    frequence_unite: 'mois',
    frequence_valeur: 1,
    date_debut: '2026-01-05',
    date_fin: null,
    actif: true,
    moyen_paiement: null,
    note: null,
    created_at: '',
    ...surcharge,
  };
}

describe('montantMensuelEquivalent', () => {
  it('mensuel : montant divisé par la valeur', () => {
    expect(montantMensuelEquivalent(90, 'mois', 3)).toBe(30);
    expect(montantMensuelEquivalent(120, 'mois', 1)).toBe(120);
  });

  it('hebdomadaire : 365/7 occurrences par an', () => {
    // 52,14 occurrences/an → 50 €/semaine ≈ 217,26 €/mois.
    expect(montantMensuelEquivalent(50, 'semaines', 1)).toBe(217.26);
  });

  it('quotidien : 365 occurrences par an', () => {
    // 1 €/jour ≈ 30,42 €/mois.
    expect(montantMensuelEquivalent(1, 'jours', 1)).toBe(30.42);
    // Tous les 2 jours → moitié moins.
    expect(montantMensuelEquivalent(1, 'jours', 2)).toBe(15.21);
  });

  it('fréquence invalide : refus explicite', () => {
    expect(() => montantMensuelEquivalent(10, 'mois', 0)).toThrow();
  });
});

describe('totalMensuelEquivalent', () => {
  it('additionne les charges actives uniquement', () => {
    const total = totalMensuelEquivalent([
      charge({ id: 'a', montant: 100 }),
      charge({ id: 'b', montant: 50, actif: false }),
      charge({ id: 'c', montant: 30, frequence_unite: 'mois', frequence_valeur: 3 }),
    ]);
    expect(total).toBe(110);
  });
});

describe('syntheseCredit', () => {
  const credit: Credit = {
    id: 'cr1',
    libelle: 'Prêt auto',
    capital_initial: 12000,
    taux_annuel: 0,
    duree_mois: 48,
    mensualite: 250,
    premiere_mensualite: null,
    date_debut: '2026-01-15',
    statut: 'en_cours',
    created_at: '',
  };

  it('CRD, durée restante et progression après 12 mensualités payées', () => {
    const echeances = Array.from({ length: 24 }, (_, k) => ({
      date_echeance: `2026-${String((k % 12) + 1).padStart(2, '0')}-15`,
      statut: (k < 12 ? 'paye' : 'en_attente') as 'paye' | 'en_attente',
    }));
    const s = syntheseCredit(credit, echeances);
    expect(s.crd).toBe(9000);
    expect(s.dureeRestanteMois).toBe(36);
    expect(s.capitalRembourse).toBe(3000);
    expect(s.interetsPayes).toBe(0);
    expect(s.progression).toBeCloseTo(0.25, 5);
  });

  it('prochaine échéance = première échéance en_attente par date', () => {
    const s = syntheseCredit(credit, [
      { date_echeance: '2026-02-15', statut: 'paye' },
      { date_echeance: '2026-04-15', statut: 'en_attente' },
      { date_echeance: '2026-03-15', statut: 'en_attente' },
    ]);
    expect(s.prochaineEcheance).toBe('2026-03-15');
    expect(s.crd).toBe(12000 - 250);
  });

  it('toutes les mensualités payées : CRD nul, progression 100 %', () => {
    const echeances = Array.from({ length: 48 }, (_, k) => ({
      date_echeance: `2026-01-${String((k % 28) + 1).padStart(2, '0')}`,
      statut: 'paye' as const,
    }));
    const s = syntheseCredit(credit, echeances);
    expect(s.crd).toBe(0);
    expect(s.progression).toBe(1);
    expect(s.prochaineEcheance).toBeNull();
  });
});
