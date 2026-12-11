/**
 * Tests de la logique des listes Revenus/Dépenses (filtres, tri, groupement).
 */
import { describe, expect, it } from 'vitest';
import {
  FILTRES_VIDES,
  dateDansPeriode,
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
