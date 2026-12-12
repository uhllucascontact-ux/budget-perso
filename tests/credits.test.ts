import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { fermeBase } from '../src/db/db';
import { ajouteCredit } from '../src/db/repositories';
import {
  calculeAmortissement,
  calculeCRD,
  calculeMensualite,
  calculeMensualitesCredit,
  creditEstTermine,
  dureeRestante,
} from '../src/engine/credits';
import { round2 } from '../src/engine/money';
import { avertissementPremiereMensualite } from '../src/formulaires/validation';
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

describe('crédits — 1re mensualité différente (premiere_mensualite)', () => {
  const i = 0.03 / 12;

  it('table d’amortissement : montant réel en k=1, suite normale, CRD final 0', () => {
    // K = 12 000 €, 3 %, 60 mois, mensualité normale 215,62 €, 1re mensualité réelle 250 €.
    const lignes = calculeAmortissement(12000, 0.03, 60, 215.62, 250);

    // k = 1 : le montant réel est appliqué — CRD₁ = 12 030 − 250 = 11 780 €.
    expect(lignes[0].mensualite).toBe(250);
    expect(lignes[0].part_interet).toBe(30);
    expect(lignes[0].part_capital).toBe(220);
    expect(lignes[0].crd_apres).toBe(11780);

    // k = 2 : retour à la mensualité normale, suite chaînée exacte.
    expect(lignes[1].crd_avant).toBe(11780);
    expect(lignes[1].part_interet).toBe(29.45);
    expect(lignes[1].mensualite).toBe(215.62);
    expect(lignes[1].crd_apres).toBe(11593.83);

    // Toute la table suit la récurrence §5.2 recalculée avec le 1er montant réel.
    for (const [k, l] of lignes.entries()) {
      expect(l.part_interet).toBe(round2(l.crd_avant * i));
      expect(l.part_capital).toBe(round2(l.mensualite - l.part_interet));
      expect(l.crd_apres).toBe(
        k === lignes.length - 1 ? 0 : round2(l.crd_avant * (1 + i) - l.mensualite),
      );
      if (k >= 2 && k < lignes.length - 1) {
        expect(l.mensualite).toBe(215.62);
      }
    }

    // La dernière échéance solde toujours le CRD (règle prioritaire).
    const derniere = lignes[lignes.length - 1];
    expect(derniere.crd_apres).toBe(0);
    expect(derniere.mensualite).toBe(round2(derniere.crd_avant + derniere.part_interet));
    expect(derniere.mensualite).not.toBe(215.62);
  });

  it('génération des échéances : le snapshot de la 1re échéance porte le montant réel', () => {
    const credit = fabriqueCredit({
      capital_initial: 12000,
      taux_annuel: 0.03,
      duree_mois: 60,
      premiere_mensualite: 250,
    });
    const echeances = calculeMensualitesCredit(credit);
    expect(echeances[0].mensualite).toBe(250);
    expect(echeances[0].crd_apres).toBe(11780);
    expect(echeances[1].mensualite).toBe(215.62);
    expect(echeances[1].crd_apres).toBe(11593.83);
    expect(echeances[59].crd_apres).toBe(0);
    expect(calculeCRD(credit, 1)).toBe(11780);
    expect(calculeCRD(credit, 2)).toBe(11593.83);
    expect(calculeCRD(credit, 60)).toBe(0);
  });

  it('durée 1 : l’unique échéance solde le CRD, la 1re mensualité est ignorée', () => {
    // L'échéance unique est aussi la dernière : la règle « dernière = solde » l'emporte.
    const avecM1 = calculeAmortissement(1200, 0, 1, 200, 500);
    expect(avecM1).toEqual(calculeAmortissement(1200, 0, 1, 200));
    expect(avecM1).toHaveLength(1);
    expect(avecM1[0].mensualite).toBe(1200);
    expect(avecM1[0].crd_apres).toBe(0);
    // Même règle avec intérêt : mensualité unique = CRD + intérêt (1 200 + 3).
    const avecInteret = calculeAmortissement(1200, 0.03, 1, 220, 999);
    expect(avecInteret[0].part_interet).toBe(3);
    expect(avecInteret[0].mensualite).toBe(1203);
    expect(avecInteret[0].crd_apres).toBe(0);
    // …et via la génération d'échéances (snapshot cohérent).
    const credit = fabriqueCredit({
      capital_initial: 1200,
      taux_annuel: 0,
      duree_mois: 1,
      premiere_mensualite: 500,
    });
    const echeances = calculeMensualitesCredit(credit);
    expect(echeances).toHaveLength(1);
    expect(echeances[0].mensualite).toBe(1200);
    expect(echeances[0].crd_apres).toBe(0);
  });

  it('avertissement non bloquant quand le montant est renseigné avec durée 1', () => {
    expect(avertissementPremiereMensualite(1, 500)).toMatch(/ignoré/);
    expect(avertissementPremiereMensualite(1, 0.01)).toMatch(/ignoré/);
    expect(avertissementPremiereMensualite(60, 500)).toBeNull();
    expect(avertissementPremiereMensualite(2, 500)).toBeNull();
    expect(avertissementPremiereMensualite(1, null)).toBeNull();
  });

  it('null : calculs strictement identiques au modèle canonique §5.3', () => {
    const lignesNull = calculeAmortissement(12000, 0.03, 60, undefined, null);
    expect(lignesNull).toEqual(calculeAmortissement(12000, 0.03, 60));
    expect(lignesNull[0].mensualite).toBe(215.62);
    expect(lignesNull[0].crd_apres).toBe(11814.38);
    const credit = fabriqueCredit({
      capital_initial: 12000,
      taux_annuel: 0.03,
      duree_mois: 60,
      premiere_mensualite: null,
    });
    const echeances = calculeMensualitesCredit(credit);
    expect(echeances[0].mensualite).toBe(215.62);
    expect(echeances[0].crd_apres).toBe(11814.38);
    expect(echeances[59].crd_apres).toBe(0);
    expect(calculeCRD(credit, 1)).toBe(11814.38);
    expect(calculeCRD(credit, 60)).toBe(0);
  });
});

describe('crédits — persistance de premiere_mensualite (repositories)', () => {
  beforeEach(async () => {
    globalThis.indexedDB = new IDBFactory();
    await fermeBase();
  });

  afterEach(async () => {
    await fermeBase();
  });

  it('valeur ≤ 0 refusée à l’enregistrement ; valeur renseignée persistée avec ses snapshots', async () => {
    const base = {
      libelle: 'Prêt',
      capital_initial: 12000,
      taux_annuel: 0.03,
      duree_mois: 60,
      date_debut: '2026-01-15',
    };
    await expect(ajouteCredit({ ...base, premiere_mensualite: 0 })).rejects.toThrow(/1re mensualité/);
    await expect(ajouteCredit({ ...base, premiere_mensualite: -5 })).rejects.toThrow(/1re mensualité/);

    const sansM1 = await ajouteCredit({ ...base, premiere_mensualite: null });
    expect(sansM1.credit.premiere_mensualite).toBeNull();

    const { credit, echeances } = await ajouteCredit({ ...base, premiere_mensualite: 250 });
    expect(credit.premiere_mensualite).toBe(250);
    expect(echeances[0].mensualite).toBe(250);
    expect(echeances[0].crd_apres).toBe(11780);
    expect(echeances[echeances.length - 1].crd_apres).toBe(0);
  });
});

function fabriqueCredit(
  partiel: Partial<Credit> & Pick<Credit, 'capital_initial' | 'taux_annuel' | 'duree_mois'>,
): Credit {
  return {
    id: 'credit-test',
    libelle: 'Prêt',
    mensualite: calculeMensualite(partiel.capital_initial, partiel.taux_annuel, partiel.duree_mois),
    premiere_mensualite: null,
    date_debut: partiel.date_debut ?? '2026-01-15',
    statut: partiel.statut ?? 'en_cours',
    created_at: '',
    ...partiel,
  };
}
