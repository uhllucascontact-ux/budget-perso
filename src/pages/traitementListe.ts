/**
 * Logique pure des écrans de liste Revenus/Dépenses (SPEC-UI §4.3/§4.4) :
 * filtres période/catégorie/statut/type, recherche, tri, groupement par jour.
 * Fonctions sans DOM, couvertes par tests unitaires.
 */
import type { DateISO, Id, MoisISO, StatutMouvement } from '../types';
import {
  ajouteMoisAuMois,
  aujourdhui,
  compareDates,
  dernierJourDuMoisISO,
  estDansMois,
  moisDe,
  parseDate,
  parseMois,
  premierJourDuMois,
} from '../engine/dates';

export type Periode = 'mois' | 'trois-mois' | 'annee' | 'tout';
export type Tri = 'date-desc' | 'date-asc' | 'montant-desc' | 'montant-asc';
export type TypeOperation = 'tous' | 'recurrent' | 'ponctuel';

export interface FiltresListe {
  recherche: string;
  periode: Periode;
  categorieId: Id | 'tous';
  statut: StatutMouvement | 'tous';
  type: TypeOperation;
  tri: Tri;
}

export const FILTRES_VIDES: FiltresListe = {
  recherche: '',
  periode: 'mois',
  categorieId: 'tous',
  statut: 'tous',
  type: 'tous',
  tri: 'date-desc',
};

export const LIBELLES_PERIODES: Record<Periode, string> = {
  mois: 'Ce mois',
  'trois-mois': '3 derniers mois',
  annee: 'Cette année',
  tout: 'Tout',
};

export interface LigneFiltrable {
  id: Id;
  libelle: string;
  montant: number;
  categorie_id: Id;
  date: DateISO;
  statut: StatutMouvement;
  est_recurrent?: boolean;
}

/** Vrai si `date` tombe dans la période demandée (bornes calendaires). */
export function dateDansPeriode(date: DateISO, periode: Periode, moisCourant: MoisISO): boolean {
  switch (periode) {
    case 'tout':
      return true;
    case 'mois':
      return estDansMois(date, moisCourant);
    case 'trois-mois': {
      const debut = premierJourDuMois(ajouteMoisAuMois(moisCourant, -2));
      const fin = dernierJourDuMoisISO(moisCourant);
      return compareDates(date, debut) >= 0 && compareDates(date, fin) <= 0;
    }
    case 'annee':
      return parseDate(date).an === parseMois(moisCourant).an;
  }
}

/** Applique recherche + filtres, puis le tri demandé. */
export function filtreEtTrie<T extends LigneFiltrable>(
  lignes: T[],
  filtres: FiltresListe,
  moisCourant: MoisISO = moisDe(aujourdhui()),
): T[] {
  const recherche = filtres.recherche.trim().toLowerCase();
  const filtrees = lignes.filter((l) => {
    if (recherche !== '' && !l.libelle.toLowerCase().includes(recherche)) return false;
    if (!dateDansPeriode(l.date, filtres.periode, moisCourant)) return false;
    if (filtres.categorieId !== 'tous' && l.categorie_id !== filtres.categorieId) return false;
    if (filtres.statut !== 'tous' && l.statut !== filtres.statut) return false;
    if (filtres.type !== 'tous' && l.est_recurrent !== undefined) {
      if (filtres.type === 'recurrent' && !l.est_recurrent) return false;
      if (filtres.type === 'ponctuel' && l.est_recurrent) return false;
    }
    return true;
  });

  const compareDate = (a: T, b: T): number => compareDates(a.date, b.date);
  const compareMontant = (a: T, b: T): number => a.montant - b.montant;
  const comparateurs: Record<Tri, (a: T, b: T) => number> = {
    'date-desc': (a, b) => compareDate(b, a),
    'date-asc': compareDate,
    'montant-desc': (a, b) => compareMontant(b, a),
    'montant-asc': compareMontant,
  };
  return [...filtrees].sort(comparateurs[filtres.tri]);
}

export interface GroupeJour<T> {
  date: DateISO;
  lignes: T[];
}

/** Regroupe des lignes déjà triées par jour (ordre des groupes = ordre des lignes). */
export function groupeParJour<T extends { date: DateISO }>(lignes: T[]): Array<GroupeJour<T>> {
  const groupes: Array<GroupeJour<T>> = [];
  for (const ligne of lignes) {
    const dernier = groupes[groupes.length - 1];
    if (dernier !== undefined && dernier.date === ligne.date) {
      dernier.lignes.push(ligne);
    } else {
      groupes.push({ date: ligne.date, lignes: [ligne] });
    }
  }
  return groupes;
}

export function filtresModifies(filtres: FiltresListe): boolean {
  return (
    filtres.recherche.trim() !== '' ||
    filtres.periode !== FILTRES_VIDES.periode ||
    filtres.categorieId !== 'tous' ||
    filtres.statut !== 'tous' ||
    filtres.type !== 'tous'
  );
}
