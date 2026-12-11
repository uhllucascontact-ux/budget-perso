/**
 * Cohérence et intégrité (§6 de specs/MODELE-FINANCIER.md).
 * Toutes les fonctions sont pures : elles évaluent une règle et renvoient une
 * décision, sans jamais modifier ni supprimer quoi que ce soit automatiquement
 * (§6.1 : « jamais de suppression automatique »).
 */
import type {
  Charge,
  DateISO,
  Depense,
  DonneesComplete,
  EcheanceCharge,
  EcheanceCredit,
  EcheanceRevenu,
  Id,
  StatutEcheance,
} from '../types';
import { compareDates } from './dates';
import { calculeOccurrences } from './recurrence';
import { calculeMensualitesCredit } from './credits';

/** §6.1 — normalisation : minuscules, trim, espaces multiples supprimés,
 * accents conservés. */
export function normaliseLibelle(libelle: string): string {
  return libelle.trim().toLowerCase().replace(/\s+/g, ' ');
}

export interface MouvementComparable {
  libelle: string;
  date: DateISO;
  montant: number;
}

/** §6.1 — doublon exact : même nature, libellé normalisé, date et montant. */
export function estDoublonExact(a: MouvementComparable, b: MouvementComparable): boolean {
  return (
    normaliseLibelle(a.libelle) === normaliseLibelle(b.libelle) &&
    a.date === b.date &&
    a.montant === b.montant
  );
}

/** Liste des paires de doublons exacts (avertissement, jamais de suppression). */
export function detecteDoublons<T extends MouvementComparable>(mouvements: T[]): [T, T][] {
  const paires: [T, T][] = [];
  for (let i = 0; i < mouvements.length; i++) {
    for (let j = i + 1; j < mouvements.length; j++) {
      if (estDoublonExact(mouvements[i], mouvements[j])) {
        paires.push([mouvements[i], mouvements[j]]);
      }
    }
  }
  return paires;
}

/**
 * §6.1 — une dépense qui correspond (libellé normalisé, date, montant) à une
 * échéance de charge non payée : l'application avertit et propose de marquer
 * l'échéance payée à la place (aucune ligne n'est créée automatiquement).
 */
export function detecteDoublonChargeDepense(
  depense: Pick<Depense, 'libelle' | 'date_depense' | 'montant'>,
  donnees: DonneesComplete,
): { charge: Charge; echeance: EcheanceCharge } | null {
  for (const e of donnees.echeances_charges) {
    if (e.statut === 'paye' || e.date_echeance !== depense.date_depense || e.montant !== depense.montant) {
      continue;
    }
    const charge = donnees.charges.find((c) => c.id === e.charge_id);
    if (charge && normaliseLibelle(charge.libelle) === normaliseLibelle(depense.libelle)) {
      return { charge, echeance: e };
    }
  }
  return null;
}

/** §6.1 — unicité d'une catégorie : UNIQUE(type, nom). */
export function categorieEnConflit(
  categories: DonneesComplete['categories'],
  type: 'revenu' | 'depense',
  nom: string,
  idExclu?: Id,
): boolean {
  const cible = normaliseLibelle(nom);
  return categories.some(
    (c) => c.type === type && c.id !== idExclu && normaliseLibelle(c.nom) === cible,
  );
}

/** §1.2 — une catégorie personnalisée n'est supprimable que si elle est libre. */
export function categorieReferenciee(categorieId: Id, donnees: DonneesComplete): boolean {
  return (
    donnees.revenus.some((r) => r.categorie_id === categorieId) ||
    donnees.depenses.some((d) => d.categorie_id === categorieId) ||
    donnees.charges.some((c) => c.categorie_id === categorieId)
  );
}

export type EcheanceQuelconque = EcheanceRevenu | EcheanceCharge | EcheanceCredit;

/**
 * §6.3 — suppression d'un template : les échéances futures non payées
 * (en_attente/ignore à venir) sont supprimées ; les échéances payées — passées
 * ou anticipées — sont conservées (jamais de suppression silencieuse d'un
 * paiement), les échéances passées non payées restent l'historique.
 */
export function selectionneEcheancesASupprimer(
  echeances: Array<{ id: Id; date_echeance: DateISO; statut: StatutEcheance }>,
  aujourdHui: DateISO,
): Id[] {
  return echeances
    .filter((e) => e.statut !== 'paye' && compareDates(e.date_echeance, aujourdHui) >= 0)
    .map((e) => e.id);
}

/** §6.3 — annuler un paiement = repasser l'échéance à `en_attente`. */
export function annulePaiementEcheance<T extends { statut: StatutEcheance; date_paiement: DateISO | null }>(
  echeance: T,
): T {
  return { ...echeance, statut: 'en_attente', date_paiement: null };
}

export interface RegenerationPlan {
  /** Échéances à créer (dates non couvertes, montant figé courant du template). */
  aCreer: Array<{ date_echeance: DateISO; montant: number }>;
  /** Échéances à supprimer (futures non payées, remplacées par la nouvelle planification). */
  aSupprimerIds: Id[];
  /** Échéances conservées telles quelles (historique + paiements). */
  conserveesIds: Id[];
}

/**
 * §2.7/§7.8 — régénération d'un template : seules les échéances **futures**
 * sont recalculées ; les échéances passées conservent leur montant (snapshot).
 * Une échéance future déjà payée (paiement anticipé) est conservée : on ne
 * détruit jamais un mouvement d'argent.
 */
export function planifieRegenerationEcheances(options: {
  /** Occurrences calculées sur la fenêtre de génération (futur). */
  occurrences: Array<{ date_echeance: DateISO; montant: number }>;
  /** Échéances existantes du template (passées et futures). */
  echeancesExistantes: Array<{ id: Id; date_echeance: DateISO; montant: number; statut: StatutEcheance }>;
  /** Aujourd'hui : frontière passé/futur. */
  aujourdHui: DateISO;
}): RegenerationPlan {
  const { occurrences, echeancesExistantes, aujourdHui } = options;

  const conservees = echeancesExistantes.filter(
    (e) => e.statut === 'paye' || compareDates(e.date_echeance, aujourdHui) < 0,
  );
  const aSupprimer = echeancesExistantes.filter(
    (e) => e.statut !== 'paye' && compareDates(e.date_echeance, aujourdHui) >= 0,
  );

  const datesConservees = new Set(conservees.map((e) => e.date_echeance));
  const vues = new Set<string>();
  const aCreer: Array<{ date_echeance: DateISO; montant: number }> = [];
  for (const occ of occurrences) {
    if (datesConservees.has(occ.date_echeance) || vues.has(occ.date_echeance)) {
      continue;
    }
    vues.add(occ.date_echeance);
    aCreer.push(occ);
  }

  return {
    aCreer,
    aSupprimerIds: aSupprimer.map((e) => e.id),
    conserveesIds: conservees.map((e) => e.id),
  };
}

/**
 * Occurrences à matérialiser pour un template de charge/révenu récurrent,
 * avec le montant figé (snapshot) du template.
 */
export function occurrencesAvecSnapshot(
  params: {
    frequence_unite: 'jours' | 'semaines' | 'mois';
    frequence_valeur: number;
    date_debut: DateISO;
    date_fin: DateISO | null;
  },
  montant: number,
  fenetreDebut: DateISO,
  fenetreFin: DateISO,
): Array<{ date_echeance: DateISO; montant: number }> {
  return calculeOccurrences(params, fenetreDebut, fenetreFin).map((d) => ({
    date_echeance: d,
    montant,
  }));
}

/** Mensualités de crédit à matérialiser (montants + crd_apres, §5). */
export function mensualitesAvecSnapshot(credit: DonneesComplete['credits'][number]): Array<{
  date_echeance: DateISO;
  mensualite: number;
  crd_apres: number | null;
}> {
  return calculeMensualitesCredit(credit).map((e) => ({
    date_echeance: e.date_echeance,
    mensualite: e.mensualite,
    crd_apres: e.crd_apres,
  }));
}
