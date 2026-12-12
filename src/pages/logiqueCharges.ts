/**
 * Logique d'affichage des écrans Charges (§4.5) et Crédits (§4.6).
 * Fonctions pures, sans DOM : conversions de fréquence et agrégats
 * d'amortissement (délégation des calculs financiers à src/engine/credits.ts).
 */
import type { Charge, Credit, StatutEcheance } from '../types';
import { calculeAmortissement, calculeCRD, dureeRestante } from '../engine/credits';
import { round2 } from '../engine/money';

/**
 * Montant mensuel équivalent d'une charge (§4.5 « total mensuel équivalent ») :
 * occurrences théoriques par an / 12.
 */
export function montantMensuelEquivalent(
  montant: number,
  unite: 'jours' | 'semaines' | 'mois',
  valeur: number,
): number {
  if (!(valeur >= 1)) {
    throw new Error('Fréquence invalide : valeur ≥ 1 attendue.');
  }
  if (unite === 'mois') {
    return round2(montant / valeur);
  }
  const joursParOccurrence = unite === 'jours' ? valeur : valeur * 7;
  return round2((montant * (365 / joursParOccurrence)) / 12);
}

export function totalMensuelEquivalent(charges: Charge[]): number {
  return round2(
    charges
      .filter((c) => c.actif)
      .reduce((somme, c) => somme + montantMensuelEquivalent(c.montant, c.frequence_unite, c.frequence_valeur), 0),
  );
}

export interface SyntheseCredit {
  crd: number;
  dureeRestanteMois: number;
  capitalRembourse: number;
  interetsPayes: number;
  progression: number;
  prochaineEcheance: string | null;
}

/**
 * Synthèse d'un crédit (§4.6) à partir des mensualités réellement payées.
 * `echeances` : statuts + dates des mensualités du crédit (ordre libre).
 */
export function syntheseCredit(
  credit: Credit,
  echeances: Array<{ date_echeance: string; statut: StatutEcheance }>,
): SyntheseCredit {
  const nbPayees = echeances.filter((e) => e.statut === 'paye').length;
  const lignes = calculeAmortissement(
    credit.capital_initial,
    credit.taux_annuel,
    credit.duree_mois,
    credit.mensualite,
    credit.premiere_mensualite ?? null,
  );
  const payees = lignes.slice(0, Math.min(nbPayees, lignes.length));
  const capitalRembourse = round2(payees.reduce((s, l) => s + l.part_capital, 0));
  const interetsPayes = round2(payees.reduce((s, l) => s + l.part_interet, 0));
  const crd = calculeCRD(credit, nbPayees);
  const progression = credit.capital_initial > 0 ? Math.min(1, capitalRembourse / credit.capital_initial) : 0;
  const prochaine = echeances
    .filter((e) => e.statut === 'en_attente')
    .map((e) => e.date_echeance)
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))[0] ?? null;

  return {
    crd,
    dureeRestanteMois: dureeRestante(credit, nbPayees),
    capitalRembourse,
    interetsPayes,
    progression,
    prochaineEcheance: prochaine,
  };
}
