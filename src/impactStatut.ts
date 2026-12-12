/**
 * Impact chiffré d'un changement de statut payé/à payer (mission « sécurisation »).
 * Le solde « après » est CALCULÉ par le moteur sur une copie des données avec
 * la mutation appliquée — jamais estimé. Règle §3.1 : seuls les paiements
 * datés au plus tard… plus exactement `date_paiement >= date_reference`
 * impactent le solde ; un paiement antérieur est déjà inclus dans le solde
 * initial (cas du « paiement déjà effectué avant la date de référence »).
 */
import type { DateISO, DonneesComplete, Id } from './types';
import { calculeTableauDeBord } from './engine/dashboard';
import { compareDates, moisDe } from './engine/dates';

export type NatureCible = 'revenu' | 'depense' | 'charge' | 'credit' | 'epargne';

/** Cible d'un changement de statut (même modèle que les lignes du Journal). */
export interface CibleStatut {
  type: NatureCible;
  estEcheance: boolean;
  idSource: Id;
}

export interface ImpactStatut {
  soldeAvant: number;
  soldeApres: number;
  /** Vrai si le solde est inchangé (épargne D2, ou paiement hors §3.1). */
  sansImpact: boolean;
  /**
   * Vrai si l'opération, datée jusqu'à `dateReference` (jour inclus), est déjà
   * incluse dans le solde de référence (§3.1) : le solde ne changera pas.
   */
  dejaIncluse?: boolean;
  /** Date de référence du compte (§3.1), quand elle est connue. */
  dateReference?: DateISO;
}

/**
 * Simule le passage à `versPaye` (date de paiement `datePaiement`) et renvoie
 * le solde avant/après, tous deux calculés par `calculeTableauDeBord` (D4).
 */
export function simuleChangementStatut(
  donnees: DonneesComplete,
  cible: CibleStatut,
  versPaye: boolean,
  datePaiement: DateISO,
): ImpactStatut {
  const mois = moisDe(datePaiement);
  const soldeAvant = calculeTableauDeBord(donnees, mois).solde;

  // Statut cible selon la table : les échéances utilisent `en_attente`
  // (jamais `prevu`), les lignes directes `prevu`, l'épargne `realise`/`prevu`.
  const dateP = versPaye ? datePaiement : null;

  // Seule la table concernée est réécrite : copie superficielle suffisante.
  const copie: DonneesComplete = { ...donnees };
  if (cible.estEcheance) {
    const statutEch = versPaye ? 'paye' : 'en_attente';
    const maj = <T extends { id: Id; statut: 'en_attente' | 'paye' | 'ignore'; date_paiement: DateISO | null }>(
      lignes: T[],
    ): T[] => lignes.map((l) => (l.id === cible.idSource ? { ...l, statut: statutEch, date_paiement: dateP } : l));
    if (cible.type === 'revenu') copie.echeances_revenus = maj(donnees.echeances_revenus);
    else if (cible.type === 'charge') copie.echeances_charges = maj(donnees.echeances_charges);
    else if (cible.type === 'credit') copie.echeances_credits = maj(donnees.echeances_credits);
  } else if (cible.type === 'depense') {
    const statut = versPaye ? 'paye' : 'prevu';
    copie.depenses = donnees.depenses.map((d) =>
      d.id === cible.idSource ? { ...d, statut, date_paiement: dateP } : d,
    );
  } else if (cible.type === 'revenu') {
    const statut = versPaye ? 'paye' : 'prevu';
    copie.revenus = donnees.revenus.map((r) =>
      r.id === cible.idSource ? { ...r, statut, date_paiement: dateP } : r,
    );
  } else {
    // Épargne (D2) : le statut change mais jamais le solde bancaire.
    copie.mouvements_epargne = donnees.mouvements_epargne.map((m) =>
      m.id === cible.idSource ? { ...m, statut: versPaye ? 'realise' : 'prevu' } : m,
    );
  }

  const soldeApres = calculeTableauDeBord(copie, mois).solde;
  const dateReference = donnees.compte?.date_reference;
  const dejaIncluse =
    versPaye && dateReference !== undefined && compareDates(datePaiement, dateReference) <= 0;
  return {
    soldeAvant,
    soldeApres,
    sansImpact: soldeApres === soldeAvant,
    dejaIncluse,
    dateReference,
  };
}

/** Description minimaliste d'une opération à créer (formulaire). */
export interface OperationSimulee {
  type: NatureCible;
  montant: number;
  date: DateISO;
  /** Statut demandé à la création (payé/payée/reçu). */
  versPaye: boolean;
  datePaiement: DateISO;
}

/**
 * Simule la CRÉATION d'une opération et renvoie le solde avant/après (D4).
 * Pour une charge, l'objet créé est une échéance matérialisée (comportement du
 * repository) ; pour l'épargne, aucun impact sur S (D2).
 */
export function simuleAjout(donnees: DonneesComplete, operation: OperationSimulee): ImpactStatut {
  const mois = moisDe(operation.datePaiement);
  const soldeAvant = calculeTableauDeBord(donnees, mois).solde;
  const copie: DonneesComplete = { ...donnees };
  const id = '__simulation__';

  if (operation.type === 'epargne') {
    const soldeApres = soldeAvant;
    return { soldeAvant, soldeApres, sansImpact: true };
  }

  if (operation.type === 'charge') {
    copie.echeances_charges = [
      ...donnees.echeances_charges,
      {
        id,
        charge_id: '__simulation__',
        date_echeance: operation.date,
        montant: operation.montant,
        statut: operation.versPaye ? 'paye' : 'en_attente',
        date_paiement: operation.versPaye ? operation.datePaiement : null,
        created_at: '',
      },
    ];
  } else if (operation.type === 'credit') {
    copie.echeances_credits = [
      ...donnees.echeances_credits,
      {
        id,
        credit_id: '__simulation__',
        date_echeance: operation.date,
        mensualite: operation.montant,
        statut: operation.versPaye ? 'paye' : 'en_attente',
        date_paiement: operation.versPaye ? operation.datePaiement : null,
        crd_apres: null,
        created_at: '',
      },
    ];
  } else if (operation.type === 'revenu') {
    copie.revenus = [
      ...donnees.revenus,
      {
        id,
        libelle: '__simulation__',
        montant: operation.montant,
        categorie_id: '',
        est_recurrent: false,
        frequence_unite: null,
        frequence_valeur: null,
        date_debut: operation.date,
        date_fin: null,
        statut: operation.versPaye ? 'paye' : 'prevu',
        date_paiement: operation.versPaye ? operation.datePaiement : null,
        est_exceptionnel: false,
        note: null,
        created_at: '',
      },
    ];
  } else {
    copie.depenses = [
      ...donnees.depenses,
      {
        id,
        libelle: '__simulation__',
        montant: operation.montant,
        categorie_id: '',
        date_depense: operation.date,
        statut: operation.versPaye ? 'paye' : 'prevu',
        date_paiement: operation.versPaye ? operation.datePaiement : null,
        note: null,
        created_at: '',
      },
    ];
  }

  const soldeApres = calculeTableauDeBord(copie, mois).solde;
  const dateReference = donnees.compte?.date_reference;
  const dejaIncluse =
    operation.versPaye && dateReference !== undefined && compareDates(operation.datePaiement, dateReference) <= 0;
  return {
    soldeAvant,
    soldeApres,
    sansImpact: soldeApres === soldeAvant,
    dejaIncluse,
    dateReference,
  };
}
