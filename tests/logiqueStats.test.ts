/**
 * Tests de la logique Statistiques (UI C3) : agrégats mensuels/annuels,
 * variations mois par mois, épargne cumulée et réalisée.
 */
import { describe, expect, it } from 'vitest';
import {
  agregatsParMois,
  anneesDisponibles,
  epargneCumuleeParMois,
  epargneRealiseeAnnee,
  totauxAnnuels,
  variationsSorties,
} from '../src/pages/logiqueStats';
import { donneesVides, type DonneesComplete } from '../src/types';

function jeu(): DonneesComplete {
  const d = donneesVides();
  d.categories = [
    { id: 'cat1', type: 'depense', nom: 'Alimentation', icone: null, couleur: null, est_predefinie: true, created_at: '' },
  ];
  d.revenus = [
    {
      id: 'rev-rec', libelle: 'Salaire', montant: 2000, categorie_id: 'cat1',
      est_recurrent: true, frequence_unite: 'mois', frequence_valeur: 1,
      date_debut: '2025-11-10', date_fin: null, statut: 'prevu', date_paiement: null,
      est_exceptionnel: false, note: null, created_at: '',
    },
  ];
  d.charges = [
    {
      id: 'chg', libelle: 'Loyer', montant: 800, categorie_id: 'cat1',
      frequence_unite: 'mois', frequence_valeur: 1, date_debut: '2026-01-05',
      date_fin: null, actif: true, moyen_paiement: null, note: null, created_at: '',
    },
  ];
  d.echeances_charges = [
    { id: 'ec1', charge_id: 'chg', date_echeance: '2026-01-05', montant: 800, statut: 'paye', date_paiement: '2026-01-05', created_at: '' },
    { id: 'ec2', charge_id: 'chg', date_echeance: '2026-02-05', montant: 800, statut: 'en_attente', date_paiement: null, created_at: '' },
  ];
  d.depenses = [
    { id: 'dep1', libelle: 'Courses', montant: 100, categorie_id: 'cat1', date_depense: '2026-01-15', statut: 'prevu', date_paiement: null, note: null, created_at: '' },
  ];
  d.mouvements_epargne = [
    { id: 'me1', objectif_id: null, type: 'versement', montant: 500, date_mouvement: '2026-01-20', statut: 'realise', libelle: null, created_at: '' },
    { id: 'me2', objectif_id: null, type: 'versement', montant: 200, date_mouvement: '2026-02-20', statut: 'prevu', libelle: null, created_at: '' },
    { id: 'me3', objectif_id: null, type: 'retrait', montant: 50, date_mouvement: '2026-03-10', statut: 'realise', libelle: null, created_at: '' },
  ];
  return d;
}

describe('agregatsParMois', () => {
  it('agrège prévu et réel par mois sur l’année', () => {
    const agregats = agregatsParMois(jeu(), 2026);
    expect(agregats).toHaveLength(12);
    const jan = agregats[0];
    expect(jan.revenus_prevus).toBe(2000);
    expect(jan.depenses_prevues).toBe(100);
    expect(jan.charges_prevues).toBe(800);
    expect(jan.sorties_prevues).toBe(900);
    const mars = agregats[2];
    // La charge récurrente non matérialisée est comptée par le template.
    expect(mars.charges_prevues).toBe(800);
    expect(mars.depenses_prevues).toBe(0);
  });
});

describe('totauxAnnuels', () => {
  it('additionne les 12 mois', () => {
    const totaux = totauxAnnuels(agregatsParMois(jeu(), 2026));
    expect(totaux.revenus_prevus).toBe(24000);
    expect(totaux.depenses_prevues).toBe(100);
    expect(totaux.charges_prevues).toBe(9600);
    expect(totaux.credits_prevus).toBe(0);
    expect(epargneRealiseeAnnee(jeu(), 2026)).toBe(450);
  });
});

describe('variationsSorties', () => {
  it('variation % des sorties vs mois précédent, null sans base', () => {
    const variations = variationsSorties(agregatsParMois(jeu(), 2026));
    expect(variations[0].variation).toBeNull();
    // Février : (800 − 900) / 900 = −11,11 %.
    expect(variations[1].variation).toBe(-11.11);
  });
});

describe('epargneCumuleeParMois', () => {
  it('cumule les réalisés (hors prévus) dans le temps', () => {
    const points = epargneCumuleeParMois(jeu(), 2026);
    expect(points[0].epargne).toBe(500); // janv. : +500 réalisé
    expect(points[1].epargne).toBe(500); // fév. : le +200 prévu ne compte pas
    expect(points[2].epargne).toBe(450); // mars : −50 retrait réalisé
    expect(points[11].epargne).toBe(450);
  });
});

describe('anneesDisponibles', () => {
  it('liste triée des années des données + année courante', () => {
    const annees = anneesDisponibles(jeu(), '2026-12-11');
    expect(annees).toEqual([2025, 2026]);
  });
});
