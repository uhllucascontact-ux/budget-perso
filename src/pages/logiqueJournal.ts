/**
 * Logique pure du Journal des opérations (design/SPEC-JOURNAL) :
 * agrégation toutes natures (via `logiqueCalendrier`, sans double comptage),
 * normalisation des statuts, filtres/tri/groupement, matrice d'actions §5.2 et
 * filtres de la section « Supprimé ».
 */
import type { DonneesComplete, MoisISO, Suppression } from '../types';
import { compareDates } from '../engine/dates';
import { dateDansPeriode, groupeParJour, type Periode, type Tri } from './traitementListe';
import { tousLesMouvements, type MouvementJour, type TypeMouvementJour } from './logiqueCalendrier';

export type LigneJournal = MouvementJour;
export type { Periode, Tri };

/** Statut de présentation du Journal (§2.3) : payé/reçu/réalisé → « paye ». */
export type StatutJournal = 'paye' | 'a-payer' | 'ignore';

export function statutJournal(m: { statut: 'prevu' | 'paye' | 'ignore' }): StatutJournal {
  if (m.statut === 'paye') return 'paye';
  if (m.statut === 'ignore') return 'ignore';
  return 'a-payer';
}

// ---------------------------------------------------------------------------
// Filtres et tri (§2.3)
// ---------------------------------------------------------------------------

export interface FiltresJournal {
  recherche: string;
  type: TypeMouvementJour | 'tous';
  statut: StatutJournal | 'tous';
  periode: Periode;
  tri: Tri;
}

/** Le Journal est un écran de consultation : période « Tout » par défaut. */
export const FILTRES_JOURNAL_VIDES: FiltresJournal = {
  recherche: '',
  type: 'tous',
  statut: 'tous',
  periode: 'tout',
  tri: 'date-desc',
};

export function filtresJournalModifies(f: FiltresJournal): boolean {
  return (
    f.recherche.trim() !== '' ||
    f.type !== 'tous' ||
    f.statut !== 'tous' ||
    f.periode !== FILTRES_JOURNAL_VIDES.periode ||
    f.tri !== FILTRES_JOURNAL_VIDES.tri
  );
}

/** Toutes les opérations (toutes natures, tous statuts) sans double comptage. */
export function lignesJournal(donnees: DonneesComplete): LigneJournal[] {
  return tousLesMouvements(donnees);
}

export function filtreEtTrieJournal(
  lignes: LigneJournal[],
  filtres: FiltresJournal,
  moisCourant: MoisISO,
): LigneJournal[] {
  const recherche = filtres.recherche.trim().toLowerCase();
  const filtrees = lignes.filter((l) => {
    if (recherche !== '' && !l.libelle.toLowerCase().includes(recherche)) return false;
    if (filtres.type !== 'tous' && l.type !== filtres.type) return false;
    if (filtres.statut !== 'tous' && statutJournal(l) !== filtres.statut) return false;
    return dateDansPeriode(l.date, filtres.periode, moisCourant);
  });

  const comparateurs: Record<Tri, (a: LigneJournal, b: LigneJournal) => number> = {
    'date-desc': (a, b) => compareDates(b.date, a.date),
    'date-asc': (a, b) => compareDates(a.date, b.date),
    'montant-desc': (a, b) => b.montant - a.montant,
    'montant-asc': (a, b) => a.montant - b.montant,
  };
  return [...filtrees].sort(comparateurs[filtres.tri]);
}

/** Regroupement par jour (libellés « Aujourd'hui »/« Hier »/date gérés par l'écran). */
export function groupesJournal(lignes: LigneJournal[]): Array<{ date: string; lignes: LigneJournal[] }> {
  return groupeParJour(lignes);
}

// ---------------------------------------------------------------------------
// Matrice d'actions (§5.2) — déterministe, testable
// ---------------------------------------------------------------------------

export type ActionJournal =
  | 'modifier'
  | 'marquer_paye'
  | 'marquer_a_payer'
  | 'annuler_paiement'
  | 'supprimer';

/**
 * Actions d'une ligne, dans l'ordre d'affichage du menu (§5.2) :
 * Modifier → Marquer payé/à payer → Annuler le paiement → Supprimer (dernier).
 * Règles : jamais de « Supprimer » sur une échéance (§6.3) ; « Annuler le
 * paiement » uniquement sur une échéance payée ; action « Ignorer » abandonnée.
 */
export function actionsPossibles(l: LigneJournal): ActionJournal[] {
  const actions: ActionJournal[] = ['modifier'];

  if (l.estEcheance) {
    if (l.statut === 'paye') {
      actions.push('annuler_paiement');
    } else if (l.statut === 'prevu') {
      actions.push('marquer_paye');
    }
    // statut 'ignore' : aucune action de marquage (arbitrage « Ignorer » abandonné).
    return actions;
  }

  // Lignes directes : revenu ponctuel, dépense, mouvement d'épargne.
  if (l.statut === 'ignore') return actions;
  actions.push(l.statut === 'paye' ? 'marquer_a_payer' : 'marquer_paye');
  actions.push('supprimer');
  return actions;
}

/** Libellé d'une action, adapté à la nature (glossaire §6). */
export function libelleAction(action: ActionJournal, l: LigneJournal): string {
  switch (action) {
    case 'modifier':
      return 'Modifier';
    case 'marquer_paye':
      return l.type === 'revenu' ? 'Marquer reçu' : l.type === 'epargne' ? 'Marquer réalisé' : 'Marquer payé';
    case 'marquer_a_payer':
      return l.type === 'epargne' ? 'Marquer à faire' : 'Marquer à payer';
    case 'annuler_paiement':
      return 'Annuler le paiement';
    case 'supprimer':
      return 'Supprimer';
  }
}

// ---------------------------------------------------------------------------
// Section « Supprimé » (§3)
// ---------------------------------------------------------------------------

/** Le type de filtre du Journal pour une suppression (objectif → épargne). */
export function typeDeSuppression(s: Suppression): TypeMouvementJour {
  return s.nature === 'objectif' || s.nature === 'mouvement_epargne' ? 'epargne' : s.nature;
}

export interface FiltresSupprime {
  recherche: string;
  type: TypeMouvementJour | 'tous';
  tri: 'date-desc' | 'date-asc' | 'montant-desc' | 'montant-asc';
}

export const FILTRES_SUPPRIME_VIDES: FiltresSupprime = {
  recherche: '',
  type: 'tous',
  tri: 'date-desc',
};

export function filtreSuppressions(liste: Suppression[], filtres: FiltresSupprime): Suppression[] {
  const recherche = filtres.recherche.trim().toLowerCase();
  const filtrees = liste.filter((s) => {
    if (recherche !== '' && !s.libelle.toLowerCase().includes(recherche)) return false;
    return filtres.type === 'tous' || typeDeSuppression(s) === filtres.type;
  });
  const comparateurs: Record<FiltresSupprime['tri'], (a: Suppression, b: Suppression) => number> = {
    'date-desc': (a, b) => compareDates(b.date_suppression, a.date_suppression),
    'date-asc': (a, b) => compareDates(a.date_suppression, b.date_suppression),
    'montant-desc': (a, b) => b.montant - a.montant,
    'montant-asc': (a, b) => a.montant - b.montant,
  };
  return [...filtrees].sort(comparateurs[filtres.tri]);
}
