/**
 * Logique pure de l'écran Statistiques (SPEC-UI §4.8) — agrégats mensuels et
 * annuels. Tous les montants viennent du moteur (§3/§4) : `calculeAgregatsPrevus`
 * pour les prévus, `calculeTableauDeBord` pour les réels, `calculeEpargne`
 * pour l'épargne cumulée (D2).
 */
import type { DateISO, DonneesComplete, MoisISO } from '../types';
import { ajouteMoisAuMois, compareDates, dernierJourDuMoisISO, parseDate } from '../engine/dates';
import { calculeTableauDeBord } from '../engine/dashboard';
import { calculeAgregatsPrevus } from '../engine/previsions';
import { round2 } from '../engine/money';

export interface AgregatMois {
  mois: MoisISO;
  revenus_prevus: number;
  revenus_payes: number;
  depenses_prevues: number;
  depenses_payees: number;
  charges_prevues: number;
  credits_prevus: number;
  versements_epargne_prevus: number;
  /** Sorties prévues du mois (dépenses + charges + crédits). */
  sorties_prevues: number;
}

/** Les 12 agrégats mensuels d'une année civile. */
export function agregatsParMois(donnees: DonneesComplete, annee: number): AgregatMois[] {
  const moisDebut: MoisISO = `${String(annee).padStart(4, '0')}-01`;
  const agregats: AgregatMois[] = [];
  for (let k = 0; k < 12; k++) {
    const mois = ajouteMoisAuMois(moisDebut, k);
    const prevus = calculeAgregatsPrevus(donnees, mois);
    const reel = calculeTableauDeBord(donnees, mois);
    agregats.push({
      mois,
      revenus_prevus: prevus.revenus_prevus,
      revenus_payes: reel.revenus_reels,
      depenses_prevues: prevus.depenses_prevues,
      depenses_payees: reel.depenses_payees,
      charges_prevues: prevus.charges_prevues,
      credits_prevus: prevus.credits_prevus,
      versements_epargne_prevus: prevus.versements_epargne_prevus,
      sorties_prevues: round2(prevus.depenses_prevues + prevus.charges_prevues + prevus.credits_prevus),
    });
  }
  return agregats;
}

export interface TotauxAnnuels {
  revenus_prevus: number;
  revenus_payes: number;
  depenses_prevues: number;
  depenses_payees: number;
  charges_prevues: number;
  credits_prevus: number;
}

export function totauxAnnuels(agregats: AgregatMois[]): TotauxAnnuels {
  const somme = (f: (a: AgregatMois) => number): number =>
    round2(agregats.reduce((s, a) => s + f(a), 0));
  return {
    revenus_prevus: somme((a) => a.revenus_prevus),
    revenus_payes: somme((a) => a.revenus_payes),
    depenses_prevues: somme((a) => a.depenses_prevues),
    depenses_payees: somme((a) => a.depenses_payees),
    charges_prevues: somme((a) => a.charges_prevues),
    credits_prevus: somme((a) => a.credits_prevus),
  };
}

/** Épargne réellement constituée dans l'année (versements − retraits réalisés). */
export function epargneRealiseeAnnee(donnees: DonneesComplete, annee: number): number {
  const dansAnnee = (d: DateISO): boolean => parseDate(d).an === annee;
  return round2(
    donnees.mouvements_epargne
      .filter((m) => m.statut === 'realise' && dansAnnee(m.date_mouvement))
      .reduce((s, m) => s + (m.type === 'versement' ? m.montant : -m.montant), 0),
  );
}

export interface VariationMensuelle {
  mois: MoisISO;
  /** Variation % des sorties prévues vs mois précédent ; `null` sans base. */
  variation: number | null;
}

export function variationsSorties(agregats: AgregatMois[]): VariationMensuelle[] {
  return agregats.map((a, i) => {
    const precedent = i > 0 ? agregats[i - 1].sorties_prevues : null;
    const variation =
      precedent === null || precedent === 0
        ? null
        : round2(((a.sorties_prevues - precedent) / precedent) * 100);
    return { mois: a.mois, variation };
  });
}

export interface PointEpargne {
  mois: MoisISO;
  epargne: number;
}

/** Épargne cumulée (E, §3.8) à la fin de chaque mois de l'année. */
export function epargneCumuleeParMois(donnees: DonneesComplete, annee: number): PointEpargne[] {
  const moisDebut: MoisISO = `${String(annee).padStart(4, '0')}-01`;
  const points: PointEpargne[] = [];
  for (let k = 0; k < 12; k++) {
    const mois = ajouteMoisAuMois(moisDebut, k);
    const fin = dernierJourDuMoisISO(mois);
    const cumul = donnees.mouvements_epargne
      .filter((m) => m.statut === 'realise' && compareDates(m.date_mouvement, fin) <= 0)
      .reduce(
        (s, m) => s + (m.type === 'versement' ? m.montant : -m.montant),
        0,
      );
    points.push({ mois, epargne: round2(cumul) });
  }
  return points;
}

/** Années à proposer dans le sélecteur (données + année courante). */
export function anneesDisponibles(donnees: DonneesComplete, aujourdhui: DateISO): number[] {
  const annees = new Set<number>();
  annees.add(parseDate(aujourdhui).an);
  for (const r of donnees.revenus) annees.add(parseDate(r.date_debut).an);
  for (const d of donnees.depenses) annees.add(parseDate(d.date_depense).an);
  for (const e of donnees.echeances_charges) annees.add(parseDate(e.date_echeance).an);
  for (const e of donnees.echeances_credits) annees.add(parseDate(e.date_echeance).an);
  for (const e of donnees.echeances_revenus) annees.add(parseDate(e.date_echeance).an);
  for (const m of donnees.mouvements_epargne) annees.add(parseDate(m.date_mouvement).an);
  return [...annees].sort((a, b) => a - b);
}
