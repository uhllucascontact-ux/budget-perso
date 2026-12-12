import { describe, expect, it } from 'vitest';
import {
  calculeEpargne,
  calculeProgressionObjectif,
  calculeTableauDeBord,
} from '../src/engine/dashboard';
import { donneesVides, type DonneesComplete } from '../src/types';
import { fabriqueJeu310, MOIS_EXEMPLE } from './helpers/jeu310';

describe('tableau de bord — exemple chiffré §3.10 / critère §8.6', () => {
  const donnees = fabriqueJeu310();
  const tb = calculeTableauDeBord(donnees, MOIS_EXEMPLE);

  it('S = 4 365 € (solde bancaire réel)', () => {
    expect(tb.solde).toBe(4365);
  });

  it('A = 4 110 € (argent disponible après charges)', () => {
    expect(tb.disponible).toBe(4110);
  });

  it('D = 3 960 € (argent dépensable théorique)', () => {
    expect(tb.depensable).toBe(3960);
  });

  it('progression de l’objectif Vacances = 25 %', () => {
    const objectif = donnees.objectifs_epargne[0];
    expect(calculeProgressionObjectif(objectif.id, donnees, objectif.cible)).toBeCloseTo(0.25, 10);
  });

  it('revenus : prévus 2 900 / réels 2 500 / reste à recevoir 400', () => {
    expect(tb.revenus_prevus).toBe(2900);
    expect(tb.revenus_reels).toBe(2500);
    expect(tb.reste_a_recevoir).toBe(400);
  });

  it('dépenses : prévues 1 020 / payées 420 / restantes 600', () => {
    expect(tb.depenses_prevues).toBe(1020);
    expect(tb.depenses_payees).toBe(420);
    expect(tb.depenses_restant).toBe(600);
  });

  it('charges : prévues 885 / payées 830 / restant à payer 55', () => {
    expect(tb.charges_prevues).toBe(885);
    expect(tb.charges_payees).toBe(830);
    expect(tb.charges_restant).toBe(55);
    expect(tb.charges_ignorees).toBe(0);
  });

  it('crédits : mensualité prévue 200 / restante 200', () => {
    expect(tb.credits_prevus).toBe(200);
    expect(tb.credits_payes).toBe(0);
    expect(tb.credits_restant).toBe(200);
  });

  it('épargne cumulée E = 150 € (§3.8)', () => {
    expect(calculeEpargne(donnees)).toBe(150);
    expect(tb.epargne).toBe(150);
  });
});

describe('anti-doublon — critère §8.5', () => {
  const donnees = fabriqueJeu310();
  const tb = calculeTableauDeBord(donnees, MOIS_EXEMPLE);

  it('sorties de février = 420 (dépenses) + 830 (charges) + 0 (crédit payé) = 1 250 €, jamais plus', () => {
    expect(tb.sorties_payees_mois).toBe(1250);
  });

  it('le loyer payé ne crée aucune dépense : aucune ligne de dépense pour les charges/crédits', () => {
    const libellesDepenses = donnees.depenses.map((d) => d.libelle.toLowerCase());
    expect(libellesDepenses).not.toContain('loyer');
    expect(libellesDepenses).not.toContain('internet');
    expect(libellesDepenses).not.toContain('netflix');
    expect(libellesDepenses).not.toContain('salle de sport');
    expect(libellesDepenses).not.toContain('prêt auto');

    // Chaque mouvement n'est compté qu'une seule fois : la somme des sorties
    // payées du mois est exactement celle des lignes "payé" réelles.
    const sortiesDetaillees =
      donnees.depenses
        .filter((d) => d.statut === 'paye' && (d.date_paiement ?? d.date_depense) === '2026-02-10')
        .reduce((s, d) => s + d.montant, 0) +
      donnees.depenses
        .filter((d) => d.statut === 'paye' && (d.date_paiement ?? d.date_depense) === '2026-02-20')
        .reduce((s, d) => s + d.montant, 0);
    expect(sortiesDetaillees).toBe(420);
  });
});

describe('cas limites §7', () => {
  it('§7.9/§7.1 : échéance en retard comptée dans charges_restant, pas dans le solde', () => {
    const donnees = fabriqueJeu310();
    const tb = calculeTableauDeBord(donnees, MOIS_EXEMPLE);
    // Salle de sport 40 € (15-02) + Netflix 15 € (28-02) encore dues.
    expect(tb.charges_restant).toBe(55);
    // Le solde ne contient que les paiements effectifs (voir S = 4365).
    expect(tb.solde).toBe(4365);
  });

  it('§7.10 : un paiement tardif compte dans le mois du paiement', () => {
    const donnees = fabriqueJeu310();
    // Loyer de janvier payé tardivement le 18 février : visible dans « payé »
    // de février (via date_paiement), mais compté une seule fois dans le solde.
    const echeance = donnees.echeances_charges.find((e) => e.id === 'ech-chg-1');
    if (!echeance) throw new Error('fixture incomplète');
    echeance.date_paiement = '2026-02-18';
    const tb = calculeTableauDeBord(donnees, MOIS_EXEMPLE);
    expect(tb.charges_payees).toBe(830 + 800);
    expect(tb.solde).toBe(4365);
  });

  it('§3.1 : un mouvement payé le jour de date_reference n’est pas compté (règle >)', () => {
    const donnees: DonneesComplete = {
      ...donneesVides(),
      compte: {
        id: 'c',
        nom: 'Compte principal',
        solde_initial: 100,
        date_reference: '2026-02-01',
        monnaie: 'EUR',
        seuil_journee_charge: null,
        created_at: '',
      },
      depenses: [
        {
          id: 'd1',
          libelle: 'Courses',
          montant: 30,
          categorie_id: 'x',
          date_depense: '2026-02-01',
          statut: 'paye',
          date_paiement: '2026-02-01',
          note: null,
          created_at: '',
        },
      ],
    };
    // Le jour de la date de référence est déjà inclus dans solde_initial.
    const tb = calculeTableauDeBord(donnees, '2026-02');
    expect(tb.solde).toBe(100);

    // Strictement postérieur : le mouvement compte.
    const lendemain: DonneesComplete = {
      ...donnees,
      depenses: [{ ...donnees.depenses[0], date_paiement: '2026-02-02' }],
    };
    expect(calculeTableauDeBord(lendemain, '2026-02').solde).toBe(70);
  });

  it('§0.2 : le prévu n’impacte jamais le solde', () => {
    const donnees = fabriqueJeu310();
    const tb = calculeTableauDeBord(donnees, MOIS_EXEMPLE);
    // Voyage 600 € prévu non payé : dans depenses_prevues, pas dans le solde.
    expect(tb.depenses_prevues).toBe(1020);
    expect(tb.depenses_payees).toBe(420);
    expect(tb.solde).toBe(4365);
  });

  it('§7.1 : mois en cours partiel — le prévu couvre le mois entier', () => {
    const donnees = fabriqueJeu310();
    const tb = calculeTableauDeBord(donnees, '2026-02');
    // Netflix (28-02) est dans le prévu du mois même si "aujourd'hui" = 20-02.
    expect(tb.charges_prevues).toBe(885);
  });
});
