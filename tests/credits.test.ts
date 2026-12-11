import { describe, expect, it } from 'vitest';
import {
  calculeAmortissement,
  calculeCRD,
  calculeMensualite,
  calculeMensualitesCredit,
  creditEstTermine,
  dureeRestante,
} from '../src/engine/credits';
import type { Credit } from '../src/types';

/**
 * §5.3/§8.7 annoncent M = 215,63 € et CRD₁ = 11 814,37 € (« valeur exacte
 * 215,626… »). Cette valeur exacte est arithmétiquement fausse : la formule §5.1
 * donne 30 / (1 − 1,0025^−60) = 215,624287968757… (vérifié en arithmétique
 * entière), donc ROUND(x, 2) §0.3 = **215,62 €** et CRD₁ = 12 030 − 215,62 =
 * **11 814,38 €**. La formule §5.1 fait foi (§5.3) : les tests suivent la
 * formule ; la divergence d'un centime avec l'exemple chiffré est signalée
 * à l'Orchestrator (voir rapport).
 */
describe('crédits — critère §8.7 (formule §5.1 faisant foi)', () => {
  it('mensualité : K = 12 000 €, 3 %, 60 mois → 215,62 € (exact 215,624287968…)', () => {
    expect(calculeMensualite(12000, 0.03, 60)).toBe(215.62);
  });

  it('CRD₁ = 11 814,38 €, part d’intérêt 30,00 €, part de capital 185,62 €', () => {
    const lignes = calculeAmortissement(12000, 0.03, 60);
    expect(lignes[0].crd_apres).toBe(11814.38);
    expect(lignes[0].part_interet).toBe(30);
    expect(lignes[0].part_capital).toBe(185.62);
    expect(lignes[0].mensualite).toBe(215.62);
  });

  it('après n mensualités : CRD = 0 et le crédit est terminé', () => {
    const credit = fabriqueCredit({ capital_initial: 12000, taux_annuel: 0.03, duree_mois: 60 });
    expect(calculeCRD(credit, 60)).toBe(0);
    expect(dureeRestante(credit, 60)).toBe(0);
    expect(creditEstTermine({ ...credit, statut: 'termine' }, 60)).toBe(true);
    expect(creditEstTermine(credit, 60)).toBe(true);
  });

  it('durée restante : bornée à 0, n − mensualités payées', () => {
    const credit = fabriqueCredit({ capital_initial: 12000, taux_annuel: 0.03, duree_mois: 60 });
    expect(dureeRestante(credit, 0)).toBe(60);
    expect(dureeRestante(credit, 12)).toBe(48);
    expect(dureeRestante(credit, 61)).toBe(0);
  });

  it('la dernière mensualité solde le résidu d’arrondi (CRD final = 0, §5.1/§7.11)', () => {
    const lignes = calculeAmortissement(12000, 0.03, 60);
    const derniere = lignes[lignes.length - 1];
    expect(derniere.crd_apres).toBe(0);
    expect(derniere.mensualite).toBe(
      Math.round((derniere.crd_avant + derniere.part_interet) * 100) / 100,
    );
    // Toutes les étapes intermédiaires sont arrondies à 2 décimales.
    for (const l of lignes) {
      expect(Number.isInteger(Math.round(l.crd_apres * 100))).toBe(true);
    }
  });
});

describe('crédits — cas sans intérêt (§5.2)', () => {
  it('i = 0 : M = K / n, CRD_k = K − k × M, aucun intérêt', () => {
    expect(calculeMensualite(1200, 0, 6)).toBe(200);
    const lignes = calculeAmortissement(1200, 0, 6);
    for (let k = 1; k <= 6; k++) {
      expect(lignes[k - 1].crd_apres).toBe(1200 - k * 200);
      expect(lignes[k - 1].part_interet).toBe(0);
      expect(lignes[k - 1].part_capital).toBe(200);
    }
    expect(lignes[5].crd_apres).toBe(0);
  });

  it('CRD après k mensualités (§5.2) sans intérêt', () => {
    const credit = fabriqueCredit({
      capital_initial: 3700,
      taux_annuel: 0,
      duree_mois: 19,
      mensualite: 200,
    });
    expect(calculeCRD(credit, 0)).toBe(3700);
    expect(calculeCRD(credit, 1)).toBe(3500);
    expect(calculeCRD(credit, 19)).toBe(0);
  });
});

describe('crédits — mensualités générées (§5.3/§7.3)', () => {
  it('n mensualités, jour ancre borné aux mois courts (31 → 28 février)', () => {
    const credit = fabriqueCredit({
      capital_initial: 1200,
      taux_annuel: 0,
      duree_mois: 3,
      date_debut: '2026-01-31',
    });
    const echeances = calculeMensualitesCredit(credit);
    expect(echeances.map((e) => e.date_echeance)).toEqual([
      '2026-01-31',
      '2026-02-28',
      '2026-03-31',
    ]);
    expect(echeances).toHaveLength(3);
    expect(echeances[2].crd_apres).toBe(0);
  });

  it('§7.3 : crédit terminé — durée restante 0, plus aucune mensualité projetée', () => {
    const credit = fabriqueCredit({
      capital_initial: 2400,
      taux_annuel: 0,
      duree_mois: 2,
      statut: 'termine',
    });
    expect(dureeRestante(credit, 2)).toBe(0);
    expect(creditEstTermine(credit, 2)).toBe(true);
    // Le générateur ne produit jamais plus de n mensualités.
    expect(calculeMensualitesCredit(credit)).toHaveLength(2);
  });

  it('mensualité remplacée par la valeur bancaire réelle (§5.1)', () => {
    // L'utilisateur peut stocker une mensualité différente de la théorique.
    const lignes = calculeAmortissement(12000, 0.03, 60, 220);
    expect(lignes[0].mensualite).toBe(220);
    expect(lignes[0].crd_apres).toBe(12030 - 220);
  });
});

function fabriqueCredit(
  partiel: Partial<Credit> & Pick<Credit, 'capital_initial' | 'taux_annuel' | 'duree_mois'>,
): Credit {
  return {
    id: 'credit-test',
    libelle: 'Prêt',
    mensualite: calculeMensualite(partiel.capital_initial, partiel.taux_annuel, partiel.duree_mois),
    date_debut: partiel.date_debut ?? '2026-01-15',
    statut: partiel.statut ?? 'en_cours',
    created_at: '',
    ...partiel,
  };
}
