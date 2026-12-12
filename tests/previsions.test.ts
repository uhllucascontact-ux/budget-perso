import { describe, expect, it } from 'vitest';
import {
  calculeAgregatsPrevus,
  calculeJourneesFortes,
  calculePrevisions,
  calculeRevenuMensuelMoyen,
} from '../src/engine/previsions';
import { donneesVides, type DonneesComplete } from '../src/types';
import { fabriqueJeu310, MOIS_EXEMPLE } from './helpers/jeu310';

function base(): DonneesComplete {
  return {
    ...donneesVides(),
    compte: {
      id: 'c',
      nom: 'Compte principal',
      solde_initial: 1000,
      date_reference: '2026-01-01',
      monnaie: 'EUR',
      seuil_journee_charge: null,
      created_at: '',
    },
  };
}

describe('prévisions — §4.1 projection mois par mois', () => {
  const donnees = base();
  donnees.revenus.push({
    id: 'r1',
    libelle: 'Salaire',
    montant: 2500,
    categorie_id: 'x',
    est_recurrent: true,
    frequence_unite: 'mois',
    frequence_valeur: 1,
    date_debut: '2026-03-01',
    date_fin: null,
    statut: 'prevu',
    date_paiement: null,
    est_exceptionnel: false,
    note: null,
    created_at: '',
  });
  donnees.charges.push({
    id: 'c1',
    libelle: 'Loyer',
    montant: 800,
    categorie_id: 'x',
    frequence_unite: 'mois',
    frequence_valeur: 1,
    date_debut: '2026-03-05',
    date_fin: null,
    actif: true,
    moyen_paiement: null,
    note: null,
    created_at: '',
  });
  donnees.depenses.push({
    id: 'd1',
    libelle: 'Vacances',
    montant: 300,
    categorie_id: 'x',
    date_depense: '2026-04-10',
    statut: 'prevu',
    date_paiement: null,
    note: null,
    created_at: '',
  });
  donnees.mouvements_epargne.push(
    {
      id: 'm1',
      objectif_id: null,
      type: 'versement',
      montant: 100,
      date_mouvement: '2026-04-05',
      statut: 'prevu',
      libelle: null,
      created_at: '',
    },
    {
      id: 'm2',
      objectif_id: null,
      type: 'retrait',
      montant: 50,
      date_mouvement: '2026-05-05',
      statut: 'prevu',
      libelle: null,
      created_at: '',
    },
  );

  const lignes = calculePrevisions(donnees, {
    soldeCourant: 1000,
    moisCourant: '2026-03',
    horizon: 3,
  });

  it('structure : 3 lignes mensuelles consécutives', () => {
    expect(lignes.map((l) => l.mois)).toEqual(['2026-04', '2026-05', '2026-06']);
  });

  it('avril : 1 000 + 2 500 − 300 − 800 − 100 (versement épargne prévu) = 2 300', () => {
    expect(lignes[0].revenus_prevus).toBe(2500);
    expect(lignes[0].depenses_prevues).toBe(300);
    expect(lignes[0].charges_prevues).toBe(800);
    expect(lignes[0].versements_epargne_prevus).toBe(100);
    expect(lignes[0].solde_debut).toBe(1000);
    expect(lignes[0].solde_fin).toBe(2300);
  });

  it('mai : 2 300 + 2 500 − 800 + 50 (retrait épargne prévu) = 4 050', () => {
    expect(lignes[1].retraits_epargne_prevus).toBe(50);
    expect(lignes[1].solde_fin).toBe(4050);
  });

  it('juin : 4 050 + 2 500 − 800 = 5 750', () => {
    expect(lignes[2].solde_fin).toBe(5750);
  });

  it('§4.2 : aucun revenu n’est inventé — hors éléments planifiés, le solde stagne', () => {
    const vides = base();
    const projections = calculePrevisions(vides, {
      soldeCourant: 500,
      moisCourant: '2026-03',
      horizon: 4,
    });
    for (const ligne of projections) {
      expect(ligne.solde_fin).toBe(500);
      expect(ligne.revenus_prevus).toBe(0);
    }
  });
});

describe('prévisions — §4.1/§7.3 : crédits projetés jusqu’à la n-ième mensualité', () => {
  const donnees = base();
  donnees.credits.push({
    id: 'cr1',
    libelle: 'Prêt',
    capital_initial: 2400,
    taux_annuel: 0,
    duree_mois: 2,
    mensualite: 1200,
    premiere_mensualite: null,
    date_debut: '2026-04-15',
    statut: 'en_cours',
    created_at: '',
  });

  const lignes = calculePrevisions(donnees, {
    soldeCourant: 0,
    moisCourant: '2026-03',
    horizon: 3,
  });

  it('mensualités d’avril et mai, plus rien ensuite', () => {
    expect(lignes[0].credits_prevus).toBe(1200);
    expect(lignes[1].credits_prevus).toBe(1200);
    expect(lignes[2].credits_prevus).toBe(0);
    expect(lignes[2].solde_fin).toBe(-2400);
  });
});

describe('prévisions — pas de double comptage (échéances matérialisées)', () => {
  it('une échéance matérialisée remplace l’occurrence du template (snapshot)', () => {
    const donnees = base();
    donnees.revenus.push({
      id: 'r1',
      libelle: 'Salaire',
      montant: 2500,
      categorie_id: 'x',
      est_recurrent: true,
      frequence_unite: 'mois',
      frequence_valeur: 1,
      date_debut: '2026-01-01',
      date_fin: null,
      statut: 'prevu',
      date_paiement: null,
      est_exceptionnel: false,
      note: null,
      created_at: '',
    });
    // Échéance d'avril déjà matérialisée avec un montant antérieur (snapshot).
    donnees.echeances_revenus.push({
      id: 'e1',
      revenu_id: 'r1',
      date_echeance: '2026-04-01',
      montant: 2000,
      statut: 'en_attente',
      date_paiement: null,
      created_at: '',
    });

    const agr = calculeAgregatsPrevus(donnees, '2026-04');
    // 2 000 (snapshot) seulement : le template ne rajoute pas 2 500 une 2e fois.
    expect(agr.revenus_prevus).toBe(2000);
  });
});

describe('prévisions — §4.3 journées à forte charge', () => {
  const donnees = base();
  donnees.charges.push({
    id: 'c1',
    libelle: 'Loyer',
    montant: 800,
    categorie_id: 'x',
    frequence_unite: 'mois',
    frequence_valeur: 1,
    date_debut: '2026-04-05',
    date_fin: null,
    actif: true,
    moyen_paiement: null,
    note: null,
    created_at: '',
  });
  // §4.3 porte sur les tables d'échéances : l'échéance du 5 avril est matérialisée.
  donnees.echeances_charges.push({
    id: 'ec1',
    charge_id: 'c1',
    date_echeance: '2026-04-05',
    montant: 800,
    statut: 'en_attente',
    date_paiement: null,
    created_at: '',
  });
  donnees.depenses.push(
    {
      id: 'd1',
      libelle: 'Assurance',
      montant: 300,
      categorie_id: 'x',
      date_depense: '2026-04-05',
      statut: 'prevu',
      date_paiement: null,
      note: null,
      created_at: '',
    },
    {
      id: 'd2',
      libelle: 'Courses',
      montant: 120,
      categorie_id: 'x',
      date_depense: '2026-04-10',
      statut: 'prevu',
      date_paiement: null,
      note: null,
      created_at: '',
    },
  );

  it('seuil personnalisé : le 5 avril (800 + 300) dépasse 1 000 €, pas le 10 avril', () => {
    donnees.compte = {
      ...(donnees.compte ?? base().compte!),
      seuil_journee_charge: 1000,
    };
    const { seuil, jours } = calculeJourneesFortes(donnees, {
      debut: '2026-04-01',
      fin: '2026-04-30',
      moisCourant: '2026-04',
    });
    expect(seuil).toBe(1000);
    expect(jours).toEqual([{ date: '2026-04-05', sorties: 1100 }]);
  });

  it('seuil par défaut : 40 % du revenu mensuel moyen des 3 derniers mois', () => {
    const donneesAvecRevenus = base();
    donneesAvecRevenus.compte = { ...donneesAvecRevenus.compte!, seuil_journee_charge: null };
    for (const mois of ['2026-01', '2026-02', '2026-03']) {
      donneesAvecRevenus.revenus.push({
        id: `r-${mois}`,
        libelle: 'Salaire',
        montant: 2500,
        categorie_id: 'x',
        est_recurrent: false,
        frequence_unite: null,
        frequence_valeur: null,
        date_debut: `${mois}-01`,
        date_fin: null,
        statut: 'paye',
        date_paiement: `${mois}-01`,
        est_exceptionnel: false,
        note: null,
        created_at: '',
      });
    }
    expect(calculeRevenuMensuelMoyen(donneesAvecRevenus, '2026-04')).toBe(2500);

    const { seuil, jours } = calculeJourneesFortes(donneesAvecRevenus, {
      debut: '2026-04-01',
      fin: '2026-04-30',
      moisCourant: '2026-04',
    });
    expect(seuil).toBe(1000); // 40 % de 2 500
    expect(jours).toEqual([]);
  });
});

describe('prévisions — jeux réels', () => {
  it('§3.10 : les agrégats projetés du mois courant concordent avec le tableau de bord', () => {
    const donnees = fabriqueJeu310();
    const agr = calculeAgregatsPrevus(donnees, MOIS_EXEMPLE);
    expect(agr.depenses_prevues).toBe(1020);
    expect(agr.charges_prevues).toBe(885);
    expect(agr.credits_prevus).toBe(200);
  });
});
