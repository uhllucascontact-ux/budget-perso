/**
 * Tests de la logique Calendrier (UI C3) : agrégation multi-types, absence de
 * double comptage, bornes de plage, prochains mouvements, journées fortes §4.3.
 */
import { describe, expect, it } from 'vitest';
import {
  joursFortes,
  mouvementsDuJour,
  mouvementsParJour,
  prochainesMouvements,
} from '../src/pages/logiqueCalendrier';
import { donneesVides, type DonneesComplete } from '../src/types';

function jeu(): DonneesComplete {
  const d = donneesVides();
  d.compte = {
    id: 'cmp',
    nom: 'Compte',
    solde_initial: 1000,
    date_reference: '2026-01-01',
    monnaie: 'EUR',
    seuil_journee_charge: null,
    created_at: '',
  };
  d.categories = [
    { id: 'cat1', type: 'depense', nom: 'Alimentation', icone: null, couleur: null, est_predefinie: true, created_at: '' },
    { id: 'cat2', type: 'revenu', nom: 'Salaire', icone: null, couleur: null, est_predefinie: true, created_at: '' },
  ];
  // Revenu récurrent (template) + son échéance du 10/02.
  d.revenus = [
    {
      id: 'rev-rec', libelle: 'Salaire', montant: 2000, categorie_id: 'cat2',
      est_recurrent: true, frequence_unite: 'mois', frequence_valeur: 1,
      date_debut: '2025-11-10', date_fin: null, statut: 'prevu', date_paiement: null,
      est_exceptionnel: false, note: null, created_at: '',
    },
    {
      id: 'rev-ponct', libelle: 'Prime', montant: 300, categorie_id: 'cat2',
      est_recurrent: false, frequence_unite: null, frequence_valeur: null,
      date_debut: '2026-02-10', date_fin: null, statut: 'prevu', date_paiement: null,
      est_exceptionnel: false, note: null, created_at: '',
    },
  ];
  d.echeances_revenus = [
    { id: 'er1', revenu_id: 'rev-rec', date_echeance: '2026-02-10', montant: 2000, statut: 'en_attente', date_paiement: null, created_at: '' },
    { id: 'er2', revenu_id: 'rev-rec', date_echeance: '2026-03-10', montant: 2000, statut: 'paye', date_paiement: '2026-03-10', created_at: '' },
  ];
  d.charges = [
    {
      id: 'chg', libelle: 'Loyer', montant: 800, categorie_id: 'cat1',
      frequence_unite: 'mois', frequence_valeur: 1, date_debut: '2026-01-05',
      date_fin: null, actif: true, moyen_paiement: null, note: null, created_at: '',
    },
  ];
  d.echeances_charges = [
    { id: 'ec1', charge_id: 'chg', date_echeance: '2026-02-05', montant: 800, statut: 'en_attente', date_paiement: null, created_at: '' },
    { id: 'ec2', charge_id: 'chg', date_echeance: '2026-02-10', montant: 800, statut: 'en_attente', date_paiement: null, created_at: '' },
  ];
  d.credits = [
    {
      id: 'cr', libelle: 'Prêt', capital_initial: 10000, taux_annuel: 0,
      duree_mois: 10, mensualite: 1000, premiere_mensualite: null, date_debut: '2026-01-15', statut: 'en_cours', created_at: '',
    },
  ];
  d.echeances_credits = [
    { id: 'ecr1', credit_id: 'cr', date_echeance: '2026-02-15', mensualite: 1000, statut: 'en_attente', date_paiement: null, crd_apres: 9000, created_at: '' },
  ];
  d.depenses = [
    { id: 'dep1', libelle: 'Courses', montant: 50, categorie_id: 'cat1', date_depense: '2026-02-10', statut: 'prevu', date_paiement: null, note: null, created_at: '' },
  ];
  d.mouvements_epargne = [
    { id: 'me1', objectif_id: null, type: 'versement', montant: 100, date_mouvement: '2026-02-10', statut: 'prevu', libelle: null, created_at: '' },
    { id: 'me2', objectif_id: null, type: 'versement', montant: 999, date_mouvement: '2026-02-10', statut: 'realise', libelle: null, created_at: '' },
  ];
  return d;
}

describe('mouvementsDuJour — agrégation multi-types', () => {
  it('un jour cumule revenus, dépenses, charges, crédits et épargne prévue', () => {
    const m = mouvementsDuJour(jeu(), '2026-02-10');
    expect(m.map((x) => x.type)).toEqual(['revenu', 'revenu', 'depense', 'charge', 'epargne']);
    expect(m.find((x) => x.id === 'revenu-rev-ponct')?.sens).toBe('entree');
    expect(m.find((x) => x.id === 'depense-dep1')?.sens).toBe('sortie');
    expect(m.find((x) => x.id === 'epargne-me1')?.sens).toBe('epargne');
  });

  it('anti-doublon : un revenu récurrent ne compte que par son échéance', () => {
    const m = mouvementsDuJour(jeu(), '2026-02-10');
    const revenus = m.filter((x) => x.type === 'revenu');
    // L'échéance er1 (Salaire) et le ponctuel Prime — le template rev-rec absent.
    expect(revenus).toHaveLength(2);
    expect(revenus.some((x) => x.id === 'revenu-rev-rec')).toBe(false);
  });

  it('un mouvement d’épargne réalisé n’apparaît pas (seuls les prévus)', () => {
    const m = mouvementsDuJour(jeu(), '2026-02-10');
    expect(m.some((x) => x.id === 'epargne-me2')).toBe(false);
    expect(m.some((x) => x.id === 'epargne-me1')).toBe(true);
  });

  it('statuts normalisés : en_attente → prevu', () => {
    const m = mouvementsDuJour(jeu(), '2026-02-10');
    expect(m.find((x) => x.id === 'ech-charge-ec2')?.statut).toBe('prevu');
  });
});

describe('mouvementsParJour', () => {
  it('borne la plage et groupe par jour', () => {
    const parJour = mouvementsParJour(jeu(), '2026-02-01', '2026-02-28');
    expect([...parJour.keys()].sort()).toEqual(['2026-02-05', '2026-02-10', '2026-02-15']);
    expect(parJour.get('2026-02-15')?.map((x) => x.type)).toEqual(['credit']);
  });

  it('exclut les jours hors plage', () => {
    const parJour = mouvementsParJour(jeu(), '2026-03-01', '2026-03-31');
    expect([...parJour.keys()]).toEqual(['2026-03-10']);
  });
});

describe('prochainesMouvements', () => {
  it('trie par date, exclut les soldés et limite le nombre', () => {
    const prochains = prochainesMouvements(jeu(), '2026-02-01', 10);
    // 05/02 : 1 charge ; 10/02 : 5 mouvements ; 15/02 : 1 mensualité.
    expect(prochains).toHaveLength(7);
    expect(prochains.map((x) => x.date)).toEqual([
      '2026-02-05',
      '2026-02-10', '2026-02-10', '2026-02-10', '2026-02-10', '2026-02-10',
      '2026-02-15',
    ]);
    // L’échéance er2 (payée, mars) est exclue.
    expect(prochains.some((x) => x.id === 'ech-revenu-er2')).toBe(false);
    expect(prochainesMouvements(jeu(), '2026-02-01', 2)).toHaveLength(2);
  });
});

describe('joursFortes — §4.3 (seuil 40 % du revenu mensuel moyen)', () => {
  it('signale un jour dont les sorties dépassent strictement le seuil', () => {
    // Revenu mensuel moyen (nov. 2025, déc. 2025, janv. 2026) = 2000 → seuil 800.
    // 05/02 : 800 de sorties = seuil, non strictement supérieur → non signalé ;
    // 10/02 : 850 ; 15/02 : 1000 → signalés.
    const forts = joursFortes(jeu(), {
      debut: '2026-02-01',
      fin: '2026-02-28',
      moisCourant: '2026-02',
    });
    expect(forts.has('2026-02-05')).toBe(false);
    expect(forts.has('2026-02-10')).toBe(true);
    expect(forts.has('2026-02-15')).toBe(true);
  });
});
