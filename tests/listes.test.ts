/**
 * Tests de la logique des listes Revenus/Dépenses (filtres, tri, groupement).
 */
import { describe, expect, it } from 'vitest';
import type { EcheanceRevenu, Revenu } from '../src/types';
import {
  FILTRES_VIDES,
  construitLignesRevenus,
  dateDansPeriode,
  dateEcheancePourPeriode,
  filtresModifies,
  filtreEtTrie,
  groupeParJour,
  type FiltresListe,
  type LigneFiltrable,
} from '../src/pages/traitementListe';

const MOIS = '2026-12';

function ligne(surcharge: Partial<LigneFiltrable> & { id: string }): LigneFiltrable {
  return {
    libelle: 'Test',
    montant: 10,
    categorie_id: 'cat1',
    date: '2026-12-10',
    statut: 'prevu',
    est_recurrent: false,
    ...surcharge,
  };
}

function filtres(surcharge: Partial<FiltresListe> = {}): FiltresListe {
  return { ...FILTRES_VIDES, ...surcharge };
}

describe('dateDansPeriode', () => {
  it('mois : accepte le mois courant, refuse les autres', () => {
    expect(dateDansPeriode('2026-12-01', 'mois', MOIS)).toBe(true);
    expect(dateDansPeriode('2026-12-31', 'mois', MOIS)).toBe(true);
    expect(dateDansPeriode('2027-01-01', 'mois', MOIS)).toBe(false);
    expect(dateDansPeriode('2026-11-30', 'mois', MOIS)).toBe(false);
  });

  it('trois-mois : couvre les 3 mois calendaires glissants', () => {
    expect(dateDansPeriode('2026-10-01', 'trois-mois', MOIS)).toBe(true);
    expect(dateDansPeriode('2026-12-31', 'trois-mois', MOIS)).toBe(true);
    expect(dateDansPeriode('2026-09-30', 'trois-mois', MOIS)).toBe(false);
  });

  it('annee : borne à l’année civile, tout accepte tout', () => {
    expect(dateDansPeriode('2026-01-15', 'annee', MOIS)).toBe(true);
    expect(dateDansPeriode('2025-12-31', 'annee', MOIS)).toBe(false);
    expect(dateDansPeriode('2025-06-01', 'tout', MOIS)).toBe(true);
  });
});

describe('filtreEtTrie', () => {
  const lignes = [
    ligne({ id: 'a', libelle: 'Salaire', date: '2026-12-01', montant: 2000, statut: 'paye', est_recurrent: true }),
    ligne({ id: 'b', libelle: 'Prime', date: '2026-12-15', montant: 300, categorie_id: 'cat2' }),
    ligne({ id: 'c', libelle: 'Vente', date: '2026-11-20', montant: 50 }),
    ligne({ id: 'd', libelle: 'Remboursement', date: '2026-12-05', montant: 120, categorie_id: 'cat2', statut: 'paye' }),
  ];

  it('filtre par période', () => {
    const resultat = filtreEtTrie(lignes, filtres({ periode: 'mois' }), MOIS);
    expect(resultat.map((l) => l.id).sort()).toEqual(['a', 'b', 'd']);
  });

  it('filtre par recherche insensible à la casse sur le libellé', () => {
    const resultat = filtreEtTrie(lignes, filtres({ periode: 'tout', recherche: 'sala' }), MOIS);
    expect(resultat.map((l) => l.id)).toEqual(['a']);
  });

  it('filtre par catégorie et par statut', () => {
    const resultat = filtreEtTrie(
      lignes,
      filtres({ periode: 'tout', categorieId: 'cat2', statut: 'paye' }),
      MOIS,
    );
    expect(resultat.map((l) => l.id)).toEqual(['d']);
  });

  it('filtre par type (récurrent / ponctuel)', () => {
    const recurrents = filtreEtTrie(lignes, filtres({ periode: 'tout', type: 'recurrent' }), MOIS);
    const ponctuels = filtreEtTrie(lignes, filtres({ periode: 'tout', type: 'ponctuel' }), MOIS);
    expect(recurrents.map((l) => l.id)).toEqual(['a']);
    expect(ponctuels.map((l) => l.id).sort()).toEqual(['b', 'c', 'd']);
  });

  it('trie par date et par montant dans les deux sens', () => {
    const parDateDesc = filtreEtTrie(lignes, filtres({ periode: 'tout', tri: 'date-desc' }), MOIS);
    expect(parDateDesc.map((l) => l.id)).toEqual(['b', 'd', 'a', 'c']);

    const parMontantAsc = filtreEtTrie(lignes, filtres({ periode: 'tout', tri: 'montant-asc' }), MOIS);
    expect(parMontantAsc.map((l) => l.id)).toEqual(['c', 'd', 'b', 'a']);
  });
});

describe('groupeParJour', () => {
  it('regroupe les lignes d’une même journée dans l’ordre', () => {
    const groupes = groupeParJour([
      ligne({ id: 'a', date: '2026-12-15' }),
      ligne({ id: 'b', date: '2026-12-15' }),
      ligne({ id: 'c', date: '2026-12-01' }),
    ]);
    expect(groupes).toHaveLength(2);
    expect(groupes[0].date).toBe('2026-12-15');
    expect(groupes[0].lignes.map((l) => l.id)).toEqual(['a', 'b']);
    expect(groupes[1].date).toBe('2026-12-01');
  });
});

describe('filtresModifies', () => {
  it('détecte tout écart aux valeurs par défaut', () => {
    expect(filtresModifies(FILTRES_VIDES)).toBe(false);
    expect(filtresModifies(filtres({ recherche: '  x  ' }))).toBe(true);
    expect(filtresModifies(filtres({ periode: 'tout' }))).toBe(true);
    expect(filtresModifies(filtres({ categorieId: 'cat1' }))).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Revenus récurrents : visibilité par couverture de la période et datation par
// une échéance réelle (régression « revenu récurrent absent de /revenus »).
// ---------------------------------------------------------------------------

function revenu(surcharge: Partial<Revenu> & { id: string }): Revenu {
  return {
    libelle: 'Salaire',
    montant: 2000,
    categorie_id: 'cat1',
    est_recurrent: true,
    frequence_unite: 'mois',
    frequence_valeur: 1,
    date_debut: '2026-09-15',
    date_fin: null,
    statut: 'prevu',
    date_paiement: null,
    est_exceptionnel: false,
    note: null,
    created_at: '2026-09-01T00:00:00',
    ...surcharge,
  };
}

function echeance(
  revenuId: string,
  date: string,
  surcharge: Partial<EcheanceRevenu> = {},
): EcheanceRevenu {
  return {
    id: `ech-${revenuId}-${date}`,
    revenu_id: revenuId,
    date_echeance: date,
    montant: 2000,
    statut: 'en_attente',
    date_paiement: null,
    created_at: '2026-09-01T00:00:00',
    ...surcharge,
  };
}

const SALAIRE = revenu({ id: 'r1' });
const ECHEANCES_SALAIRE = ['2026-09-15', '2026-10-15', '2026-11-15', '2026-12-15'].map((d) =>
  echeance('r1', d),
);

describe('revenus récurrents dans les listes', () => {
  it('visible dans un mois postérieur à date_debut, daté de l’échéance du mois', () => {
    const lignes = construitLignesRevenus([SALAIRE], ECHEANCES_SALAIRE, 'mois', '2026-12');
    expect(lignes[0].date).toBe('2026-12-15');
    expect(ECHEANCES_SALAIRE.map((e) => e.date_echeance)).toContain(lignes[0].date);

    const resultat = filtreEtTrie(lignes, filtres({ periode: 'mois' }), '2026-12');
    expect(resultat.map((l) => l.id)).toEqual(['r1']);
    expect(resultat[0].date).toBe('2026-12-15');
  });

  it('visible dès le mois de date_debut', () => {
    const resultat = filtreEtTrie(
      construitLignesRevenus([SALAIRE], ECHEANCES_SALAIRE, 'mois', '2026-09'),
      filtres({ periode: 'mois' }),
      '2026-09',
    );
    expect(resultat.map((l) => l.id)).toEqual(['r1']);
    expect(resultat[0].date).toBe('2026-09-15');
  });

  it('invisible avant date_debut', () => {
    const futur = revenu({ id: 'r2', date_debut: '2027-01-10' });
    const resultat = filtreEtTrie(
      construitLignesRevenus([futur], [], 'mois', '2026-12'),
      filtres({ periode: 'mois' }),
      '2026-12',
    );
    expect(resultat).toEqual([]);
  });

  it('invisible après date_fin', () => {
    const termine = revenu({ id: 'r3', date_fin: '2026-10-31' });
    const echeances = ['2026-09-15', '2026-10-15'].map((d) => echeance('r3', d));

    const octobre = filtreEtTrie(
      construitLignesRevenus([termine], echeances, 'mois', '2026-10'),
      filtres({ periode: 'mois' }),
      '2026-10',
    );
    expect(octobre.map((l) => l.id)).toEqual(['r3']);

    const decembre = filtreEtTrie(
      construitLignesRevenus([termine], echeances, 'mois', '2026-12'),
      filtres({ periode: 'mois' }),
      '2026-12',
    );
    expect(decembre).toEqual([]);
  });

  it('un revenu ponctuel hors du mois reste filtré', () => {
    const prime = revenu({
      id: 'p1',
      libelle: 'Prime',
      est_recurrent: false,
      frequence_unite: null,
      frequence_valeur: null,
      date_debut: '2026-11-20',
    });
    const decembre = construitLignesRevenus([prime], [], 'mois', '2026-12');
    expect(filtreEtTrie(decembre, filtres({ periode: 'mois' }), '2026-12')).toEqual([]);

    const novembre = construitLignesRevenus([prime], [], 'mois', '2026-11');
    expect(
      filtreEtTrie(novembre, filtres({ periode: 'mois' }), '2026-11').map((l) => l.id),
    ).toEqual(['p1']);
  });

  it('la date affichée est toujours une échéance réelle du revenu', () => {
    // Récurrence hebdomadaire : une seule ligne, datée d'une vraie échéance.
    const hebdo = revenu({
      id: 'r4',
      frequence_unite: 'semaines',
      frequence_valeur: 1,
      date_debut: '2026-12-02',
    });
    const echeances = ['2026-12-02', '2026-12-09', '2026-12-16', '2026-12-23'].map((d) =>
      echeance('r4', d),
    );
    const lignes = construitLignesRevenus([hebdo], echeances, 'mois', '2026-12');
    expect(lignes).toHaveLength(1);
    expect(echeances.map((e) => e.date_echeance)).toContain(lignes[0].date);

    // Sur une période large, l'échéance du mois affiché est préférée à une
    // échéance plus proche du début de mois mais dans un mois voisin.
    const choisie = dateEcheancePourPeriode(
      { date_debut: '2026-10-01', date_fin: null },
      ['2026-11-28', '2026-12-31'],
      'trois-mois',
      '2026-12',
    );
    expect(choisie).toBe('2026-12-31');
  });

  it('retombe sur date_debut si aucune échéance n’est matérialisée dans la période', () => {
    const lignes = construitLignesRevenus(
      [SALAIRE],
      [echeance('r1', '2026-09-15')],
      'mois',
      '2026-12',
    );
    expect(lignes[0].date).toBe('2026-09-15');
    const resultat = filtreEtTrie(lignes, filtres({ periode: 'mois' }), '2026-12');
    expect(resultat.map((l) => l.id)).toEqual(['r1']);
  });

  it('n’a aucun impact sur les montants et reste cohérent pour totaux et groupement', () => {
    // Snapshot d'échéance divergent : la ligne garde le montant du revenu parent.
    const echeances = [echeance('r1', '2026-12-15', { montant: 2500 })];
    const prime = revenu({
      id: 'p1',
      libelle: 'Prime',
      montant: 300,
      est_recurrent: false,
      frequence_unite: null,
      frequence_valeur: null,
      date_debut: '2026-12-15',
    });
    const lignes = filtreEtTrie(
      construitLignesRevenus([SALAIRE, prime], echeances, 'mois', '2026-12'),
      filtres({ periode: 'mois' }),
      '2026-12',
    );
    expect(lignes.map((l) => [l.id, l.montant])).toEqual([
      ['r1', 2000],
      ['p1', 300],
    ]);
    // Une seule ligne par revenu : le total affiché compte le revenu une fois.
    expect(lignes.reduce((s, l) => s + l.montant, 0)).toBe(2300);
    // Le groupement par jour utilise la date d'échéance affichée.
    const groupes = groupeParJour(lignes);
    expect(groupes).toHaveLength(1);
    expect(groupes[0].date).toBe('2026-12-15');
  });
});
