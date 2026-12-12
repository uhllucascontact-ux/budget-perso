/**
 * Formules du tableau de bord (§3 de specs/MODELE-FINANCIER.md).
 * Règles fondamentales :
 *  - D3 : seules les occurrences « payées » impactent le solde ;
 *  - D4 : tout est calculé, jamais stocké ;
 *  - l'épargne ne bouge pas le solde bancaire (D2) ;
 *  - aucun double comptage charge/dépense/crédit (§6.1).
 */
import type { DateISO, DonneesComplete, MoisISO } from '../types';
import { compareDates, estDansMois } from './dates';
import { sommeMontants } from './money';

export interface ResultatTableauDeBord {
  mois: MoisISO;
  /** §3.1 — solde bancaire réel (au moment du calcul). */
  solde: number;
  /** §3.2 */
  revenus_prevus: number;
  revenus_reels: number;
  reste_a_recevoir: number;
  /** §3.3 */
  depenses_prevues: number;
  depenses_payees: number;
  depenses_restant: number;
  /** §3.4 */
  charges_prevues: number;
  charges_payees: number;
  charges_ignorees: number;
  /** §3.5 */
  charges_restant: number;
  /** §3.6 */
  credits_prevus: number;
  credits_payes: number;
  credits_restant: number;
  /** §3.7 */
  disponible: number;
  /** §3.8 (cumulatif, toutes périodes) */
  epargne: number;
  /** §3.9 */
  depensable: number;
  /** Sorties réellement payées du mois (critère de test §8.5). */
  sorties_payees_mois: number;
}

/** Date d'impact sur le solde : `date_paiement`, sinon la date du mouvement (§3.1). */
function dateDePaiement(
  e: { statut: string; date_paiement: DateISO | null },
  repli: DateISO,
): DateISO {
  return e.date_paiement ?? repli;
}

function estPaye(statut: string): boolean {
  return statut === 'paye';
}

/**
 * Épargne cumulée (§3.8) : versements réalisés − retraits réalisés.
 * Ne déplace jamais d'argent du compte (D2).
 */
export function calculeEpargne(donnees: DonneesComplete): number {
  const versements = donnees.mouvements_epargne.filter(
    (m) => m.type === 'versement' && m.statut === 'realise',
  );
  const retraits = donnees.mouvements_epargne.filter(
    (m) => m.type === 'retrait' && m.statut === 'realise',
  );
  return sommeMontants([
    ...versements.map((m) => m.montant),
    ...retraits.map((m) => -m.montant),
  ]);
}

/** Progression d'un objectif (§3.8), bornée à 100 %. */
export function calculeProgressionObjectif(
  objectifId: string | null,
  donnees: DonneesComplete,
  cible: number,
): number {
  if (objectifId === null || cible <= 0) {
    return 0;
  }
  const mouvements = donnees.mouvements_epargne.filter(
    (m) => m.objectif_id === objectifId && m.statut === 'realise',
  );
  const solde = sommeMontants([
    ...mouvements.filter((m) => m.type === 'versement').map((m) => m.montant),
    ...mouvements.filter((m) => m.type === 'retrait').map((m) => -m.montant),
  ]);
  return Math.min(1, Math.max(0, solde / cible));
}

export function calculeTableauDeBord(
  donnees: DonneesComplete,
  mois: MoisISO,
): ResultatTableauDeBord {
  // ---- §3.1 Solde bancaire réel ------------------------------------------
  // Seuls les mouvements dont la date de paiement est STRICTEMENT postérieure
  // à date_reference sont sommés (§3.1) : les opérations datées jusqu'à la
  // date de référence (jour inclus) sont déjà incluses dans solde_initial —
  // « le solde affiché par la banque à cette date ».
  const soldeInitial = donnees.compte?.solde_initial ?? 0;
  const dateReference = donnees.compte?.date_reference ?? '0000-01-01';
  const apresReference = (d: DateISO): boolean => compareDates(d, dateReference) > 0;

  const revenusPayes = donnees.revenus.filter(
    (r) => estPaye(r.statut) && apresReference(dateDePaiement(r, r.date_debut)),
  );
  const echeancesRevenusPayees = donnees.echeances_revenus.filter(
    (e) => estPaye(e.statut) && apresReference(dateDePaiement(e, e.date_echeance)),
  );
  const depensesPayees = donnees.depenses.filter(
    (d) => estPaye(d.statut) && apresReference(dateDePaiement(d, d.date_depense)),
  );
  const echeancesChargesPayees = donnees.echeances_charges.filter(
    (e) => estPaye(e.statut) && apresReference(dateDePaiement(e, e.date_echeance)),
  );
  const echeancesCreditsPayees = donnees.echeances_credits.filter(
    (e) => estPaye(e.statut) && apresReference(dateDePaiement(e, e.date_echeance)),
  );

  const solde = sommeMontants([
    soldeInitial,
    ...revenusPayes.map((r) => r.montant),
    ...echeancesRevenusPayees.map((e) => e.montant),
    ...depensesPayees.map((d) => -d.montant),
    ...echeancesChargesPayees.map((e) => -e.montant),
    ...echeancesCreditsPayees.map((e) => -e.mensualite),
  ]);

  // ---- §3.2 Revenus du mois ----------------------------------------------
  const revenus_prevus = sommeMontants([
    ...donnees.revenus.filter((r) => estDansMois(r.date_debut, mois)).map((r) => r.montant),
    ...donnees.echeances_revenus.filter((e) => estDansMois(e.date_echeance, mois)).map((e) => e.montant),
  ]);
  const revenus_reels = sommeMontants([
    ...donnees.revenus
      .filter((r) => estPaye(r.statut) && estDansMois(dateDePaiement(r, r.date_debut), mois))
      .map((r) => r.montant),
    ...donnees.echeances_revenus
      .filter((e) => estPaye(e.statut) && estDansMois(dateDePaiement(e, e.date_echeance), mois))
      .map((e) => e.montant),
  ]);
  const reste_a_recevoir = sommeMontants([revenus_prevus, -revenus_reels]);

  // ---- §3.3 Dépenses ponctuelles du mois ---------------------------------
  const depenses_prevues = sommeMontants(
    donnees.depenses.filter((d) => estDansMois(d.date_depense, mois)).map((d) => d.montant),
  );
  const depenses_payees = sommeMontants(
    donnees.depenses
      .filter((d) => estPaye(d.statut) && estDansMois(dateDePaiement(d, d.date_depense), mois))
      .map((d) => d.montant),
  );
  const depenses_restant = sommeMontants([depenses_prevues, -depenses_payees]);

  // ---- §3.4 / §3.5 Charges fixes du mois ---------------------------------
  const charges_prevues = sommeMontants(
    donnees.echeances_charges.filter((e) => estDansMois(e.date_echeance, mois)).map((e) => e.montant),
  );
  const charges_payees = sommeMontants(
    donnees.echeances_charges
      .filter((e) => estPaye(e.statut) && estDansMois(dateDePaiement(e, e.date_echeance), mois))
      .map((e) => e.montant),
  );
  const charges_ignorees = sommeMontants(
    donnees.echeances_charges
      .filter((e) => e.statut === 'ignore' && estDansMois(e.date_echeance, mois))
      .map((e) => e.montant),
  );
  // §3.5 : directement la somme des échéances en_attente du mois (retard inclus).
  const charges_restant = sommeMontants(
    donnees.echeances_charges
      .filter((e) => e.statut === 'en_attente' && estDansMois(e.date_echeance, mois))
      .map((e) => e.montant),
  );

  // ---- §3.6 Crédits du mois ----------------------------------------------
  const credits_prevus = sommeMontants(
    donnees.echeances_credits.filter((e) => estDansMois(e.date_echeance, mois)).map((e) => e.mensualite),
  );
  const credits_payes = sommeMontants(
    donnees.echeances_credits
      .filter((e) => estPaye(e.statut) && estDansMois(dateDePaiement(e, e.date_echeance), mois))
      .map((e) => e.mensualite),
  );
  const credits_restant = sommeMontants(
    donnees.echeances_credits
      .filter((e) => e.statut === 'en_attente' && estDansMois(e.date_echeance, mois))
      .map((e) => e.mensualite),
  );

  // ---- §3.7 / §3.8 / §3.9 -------------------------------------------------
  const disponible = sommeMontants([solde, -charges_restant, -credits_restant]);
  const epargne = calculeEpargne(donnees);
  const depensable = sommeMontants([disponible, -epargne]);

  const sorties_payees_mois = sommeMontants([
    depenses_payees,
    charges_payees,
    credits_payes,
  ]);

  return {
    mois,
    solde,
    revenus_prevus,
    revenus_reels,
    reste_a_recevoir,
    depenses_prevues,
    depenses_payees,
    depenses_restant,
    charges_prevues,
    charges_payees,
    charges_ignorees,
    charges_restant,
    credits_prevus,
    credits_payes,
    credits_restant,
    disponible,
    epargne,
    depensable,
    sorties_payees_mois,
  };
}
