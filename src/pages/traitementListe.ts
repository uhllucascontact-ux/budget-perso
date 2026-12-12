/**
 * Logique pure des écrans de liste Revenus/Dépenses (SPEC-UI §4.3/§4.4) :
 * filtres période/catégorie/statut/type, recherche, tri, groupement par jour.
 * Fonctions sans DOM, couvertes par tests unitaires.
 */
import type { DateISO, EcheanceRevenu, Id, MoisISO, Revenu, StatutMouvement } from '../types';
import {
  ajouteMoisAuMois,
  aujourdhui,
  compareDates,
  dernierJourDuMoisISO,
  diffJours,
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
  /** Date d'affichage : pour un récurrent, une échéance réelle de la période. */
  date: DateISO;
  statut: StatutMouvement;
  est_recurrent?: boolean;
  /**
   * Bornes de récurrence (renseignées pour une ligne récurrente). La
   * visibilité d'une telle ligne se juge sur la couverture de la période
   * (cf. `recurrenceCouvrePeriode`), pas sur sa date d'affichage.
   */
  recurrence?: BornesRecurrence;
}

/** Bornes d'une récurrence (§2.1) — `date_fin` nulle = sans fin. */
export interface BornesRecurrence {
  date_debut: DateISO;
  date_fin: DateISO | null;
}

/**
 * Bornes calendaires de la période (incluses), ou `null` pour « tout »
 * (période illimitée).
 */
export function bornesPeriode(
  periode: Periode,
  moisCourant: MoisISO,
): { debut: DateISO; fin: DateISO } | null {
  switch (periode) {
    case 'tout':
      return null;
    case 'mois':
      return { debut: premierJourDuMois(moisCourant), fin: dernierJourDuMoisISO(moisCourant) };
    case 'trois-mois':
      return {
        debut: premierJourDuMois(ajouteMoisAuMois(moisCourant, -2)),
        fin: dernierJourDuMoisISO(moisCourant),
      };
    case 'annee': {
      const { an } = parseMois(moisCourant);
      return { debut: `${an}-01-01`, fin: `${an}-12-31` };
    }
  }
}

/**
 * Vrai si la récurrence couvre la période filtrée : elle a commencé avant la
 * fin de période et n'est pas terminée avant son début (date_debut ≤ fin de
 * période ET (date_fin nulle OU date_fin ≥ début de période)). Un revenu
 * récurrent se juge ainsi sur sa récurrence, jamais sur son seul `date_debut` :
 * sinon il disparaît de la liste dès que son mois de début est passé.
 */
export function recurrenceCouvrePeriode(
  recurrence: BornesRecurrence,
  periode: Periode,
  moisCourant: MoisISO,
): boolean {
  const bornes = bornesPeriode(periode, moisCourant);
  if (bornes === null) return true;
  return (
    compareDates(recurrence.date_debut, bornes.fin) <= 0 &&
    (recurrence.date_fin === null || compareDates(recurrence.date_fin, bornes.debut) >= 0)
  );
}

/**
 * Date d'affichage d'un revenu récurrent dans la période filtrée.
 * Règle : une échéance réelle (issue de `echeances_revenus`) située dans la
 * période — idéalement celle du mois affiché, sinon la plus proche du mois
 * affiché (à égalité, la plus ancienne ; choix déterministe). La date n'est
 * jamais inventée : elle existe toujours dans `echeances_revenus`.
 * Fallback : si aucune échéance n'est matérialisée dans la période alors que
 * la récurrence est active (horizon de génération des échéances non atteint),
 * on retient `date_debut` plutôt que d'inventer une date.
 */
export function dateEcheancePourPeriode(
  recurrence: BornesRecurrence,
  datesEcheances: DateISO[],
  periode: Periode,
  moisCourant: MoisISO,
): DateISO {
  const bornes = bornesPeriode(periode, moisCourant);
  const dansPeriode = datesEcheances.filter(
    (d) =>
      (bornes === null || compareDates(d, bornes.debut) >= 0) &&
      (bornes === null || compareDates(d, bornes.fin) <= 0),
  );
  if (dansPeriode.length === 0) return recurrence.date_debut;
  const retenues = dansPeriode.filter((d) => estDansMois(d, moisCourant));
  const candidates = retenues.length > 0 ? retenues : dansPeriode;
  const reference = premierJourDuMois(moisCourant);
  return candidates.reduce((meilleure, d) => {
    const distD = Math.abs(diffJours(reference, d));
    const distMeilleure = Math.abs(diffJours(reference, meilleure));
    if (distD < distMeilleure) return d;
    if (distD === distMeilleure && compareDates(d, meilleure) < 0) return d;
    return meilleure;
  });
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
    // Un récurrent se juge sur la couverture de la période par sa récurrence ;
    // un ponctuel (ou une ligne sans bornes connues) sur sa date.
    const dansPeriode =
      l.est_recurrent === true
        ? recurrenceCouvrePeriode(
            l.recurrence ?? { date_debut: l.date, date_fin: null },
            filtres.periode,
            moisCourant,
          )
        : dateDansPeriode(l.date, filtres.periode, moisCourant);
    if (!dansPeriode) return false;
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

export interface LigneRevenu extends LigneFiltrable {
  original: Revenu;
  estRecurrent: boolean;
}

/**
 * Lignes de l'écran Revenus : un revenu ponctuel est daté de sa date ; un
 * revenu récurrent est daté d'une échéance réelle de la période (cf.
 * `dateEcheancePourPeriode`) et porte ses bornes de récurrence pour que
 * `filtreEtTrie` applique la visibilité par couverture. Le montant reste
 * celui du revenu parent : simple fix d'affichage, aucun impact sur les montants.
 */
export function construitLignesRevenus(
  revenus: Revenu[],
  echeancesRevenus: EcheanceRevenu[],
  periode: Periode,
  moisCourant: MoisISO,
): LigneRevenu[] {
  const datesParRevenu = new Map<Id, DateISO[]>();
  for (const e of echeancesRevenus) {
    const dates = datesParRevenu.get(e.revenu_id);
    if (dates !== undefined) dates.push(e.date_echeance);
    else datesParRevenu.set(e.revenu_id, [e.date_echeance]);
  }
  return revenus.map((r) => {
    const recurrence: BornesRecurrence = { date_debut: r.date_debut, date_fin: r.date_fin };
    return {
      id: r.id,
      libelle: r.libelle,
      montant: r.montant,
      categorie_id: r.categorie_id,
      date: r.est_recurrent
        ? dateEcheancePourPeriode(recurrence, datesParRevenu.get(r.id) ?? [], periode, moisCourant)
        : r.date_debut,
      statut: r.statut,
      est_recurrent: r.est_recurrent,
      estRecurrent: r.est_recurrent,
      recurrence: r.est_recurrent ? recurrence : undefined,
      original: r,
    };
  });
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
