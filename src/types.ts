/**
 * Types de domaine — transposition du schéma §1 de specs/MODELE-FINANCIER.md.
 *
 * Note d'architecture : l'application est locale, sans compte ni serveur
 * (révision du 2026-12-11 du cahier des charges). Les colonnes `user_id`
 * et le filtrage RLS n'ont donc pas d'équivalent : l'isolation est physique
 * (une base IndexedDB par navigateur/appareil). Les tables et leurs champs
 * métier sont conservés à l'identique pour permettre une évolution future.
 */

export type Id = string;

/** Date civile locale, format `AAAA-MM-JJ` (§0.3 — pas d'heure, pas de fuseau). */
export type DateISO = string;

/** Période civile, format `AAAA-MM`. */
export type MoisISO = string;

export type FrequenceUnite = 'jours' | 'semaines' | 'mois';
export type StatutEcheance = 'en_attente' | 'paye' | 'ignore';
export type StatutMouvement = 'prevu' | 'paye';
export type StatutEpargne = 'prevu' | 'realise';

/** §1.1 — singleton par utilisateur (1 compte en P0/P1, §7.6). */
export interface Compte {
  id: Id;
  nom: string;
  solde_initial: number;
  date_reference: DateISO;
  monnaie: string;
  seuil_journee_charge: number | null;
  created_at: string;
}

/** §1.2 — catégories prédéfinies (est_predefinie) + personnalisées. */
export interface Categorie {
  id: Id;
  type: 'revenu' | 'depense';
  nom: string;
  icone: string | null;
  couleur: string | null;
  est_predefinie: boolean;
  created_at: string;
}

/** §1.3 — revenu ponctuel ou template récurrent. */
export interface Revenu {
  id: Id;
  libelle: string;
  montant: number;
  categorie_id: Id;
  est_recurrent: boolean;
  frequence_unite: FrequenceUnite | null;
  frequence_valeur: number | null;
  date_debut: DateISO;
  date_fin: DateISO | null;
  statut: StatutMouvement;
  date_paiement: DateISO | null;
  est_exceptionnel: boolean;
  /** Description facultative (exigence cahier des charges, alignée sur `Depense.note`). */
  note: string | null;
  created_at: string;
}

/** §1.4 — occurrence générée d'un revenu récurrent (montant = snapshot). */
export interface EcheanceRevenu {
  id: Id;
  revenu_id: Id;
  date_echeance: DateISO;
  montant: number;
  statut: StatutEcheance;
  date_paiement: DateISO | null;
  created_at: string;
}

/** §1.5 — dépense ponctuelle (une ligne = un mouvement, jamais de récurrence). */
export interface Depense {
  id: Id;
  libelle: string;
  montant: number;
  categorie_id: Id;
  date_depense: DateISO;
  statut: StatutMouvement;
  date_paiement: DateISO | null;
  note: string | null;
  created_at: string;
}

/** §1.6 — charge fixe / abonnement (template récurrent). */
export interface Charge {
  id: Id;
  libelle: string;
  montant: number;
  categorie_id: Id;
  frequence_unite: FrequenceUnite;
  frequence_valeur: number;
  date_debut: DateISO;
  date_fin: DateISO | null;
  actif: boolean;
  /** Moyen de paiement (demandé par le cahier des charges UI C1 ; absent de §1.6). */
  moyen_paiement: string | null;
  /** Description facultative (alignée sur `Depense.note` / `Revenu.note`). */
  note: string | null;
  created_at: string;
}

/** §1.7 — occurrence générée d'une charge (montant = snapshot). */
export interface EcheanceCharge {
  id: Id;
  charge_id: Id;
  date_echeance: DateISO;
  montant: number;
  statut: StatutEcheance;
  date_paiement: DateISO | null;
  created_at: string;
}

/** §1.8 — crédit (prêt). */
export interface Credit {
  id: Id;
  libelle: string;
  capital_initial: number;
  taux_annuel: number;
  duree_mois: number;
  mensualite: number;
  /**
   * Montant réel de la 1re mensualité (frais de dossier, mensualité partielle…),
   * s'il diffère de `mensualite` ; null = mensualité normale. Ignoré quand
   * `duree_mois` = 1 (l'unique échéance solde le CRD).
   */
  premiere_mensualite: number | null;
  date_debut: DateISO;
  statut: 'en_cours' | 'termine';
  created_at: string;
}

/** §1.9 — mensualité d'un crédit (crd_apres = snapshot §5.2). */
export interface EcheanceCredit {
  id: Id;
  credit_id: Id;
  date_echeance: DateISO;
  mensualite: number;
  statut: StatutEcheance;
  date_paiement: DateISO | null;
  crd_apres: number | null;
  created_at: string;
}

/** §1.10 — objectif d'épargne. */
export interface ObjectifEpargne {
  id: Id;
  libelle: string;
  cible: number;
  echeance_cible: DateISO | null;
  created_at: string;
}

/** §1.11 — versement/retrait d'épargne (ne bouge pas le solde bancaire, D2). */
export interface MouvementEpargne {
  id: Id;
  objectif_id: Id | null;
  type: 'versement' | 'retrait';
  montant: number;
  date_mouvement: DateISO;
  statut: StatutEpargne;
  libelle: string | null;
  created_at: string;
}

/** Instantané complet des données locales (entrées/sorties de la base). */
export interface DonneesComplete {
  compte: Compte | null;
  categories: Categorie[];
  revenus: Revenu[];
  echeances_revenus: EcheanceRevenu[];
  depenses: Depense[];
  charges: Charge[];
  echeances_charges: EcheanceCharge[];
  credits: Credit[];
  echeances_credits: EcheanceCredit[];
  objectifs_epargne: ObjectifEpargne[];
  mouvements_epargne: MouvementEpargne[];
}

export function donneesVides(): DonneesComplete {
  return {
    compte: null,
    categories: [],
    revenus: [],
    echeances_revenus: [],
    depenses: [],
    charges: [],
    echeances_charges: [],
    credits: [],
    echeances_credits: [],
    objectifs_epargne: [],
    mouvements_epargne: [],
  };
}

/** Nature d'une opération supprimée (section « Supprimé » du Journal). */
export type NatureSuppression =
  | 'revenu'
  | 'depense'
  | 'charge'
  | 'credit'
  | 'objectif'
  | 'mouvement_epargne';

/** Instantané complet d'une opération supprimée et de ses enfants. */
export type PayloadSuppression =
  | { nature: 'revenu'; objet: Revenu; enfants: EcheanceRevenu[] }
  | { nature: 'depense'; objet: Depense; enfants: [] }
  | { nature: 'charge'; objet: Charge; enfants: EcheanceCharge[] }
  | { nature: 'credit'; objet: Credit; enfants: EcheanceCredit[] }
  | { nature: 'objectif'; objet: ObjectifEpargne; enfants: MouvementEpargne[] }
  | { nature: 'mouvement_epargne'; objet: MouvementEpargne; enfants: [] };

/**
 * Entrée de la corbeille du Journal (§3.2 de design/SPEC-JOURNAL.md) :
 * conservation illimitée, restaurable à tout moment, purgée uniquement par
 * « Supprimer définitivement ». Incluse dans l'export JSON §6.4.
 */
export interface Suppression {
  id: Id;
  nature: NatureSuppression;
  /** Date de la suppression (AAAA-MM-JJ). */
  date_suppression: DateISO;
  libelle: string;
  /** Montant de l'opération (toujours positif). */
  montant: number;
  sens: 'entree' | 'sortie' | 'epargne';
  payload: PayloadSuppression;
}

/** Paramètres d'une récurrence (§2.1). */
export interface ParametresRecurrence {
  frequence_unite: FrequenceUnite;
  frequence_valeur: number;
  date_debut: DateISO;
  date_fin: DateISO | null;
}
