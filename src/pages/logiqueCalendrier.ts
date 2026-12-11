/**
 * Logique pure de l'écran Calendrier (SPEC-UI §4.7) — agrégation des
 * mouvements par jour, tous types confondus, sans double comptage :
 * - une échéance matérialisée remplace son template récurrent (§2.7) ;
 * - les charges et crédits n'existent qu'à travers leurs échéances ;
 * - les dépenses ponctuelles et revenus ponctuels sont des mouvements directs ;
 * - l'épargne n'affiche que les mouvements prévus (D2 : sans effet sur S).
 */
import type { DateISO, DonneesComplete, Id, MoisISO } from '../types';
import { compareDates } from '../engine/dates';
import { calculeJourneesFortes } from '../engine/previsions';

export type TypeMouvementJour = 'revenu' | 'depense' | 'charge' | 'credit' | 'epargne';
export type SensMouvement = 'entree' | 'sortie' | 'epargne';
export type StatutMouvementJour = 'prevu' | 'paye' | 'ignore';

export interface MouvementJour {
  id: string;
  type: TypeMouvementJour;
  libelle: string;
  /** Montant toujours positif ; le sens porte le signe (§8 : jamais la couleur seule). */
  montant: number;
  sens: SensMouvement;
  statut: StatutMouvementJour;
  date: DateISO;
  /** Identifiant de l'objet source (template, échéance, dépense, mouvement). */
  idSource: Id;
  /** Vrai pour une échéance matérialisée (revenu récurrent, charge, crédit). */
  estEcheance: boolean;
  categorie_id?: Id;
  note?: string | null;
  /** Sous-type d'épargne (§2.5 SPEC-JOURNAL). */
  sousType?: 'versement' | 'retrait';
  date_paiement?: DateISO | null;
}

export const LIBELLE_TYPE: Record<TypeMouvementJour, string> = {
  revenu: 'Revenu',
  depense: 'Dépense',
  charge: 'Charge',
  credit: 'Crédit',
  epargne: 'Épargne',
};

function statutNormalise(statut: string): StatutMouvementJour {
  // `realise` = épargne effectuée : présentée « Réalisé », jamais « Ignoré ».
  if (statut === 'paye' || statut === 'realise') return 'paye';
  if (statut === 'ignore') return 'ignore';
  return 'prevu';
}

/** Tous les mouvements d'une journée (ordre : entrées, sorties, épargne).
 * Par défaut l'épargne n'affiche que les mouvements prévus (Calendrier, UI C3) ;
 * le Journal passe `inclureEpargneRealisee` pour voir toutes les opérations. */
export function mouvementsDuJour(
  donnees: DonneesComplete,
  date: DateISO,
  inclureEpargneRealisee = false,
): MouvementJour[] {
  const mouvements: MouvementJour[] = [];

  // Revenus ponctuels uniquement : les récurrents passent par leurs échéances.
  for (const r of donnees.revenus) {
    if (r.est_recurrent || r.date_debut !== date) continue;
    mouvements.push({
      id: `revenu-${r.id}`,
      type: 'revenu',
      libelle: r.libelle,
      montant: r.montant,
      sens: 'entree',
      statut: statutNormalise(r.statut),
      date: r.date_debut,
      idSource: r.id,
      estEcheance: false,
      categorie_id: r.categorie_id,
      note: r.note,
      date_paiement: r.date_paiement,
    });
  }
  for (const e of donnees.echeances_revenus) {
    if (e.date_echeance !== date) continue;
    const parent = donnees.revenus.find((r) => r.id === e.revenu_id);
    mouvements.push({
      id: `ech-revenu-${e.id}`,
      type: 'revenu',
      libelle: parent?.libelle ?? 'Revenu supprimé',
      montant: e.montant,
      sens: 'entree',
      statut: statutNormalise(e.statut),
      date: e.date_echeance,
      idSource: e.id,
      estEcheance: true,
      categorie_id: parent?.categorie_id,
      note: parent?.note,
      date_paiement: e.date_paiement,
    });
  }
  for (const d of donnees.depenses) {
    if (d.date_depense !== date) continue;
    mouvements.push({
      id: `depense-${d.id}`,
      type: 'depense',
      libelle: d.libelle,
      montant: d.montant,
      sens: 'sortie',
      statut: statutNormalise(d.statut),
      date: d.date_depense,
      idSource: d.id,
      estEcheance: false,
      categorie_id: d.categorie_id,
      note: d.note,
      date_paiement: d.date_paiement,
    });
  }
  for (const e of donnees.echeances_charges) {
    if (e.date_echeance !== date) continue;
    const parent = donnees.charges.find((c) => c.id === e.charge_id);
    mouvements.push({
      id: `ech-charge-${e.id}`,
      type: 'charge',
      libelle: parent?.libelle ?? 'Charge supprimée',
      montant: e.montant,
      sens: 'sortie',
      statut: statutNormalise(e.statut),
      date: e.date_echeance,
      idSource: e.id,
      estEcheance: true,
      categorie_id: parent?.categorie_id,
      note: parent?.note,
      date_paiement: e.date_paiement,
    });
  }
  for (const e of donnees.echeances_credits) {
    if (e.date_echeance !== date) continue;
    const parent = donnees.credits.find((c) => c.id === e.credit_id);
    mouvements.push({
      id: `ech-credit-${e.id}`,
      type: 'credit',
      libelle: parent?.libelle ?? 'Crédit supprimé',
      montant: e.mensualite,
      sens: 'sortie',
      statut: statutNormalise(e.statut),
      date: e.date_echeance,
      idSource: e.id,
      estEcheance: true,
      date_paiement: e.date_paiement,
    });
  }
  for (const m of donnees.mouvements_epargne) {
    if (m.date_mouvement !== date) continue;
    if (!inclureEpargneRealisee && m.statut !== 'prevu') continue;
    mouvements.push({
      id: `epargne-${m.id}`,
      type: 'epargne',
      libelle: m.libelle ?? (m.type === 'versement' ? 'Versement' : 'Retrait'),
      montant: m.montant,
      sens: 'epargne',
      statut: statutNormalise(m.statut),
      date: m.date_mouvement,
      idSource: m.id,
      estEcheance: false,
      sousType: m.type,
      note: m.libelle,
    });
  }

  const ordre: Record<TypeMouvementJour, number> = {
    revenu: 0,
    depense: 1,
    charge: 2,
    credit: 3,
    epargne: 4,
  };
  return mouvements.sort((a, b) => ordre[a.type] - ordre[b.type]);
}

/** Mouvements groupés par jour sur une plage [debut, fin] (bornes incluses). */
export function mouvementsParJour(
  donnees: DonneesComplete,
  debut: DateISO,
  fin: DateISO,
): Map<DateISO, MouvementJour[]> {
  const dates = new Set<string>();
  for (const r of donnees.revenus) if (!r.est_recurrent) dates.add(r.date_debut);
  for (const e of donnees.echeances_revenus) dates.add(e.date_echeance);
  for (const e of donnees.echeances_charges) dates.add(e.date_echeance);
  for (const e of donnees.echeances_credits) dates.add(e.date_echeance);
  for (const d of donnees.depenses) dates.add(d.date_depense);
  for (const m of donnees.mouvements_epargne) if (m.statut === 'prevu') dates.add(m.date_mouvement);

  const parJour = new Map<DateISO, MouvementJour[]>();
  for (const date of dates) {
    if (date < debut || date > fin) continue;
    parJour.set(date, mouvementsDuJour(donnees, date));
  }
  return parJour;
}

/**
 * Jours à fortes charges (§4.3) : sorties du jour ≥ seuil (40 % du revenu
 * mensuel moyen par défaut). Délégation au moteur `src/engine/previsions.ts`.
 */
export function joursFortes(
  donnees: DonneesComplete,
  options: { debut: DateISO; fin: DateISO; moisCourant: MoisISO },
): Set<DateISO> {
  const { jours } = calculeJourneesFortes(donnees, options);
  return new Set(jours.map((j) => j.date));
}

/** Les prochains mouvements (date ≥ depuis), triés par date croissante. */
export function prochainesMouvements(
  donnees: DonneesComplete,
  depuis: DateISO,
  limite: number,
): MouvementJour[] {
  const tous: MouvementJour[] = [];
  const dates = new Set<string>();
  for (const e of donnees.echeances_revenus) dates.add(e.date_echeance);
  for (const e of donnees.echeances_charges) dates.add(e.date_echeance);
  for (const e of donnees.echeances_credits) dates.add(e.date_echeance);
  for (const d of donnees.depenses) dates.add(d.date_depense);
  for (const m of donnees.mouvements_epargne) if (m.statut === 'prevu') dates.add(m.date_mouvement);
  for (const r of donnees.revenus) if (!r.est_recurrent) dates.add(r.date_debut);

  for (const date of dates) {
    if (compareDates(date, depuis) < 0) continue;
    for (const m of mouvementsDuJour(donnees, date)) {
      // Une échéance payée n'est plus « à venir » : on garde les non soldées.
      if (m.statut === 'paye') continue;
      tous.push(m);
    }
  }
  return tous.sort((a, b) => compareDates(a.date, b.date)).slice(0, limite);
}

/**
 * Toutes les opérations du Journal (SPEC-JOURNAL §2.4) — toutes natures,
 * tous statuts, épargne réalisée incluse, sans double comptage (les templates
 * récurrents restent remplacés par leurs échéances).
 */
export function tousLesMouvements(donnees: DonneesComplete): MouvementJour[] {
  const dates = new Set<string>();
  for (const r of donnees.revenus) if (!r.est_recurrent) dates.add(r.date_debut);
  for (const e of donnees.echeances_revenus) dates.add(e.date_echeance);
  for (const d of donnees.depenses) dates.add(d.date_depense);
  for (const e of donnees.echeances_charges) dates.add(e.date_echeance);
  for (const e of donnees.echeances_credits) dates.add(e.date_echeance);
  for (const m of donnees.mouvements_epargne) dates.add(m.date_mouvement);

  const mouvements: MouvementJour[] = [];
  for (const date of dates) {
    mouvements.push(...mouvementsDuJour(donnees, date, true));
  }
  return mouvements;
}
