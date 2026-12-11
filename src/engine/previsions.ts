/**
 * Prévisions (§4 de specs/MODELE-FINANCIER.md).
 *
 * - Projection du solde mois par mois (§4.1) : jamais d'extrapolation, seuls
 *   les éléments explicitement planifiés sont projetés (§4.2).
 * - Aucun double comptage : une échéance déjà matérialisée garde son montant
 *   (snapshot) et n'est pas régénérée une seconde fois par son template.
 * - Journées à forte charge (§4.3) : purement informatif.
 */
import type { DateISO, DonneesComplete, MoisISO, ParametresRecurrence } from '../types';
import {
  ajouteJours,
  ajouteMoisAuMois,
  compareDates,
  dernierJourDuMoisISO,
  estDansMois,
  premierJourDuMois,
} from './dates';
import { calculeMensualitesCredit, creditEstTermine } from './credits';
import { calculeOccurrences } from './recurrence';
import { round2, sommeMontants } from './money';

export interface AgregatsPrevus {
  mois: MoisISO;
  revenus_prevus: number;
  depenses_prevues: number;
  charges_prevues: number;
  credits_prevus: number;
  versements_epargne_prevus: number;
  retraits_epargne_prevus: number;
}

export interface LignePrevision extends AgregatsPrevus {
  solde_debut: number;
  solde_fin: number;
}

function parametresRevenu(recurrence: {
  est_recurrent: boolean;
  frequence_unite: ParametresRecurrence['frequence_unite'] | null;
  frequence_valeur: number | null;
  date_debut: DateISO;
  date_fin: DateISO | null;
}): ParametresRecurrence | null {
  if (!recurrence.est_recurrent) {
    return null;
  }
  if (recurrence.frequence_unite === null || recurrence.frequence_valeur === null) {
    throw new Error('Revenu récurrent sans fréquence définie');
  }
  return {
    frequence_unite: recurrence.frequence_unite,
    frequence_valeur: recurrence.frequence_valeur,
    date_debut: recurrence.date_debut,
    date_fin: recurrence.date_fin,
  };
}

/**
 * Agrégats « prévus » d'un mois, échéances récurrentes comprises.
 * Prévu = payé + en_attente + ignoré (§0.2) : tous statuts.
 */
export function calculeAgregatsPrevus(donnees: DonneesComplete, mois: MoisISO): AgregatsPrevus {
  const debut = premierJourDuMois(mois);
  const fin = dernierJourDuMoisISO(mois);

  // Revenus ponctuels planifiés dans le mois (§3.2, tous statuts).
  const revenusPonctuels = donnees.revenus.filter(
    (r) => !r.est_recurrent && estDansMois(r.date_debut, mois),
  );

  // Revenus récurrents : échéances matérialisées + occurrences non matérialisées.
  let revenusEcheances = 0;
  for (const r of donnees.revenus) {
    const params = parametresRevenu(r);
    if (params === null) {
      continue;
    }
    const materialisees = donnees.echeances_revenus.filter((e) => e.revenu_id === r.id);
    const datesMaterialisees = new Set(
      materialisees.filter((e) => estDansMois(e.date_echeance, mois)).map((e) => e.date_echeance),
    );
    revenusEcheances += sommeMontants(
      materialisees.filter((e) => estDansMois(e.date_echeance, mois)).map((e) => e.montant),
    );
    const generees = calculeOccurrences(params, debut, fin).filter(
      (d) => !datesMaterialisees.has(d),
    );
    revenusEcheances += sommeMontants(generees.map(() => r.montant));
  }

  // Charges : idem, la désactivation gèle la génération future (§2.6).
  let chargesPrevues = 0;
  for (const c of donnees.charges) {
    const materialisees = donnees.echeances_charges.filter((e) => e.charge_id === c.id);
    const datesMaterialisees = new Set(
      materialisees.filter((e) => estDansMois(e.date_echeance, mois)).map((e) => e.date_echeance),
    );
    chargesPrevues += sommeMontants(
      materialisees.filter((e) => estDansMois(e.date_echeance, mois)).map((e) => e.montant),
    );
    if (!c.actif) {
      continue;
    }
    const generees = calculeOccurrences(
      {
        frequence_unite: c.frequence_unite,
        frequence_valeur: c.frequence_valeur,
        date_debut: c.date_debut,
        date_fin: c.date_fin,
      },
      debut,
      fin,
    ).filter((d) => !datesMaterialisees.has(d));
    chargesPrevues += sommeMontants(generees.map(() => c.montant));
  }

  // Crédits : mensualités matérialisées + mensualités théoriques restantes.
  let creditsPrevus = 0;
  for (const cr of donnees.credits) {
    const materialisees = donnees.echeances_credits.filter((e) => e.credit_id === cr.id);
    const datesMaterialisees = new Set(
      materialisees.filter((e) => estDansMois(e.date_echeance, mois)).map((e) => e.date_echeance),
    );
    creditsPrevus += sommeMontants(
      materialisees.filter((e) => estDansMois(e.date_echeance, mois)).map((e) => e.mensualite),
    );
    const nbPayees = materialisees.filter((e) => e.statut === 'paye').length;
    if (cr.statut === 'termine' || creditEstTermine(cr, nbPayees)) {
      continue;
    }
    const generees = calculeMensualitesCredit(cr).filter(
      (e) => estDansMois(e.date_echeance, mois) && !datesMaterialisees.has(e.date_echeance),
    );
    creditsPrevus += sommeMontants(generees.map((e) => e.mensualite));
  }

  const depensesPrevues = sommeMontants(
    donnees.depenses.filter((d) => estDansMois(d.date_depense, mois)).map((d) => d.montant),
  );
  const versements = donnees.mouvements_epargne.filter(
    (m) => m.statut === 'prevu' && m.type === 'versement' && estDansMois(m.date_mouvement, mois),
  );
  const retraits = donnees.mouvements_epargne.filter(
    (m) => m.statut === 'prevu' && m.type === 'retrait' && estDansMois(m.date_mouvement, mois),
  );

  return {
    mois,
    revenus_prevus: sommeMontants([
      ...revenusPonctuels.map((r) => r.montant),
      revenusEcheances,
    ]),
    depenses_prevues: depensesPrevues,
    charges_prevues: chargesPrevues,
    credits_prevus: creditsPrevus,
    versements_epargne_prevus: sommeMontants(versements.map((m) => m.montant)),
    retraits_epargne_prevus: sommeMontants(retraits.map((m) => m.montant)),
  };
}

/**
 * §4.1 — projection du solde mois par mois, de m+1 à l'horizon.
 * `soldeCourant` = solde réel S aujourd'hui (déjà figé).
 */
export function calculePrevisions(
  donnees: DonneesComplete,
  options: { soldeCourant: number; moisCourant: MoisISO; horizon?: number },
): LignePrevision[] {
  const horizon = options.horizon ?? 12;
  const lignes: LignePrevision[] = [];
  let solde = options.soldeCourant;

  for (let k = 1; k <= horizon; k++) {
    const mois = ajouteMoisAuMois(options.moisCourant, k);
    const agr = calculeAgregatsPrevus(donnees, mois);
    const soldeDebut = solde;
    const soldeFin = sommeMontants([
      soldeDebut,
      agr.revenus_prevus,
      -agr.depenses_prevues,
      -agr.charges_prevues,
      -agr.credits_prevus,
      agr.retraits_epargne_prevus,
      -agr.versements_epargne_prevus,
    ]);
    lignes.push({ ...agr, solde_debut: soldeDebut, solde_fin: soldeFin });
    solde = soldeFin;
  }
  return lignes;
}

/**
 * §4.3 — revenu mensuel moyen : moyenne des revenus prévus sur les
 * 3 derniers mois complets (précédant `moisCourant`).
 */
export function calculeRevenuMensuelMoyen(donnees: DonneesComplete, moisCourant: MoisISO): number {
  const mois: MoisISO[] = [
    ajouteMoisAuMois(moisCourant, -3),
    ajouteMoisAuMois(moisCourant, -2),
    ajouteMoisAuMois(moisCourant, -1),
  ];
  const totaux = mois.map((m) => calculeAgregatsPrevus(donnees, m).revenus_prevus);
  return sommeMontants(totaux) / mois.length;
}

export interface JourneeForte {
  date: DateISO;
  sorties: number;
}

/**
 * §4.3 — journées à forte charge (signalement informatif, sans effet sur les
 * soldes). Le seuil est `seuil_journee_charge` s'il est défini dans le compte,
 * sinon 40 % du revenu mensuel moyen.
 */
export function calculeJourneesFortes(
  donnees: DonneesComplete,
  options: {
    debut: DateISO;
    fin: DateISO;
    moisCourant: MoisISO;
  },
): { seuil: number; jours: JourneeForte[] } {
  const seuilDefini = donnees.compte?.seuil_journee_charge ?? null;
  const seuil =
    seuilDefini ?? round2(0.4 * calculeRevenuMensuelMoyen(donnees, options.moisCourant));

  const jours: JourneeForte[] = [];
  for (let d = options.debut; compareDates(d, options.fin) <= 0; d = ajouteJours(d, 1)) {
    const sorties = calculeSortiesPrevuesJour(donnees, d);
    if (sorties > seuil) {
      jours.push({ date: d, sorties });
    }
  }
  return { seuil, jours };
}

/** Sorties prévues d'une journée (§4.3) : charges + crédits + dépenses. */
export function calculeSortiesPrevuesJour(donnees: DonneesComplete, date: DateISO): number {
  const charges = donnees.echeances_charges.filter((e) => e.date_echeance === date);
  const credits = donnees.echeances_credits.filter((e) => e.date_echeance === date);
  const depenses = donnees.depenses.filter((d) => d.date_depense === date);
  return sommeMontants([
    ...charges.map((e) => e.montant),
    ...credits.map((e) => e.mensualite),
    ...depenses.map((d) => d.montant),
  ]);
}
