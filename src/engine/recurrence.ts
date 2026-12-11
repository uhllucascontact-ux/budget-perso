/**
 * Moteur de récurrence (§2 de specs/MODELE-FINANCIER.md).
 * Algorithme exact §2.3 : jour ancre = jour(date_debut) (§2.2), jour borné au
 * dernier jour du mois pour l'unité `mois` (jamais de report au mois suivant,
 * §2.4), pas calendaire exact pour `jours`/`semaines`, date de fin respectée
 * (§2.6), sortie chronologique sans doublon.
 */
import type { DateISO, ParametresRecurrence } from '../types';
import {
  ajouterMois,
  ajouteJours,
  compareDates,
  compareMois,
  dateISO,
  dernierJourDuMois,
  estDateISO,
  moisDe,
  parseDate,
} from './dates';

function valideRecurrence(p: ParametresRecurrence): void {
  if (p.frequence_unite !== 'jours' && p.frequence_unite !== 'semaines' && p.frequence_unite !== 'mois') {
    throw new Error(`Unité de fréquence invalide : ${String(p.frequence_unite)}`);
  }
  if (!Number.isInteger(p.frequence_valeur) || p.frequence_valeur < 1) {
    throw new Error(`Valeur de fréquence invalide : ${String(p.frequence_valeur)}`);
  }
  if (!estDateISO(p.date_debut)) {
    throw new Error(`date_debut invalide : ${String(p.date_debut)}`);
  }
  if (p.date_fin !== null && !estDateISO(p.date_fin)) {
    throw new Error(`date_fin invalide : ${String(p.date_fin)}`);
  }
}

/**
 * Occurrences d'une récurrence dans la fenêtre `[fenetreDebut, fenetreFin]`
 * (bornes incluses). L'ordre de sortie est chronologique croissant.
 */
export function calculeOccurrences(
  p: ParametresRecurrence,
  fenetreDebut: DateISO,
  fenetreFin: DateISO,
): DateISO[] {
  valideRecurrence(p);
  if (!estDateISO(fenetreDebut) || !estDateISO(fenetreFin)) {
    throw new Error('Fenêtre de génération invalide');
  }
  if (compareDates(fenetreDebut, fenetreFin) > 0) {
    return [];
  }
  // Une récurrence déjà terminée avant son début ne produit rien.
  if (p.date_fin !== null && compareDates(p.date_fin, p.date_debut) < 0) {
    return [];
  }

  const occurrences: DateISO[] = [];

  if (p.frequence_unite === 'jours' || p.frequence_unite === 'semaines') {
    // Pas exact en jours : aucune borne de mois (§2.3).
    const pas = p.frequence_valeur * (p.frequence_unite === 'jours' ? 1 : 7);
    for (let k = 0; ; k++) {
      const d = ajouteJours(p.date_debut, k * pas);
      if (compareDates(d, fenetreFin) > 0) {
        break;
      }
      if (p.date_fin !== null && compareDates(d, p.date_fin) > 0) {
        break; // les dates croissent : inutile de poursuivre
      }
      if (compareDates(d, fenetreDebut) >= 0) {
        occurrences.push(d);
      }
    }
    return occurrences;
  }

  // Unité « mois » : le mois de l'occurrence est toujours le mois cible,
  // seul le jour est borné au dernier jour du mois (§2.3/§2.4).
  const { an: an0, mois: mois0, jour: jourAncre } = parseDate(p.date_debut);
  const moisFinFenetre = moisDe(fenetreFin);
  const moisFinRecurrence = p.date_fin === null ? null : moisDe(p.date_fin);

  for (let k = 0; ; k++) {
    const { an, mois } = ajouterMois(an0, mois0, k * p.frequence_valeur);
    const moisCible = dateISO(an, mois, 1).slice(0, 7);
    if (compareMois(moisCible, moisFinFenetre) > 0) {
      break;
    }
    if (moisFinRecurrence !== null && compareMois(moisCible, moisFinRecurrence) > 0) {
      break;
    }
    const jour = Math.min(jourAncre, dernierJourDuMois(mois, an));
    const d = dateISO(an, mois, jour);
    const dansFenetre = compareDates(d, fenetreDebut) >= 0;
    if (dansFenetre && (p.date_fin === null || compareDates(d, p.date_fin) <= 0)) {
      occurrences.push(d);
    }
  }
  return occurrences;
}

/** Fréquence lisible (libellé français) pour l'UI et les exports. */
export function libelleFrequence(p: {
  frequence_unite: ParametresRecurrence['frequence_unite'];
  frequence_valeur: number;
}): string {
  const n = p.frequence_valeur;
  switch (p.frequence_unite) {
    case 'jours':
      return n === 1 ? 'Quotidienne' : `Tous les ${n} jours`;
    case 'semaines':
      return n === 1 ? 'Hebdomadaire' : `Toutes les ${n} semaines`;
    case 'mois':
      switch (n) {
        case 1:
          return 'Mensuelle';
        case 3:
          return 'Trimestrielle';
        case 6:
          return 'Semestrielle';
        case 12:
          return 'Annuelle';
        default:
          return `Tous les ${n} mois`;
      }
    default:
      return 'Personnalisée';
  }
}
