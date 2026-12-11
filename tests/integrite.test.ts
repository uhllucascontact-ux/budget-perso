import { describe, expect, it } from 'vitest';
import {
  annulePaiementEcheance,
  categorieEnConflit,
  categorieReferenciee,
  detecteDoublonChargeDepense,
  detecteDoublons,
  normaliseLibelle,
  planifieRegenerationEcheances,
  selectionneEcheancesASupprimer,
} from '../src/engine/integrite';
import { calculeTableauDeBord } from '../src/engine/dashboard';
import { fabriqueJeu310, MOIS_EXEMPLE } from './helpers/jeu310';

describe('intégrité — critère §8.8 : modification d’une opération passée', () => {
  it('le changement de montant ne touche pas les échéances passées (snapshots §2.7/§7.8)', () => {
    const plan = planifieRegenerationEcheances({
      occurrences: [
        { date_echeance: '2026-03-05', montant: 850 },
        { date_echeance: '2026-04-05', montant: 850 },
      ],
      echeancesExistantes: [
        { id: 'a', date_echeance: '2026-01-05', montant: 800, statut: 'paye' },
        { id: 'b', date_echeance: '2026-02-05', montant: 800, statut: 'paye' },
        { id: 'c', date_echeance: '2026-03-05', montant: 800, statut: 'en_attente' },
      ],
      aujourdHui: '2026-03-01',
    });

    // Passé conservé tel quel (montant figé 800)…
    expect(plan.conserveesIds.sort()).toEqual(['a', 'b']);
    // …futur non payé remplacé par le nouveau montant…
    expect(plan.aSupprimerIds).toEqual(['c']);
    expect(plan.aCreer).toEqual([
      { date_echeance: '2026-03-05', montant: 850 },
      { date_echeance: '2026-04-05', montant: 850 },
    ]);
  });

  it('une échéance future déjà payée (paiement anticipé) n’est jamais détruite', () => {
    const plan = planifieRegenerationEcheances({
      occurrences: [{ date_echeance: '2026-04-05', montant: 850 }],
      echeancesExistantes: [
        { id: 'd', date_echeance: '2026-04-05', montant: 800, statut: 'paye' },
      ],
      aujourdHui: '2026-03-01',
    });
    expect(plan.conserveesIds).toEqual(['d']);
    expect(plan.aSupprimerIds).toEqual([]);
    // La date est déjà couverte : pas de doublon généré.
    expect(plan.aCreer).toEqual([]);
  });

  it('annuler un paiement remet l’échéance à en_attente et recalcule S (§6.3)', () => {
    const donnees = fabriqueJeu310();
    expect(calculeTableauDeBord(donnees, MOIS_EXEMPLE).solde).toBe(4365);

    const echeance = donnees.echeances_charges.find((e) => e.id === 'ech-chg-2');
    if (!echeance) throw new Error('fixture incomplète');
    const annulee = annulePaiementEcheance(echeance);
    expect(annulee.statut).toBe('en_attente');
    expect(annulee.date_paiement).toBeNull();

    const index = donnees.echeances_charges.indexOf(echeance);
    donnees.echeances_charges[index] = annulee;
    // Le loyer de février n'a plus quitté le compte : annuler un paiement
    // enlève une déduction, donc S augmente d'autant.
    expect(calculeTableauDeBord(donnees, MOIS_EXEMPLE).solde).toBe(4365 + 800);
  });

  it('§6.3 : suppression d’un template — futur non payé supprimé, paiements conservés', () => {
    const echeances = [
      { id: 'a', date_echeance: '2026-01-05', montant: 800, statut: 'paye' as const, date_paiement: '2026-01-05' },
      { id: 'b', date_echeance: '2026-02-05', montant: 800, statut: 'paye' as const, date_paiement: '2026-02-05' },
      { id: 'c', date_echeance: '2026-03-05', montant: 800, statut: 'en_attente' as const, date_paiement: null },
      { id: 'd', date_echeance: '2026-04-05', montant: 800, statut: 'ignore' as const, date_paiement: null },
    ];
    expect(selectionneEcheancesASupprimer(echeances, '2026-03-01')).toEqual(['c', 'd']);
    // Un paiement anticipé (futur mais payé) est conservé.
    const avecAnticipe = [
      ...echeances,
      { id: 'e', date_echeance: '2026-05-05', montant: 800, statut: 'paye' as const, date_paiement: '2026-02-20' },
    ];
    expect(selectionneEcheancesASupprimer(avecAnticipe, '2026-03-01')).toEqual(['c', 'd']);
  });
});

describe('intégrité — anti-doublons (§6.1)', () => {
  it('normalisation : minuscules, trim, espaces multiples, accents conservés', () => {
    expect(normaliseLibelle('  Courses   du  samedi ')).toBe('courses du samedi');
    expect(normaliseLibelle('Épargne')).toBe('épargne');
  });

  it('doublon exact : même libellé normalisé, date et montant', () => {
    const doublons = detecteDoublons([
      { libelle: 'Courses', date: '2026-02-10', montant: 300 },
      { libelle: '  courses ', date: '2026-02-10', montant: 300 },
      { libelle: 'Courses', date: '2026-02-10', montant: 310 },
    ]);
    expect(doublons).toHaveLength(1);
    expect(doublons[0][0].libelle).toBe('Courses');
    expect(doublons[0][1].libelle).toBe('  courses ');
  });

  it('§6.1 : une dépense qui correspond à une échéance de charge non payée est signalée', () => {
    const donnees = fabriqueJeu310();
    const detecte = detecteDoublonChargeDepense(
      { libelle: ' netflix ', date_depense: '2026-02-28', montant: 15 },
      donnees,
    );
    expect(detecte?.echeance.id).toBe('ech-chg-8');
    expect(detecte?.charge.libelle).toBe('Netflix');

    // Si l'échéance est déjà payée, plus de suggestion.
    const echeance = donnees.echeances_charges.find((e) => e.id === 'ech-chg-8');
    if (!echeance) throw new Error('fixture incomplète');
    echeance.statut = 'paye';
    echeance.date_paiement = '2026-02-28';
    expect(
      detecteDoublonChargeDepense({ libelle: 'Netflix', date_depense: '2026-02-28', montant: 15 }, donnees),
    ).toBeNull();
  });

  it('§6.1 : unicité des catégories et suppression protégée', () => {
    const donnees = fabriqueJeu310();
    expect(categorieEnConflit(donnees.categories, 'depense', 'Alimentation')).toBe(true);
    expect(categorieEnConflit(donnees.categories, 'depense', '  alimentation ')).toBe(true);
    expect(categorieEnConflit(donnees.categories, 'revenu', 'Alimentation')).toBe(false);
    expect(categorieEnConflit(donnees.categories, 'depense', 'Alimentation', 'cat-alim')).toBe(false);

    // Une catégorie utilisée n'est pas supprimable (§1.2).
    expect(categorieReferenciee('cat-alim', donnees)).toBe(true);
    expect(categorieReferenciee('cat-freelance', donnees)).toBe(true);
    expect(categorieReferenciee('cat-je-ne-dois-pas-exister', donnees)).toBe(false);
  });
});

describe('intégrité — prévu/payé (§0.2)', () => {
  it('prévu = payé + en_attente + ignoré sur le mois', () => {
    const donnees = fabriqueJeu310();
    const tb = calculeTableauDeBord(donnees, MOIS_EXEMPLE);
    expect(tb.charges_prevues).toBe(tb.charges_payees + tb.charges_restant + tb.charges_ignorees);
    expect(tb.credits_prevus).toBe(tb.credits_payes + tb.credits_restant);
  });
});
