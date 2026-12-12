/**
 * Repositories typés — opérations CRUD et règles métier de persistance.
 *
 * - Transactions `idb` atomiques (une seule écriture par opération métier).
 * - Matérialisation des échéances (§2.7) : les templates génèrent leurs
 *   occurrences ; la modification d'un template ne régénère que les échéances
 *   **futures** via `planifieRegenerationEcheances` (intégrité historique §6.2).
 * - Règles de suppression §6.3 : les échéances payées ne sont jamais supprimées
 *   silencieusement ; les paiements s'annulent par retour à `en_attente`.
 * - Aucun accès réseau : la base locale est l'unique persistance.
 */
import type {
  Categorie,
  Charge,
  Compte,
  Credit,
  DateISO,
  Depense,
  EcheanceCharge,
  EcheanceCredit,
  EcheanceRevenu,
  FrequenceUnite,
  Id,
  MouvementEpargne,
  ObjectifEpargne,
  PayloadSuppression,
  Revenu,
  StatutMouvement,
  DonneesComplete,
  Suppression,
} from '../types';
import { donneesVides } from '../types';
import { genererId } from '../id';
import { ouvreBase } from './db';
import {
  ajouteMoisAuMois,
  aujourdhui,
  dernierJourDuMoisISO,
  estDateISO,
  moisDe,
} from '../engine/dates';
import { round2 } from '../engine/money';
import {
  categorieEnConflit,
  categorieReferenciee,
  mensualitesAvecSnapshot,
  occurrencesAvecSnapshot,
  planifieRegenerationEcheances,
  selectionneEcheancesASupprimer,
} from '../engine/integrite';
import { calculeMensualite, calculeMensualitesCredit } from '../engine/credits';

/** Horizon de matérialisation des échéances (mois glissants, §4.4). */
export const HORIZON_MOIS = 12;

function horodatage(): string {
  return new Date().toISOString();
}

function horizonMaterialisation(): DateISO {
  return dernierJourDuMoisISO(ajouteMoisAuMois(moisDe(aujourdhui()), HORIZON_MOIS));
}

// ---------------------------------------------------------------------------
// Validation des écritures (§0.3)
// ---------------------------------------------------------------------------

function exige(condition: boolean, message: string): asserts condition {
  if (!condition) {
    throw new Error(message);
  }
}

function verifieMontant(v: number, libelle = 'Montant'): number {
  exige(typeof v === 'number' && Number.isFinite(v) && v > 0, `${libelle} invalide : il doit être strictement positif.`);
  return round2(v);
}

function verifieDate(v: DateISO, libelle: string): DateISO {
  exige(estDateISO(v), `${libelle} invalide : date AAAA-MM-JJ attendue.`);
  return v;
}

function verifieDateNullable(v: DateISO | null | undefined, libelle: string): DateISO | null {
  if (v === null || v === undefined) return null;
  return verifieDate(v, libelle);
}

function verifieLibelle(v: string, libelle = 'Libellé'): string {
  exige(typeof v === 'string' && v.trim() !== '', `${libelle} invalide : il ne doit pas être vide.`);
  return v.trim();
}

function verifieFrequence(
  unite: FrequenceUnite | null | undefined,
  valeur: number | null | undefined,
): { frequence_unite: FrequenceUnite; frequence_valeur: number } {
  exige(unite === 'jours' || unite === 'semaines' || unite === 'mois', 'Fréquence invalide : unité attendue (jours, semaines, mois).');
  exige(Number.isInteger(valeur) && (valeur ?? 0) >= 1, 'Fréquence invalide : valeur entière ≥ 1 attendue.');
  return { frequence_unite: unite, frequence_valeur: valeur as number };
}

// ---------------------------------------------------------------------------
// Catégories prédéfinies (§1.2)
// ---------------------------------------------------------------------------

export const CATEGORIES_PREDEFINIES: Array<{ type: 'revenu' | 'depense'; nom: string }> = [
  { type: 'revenu', nom: 'Salaire' },
  { type: 'revenu', nom: 'Freelance' },
  { type: 'revenu', nom: 'Remboursements' },
  { type: 'revenu', nom: 'Exceptionnel' },
  { type: 'revenu', nom: 'Autre revenu' },
  { type: 'depense', nom: 'Alimentation' },
  { type: 'depense', nom: 'Logement' },
  { type: 'depense', nom: 'Transport' },
  { type: 'depense', nom: 'Santé' },
  { type: 'depense', nom: 'Loisirs' },
  { type: 'depense', nom: 'Autre dépense' },
];

/** Pré-sème les catégories par défaut (appelé au premier lancement). */
export async function assureCategoriesPredefinies(): Promise<void> {
  const db = await ouvreBase();
  const tx = db.transaction('categories', 'readwrite');
  for (const def of CATEGORIES_PREDEFINIES) {
    const existante = await tx.store.index('par-cle').get([def.type, def.nom]);
    if (!existante) {
      await tx.store.put({
        id: genererId(),
        type: def.type,
        nom: def.nom,
        icone: null,
        couleur: null,
        est_predefinie: true,
        created_at: horodatage(),
      });
    }
  }
  await tx.done;
}

// ---------------------------------------------------------------------------
// Lecture globale / remplacement global (import, réinitialisation)
// ---------------------------------------------------------------------------

export async function chargeDonnees(): Promise<DonneesComplete> {
  const db = await ouvreBase();
  const tx = db.transaction(
    [
      'comptes',
      'categories',
      'revenus',
      'echeances_revenus',
      'depenses',
      'charges',
      'echeances_charges',
      'credits',
      'echeances_credits',
      'objectifs_epargne',
      'mouvements_epargne',
    ],
    'readonly',
  );
  const [
    comptes,
    categories,
    revenus,
    echeancesRevenus,
    depenses,
    charges,
    echeancesCharges,
    credits,
    echeancesCredits,
    objectifs,
    mouvements,
  ] = await Promise.all([
    tx.objectStore('comptes').getAll(),
    tx.objectStore('categories').getAll(),
    tx.objectStore('revenus').getAll(),
    tx.objectStore('echeances_revenus').getAll(),
    tx.objectStore('depenses').getAll(),
    tx.objectStore('charges').getAll(),
    tx.objectStore('echeances_charges').getAll(),
    tx.objectStore('credits').getAll(),
    tx.objectStore('echeances_credits').getAll(),
    tx.objectStore('objectifs_epargne').getAll(),
    tx.objectStore('mouvements_epargne').getAll(),
  ]);
  await tx.done;
  return {
    compte: comptes[0] ?? null,
    categories,
    revenus,
    echeances_revenus: echeancesRevenus,
    depenses,
    charges,
    echeances_charges: echeancesCharges,
    credits,
    echeances_credits: echeancesCredits,
    objectifs_epargne: objectifs,
    mouvements_epargne: mouvements,
  };
}

/** Remplacement intégral en une transaction (import §6.4, réinitialisation). */
export async function remplaceTout(donnees: DonneesComplete): Promise<void> {
  const db = await ouvreBase();
  const tx = db.transaction(
    [
      'comptes',
      'categories',
      'revenus',
      'echeances_revenus',
      'depenses',
      'charges',
      'echeances_charges',
      'credits',
      'echeances_credits',
      'objectifs_epargne',
      'mouvements_epargne',
    ],
    'readwrite',
  );
  await Promise.all([
    tx.objectStore('comptes').clear(),
    tx.objectStore('categories').clear(),
    tx.objectStore('revenus').clear(),
    tx.objectStore('echeances_revenus').clear(),
    tx.objectStore('depenses').clear(),
    tx.objectStore('charges').clear(),
    tx.objectStore('echeances_charges').clear(),
    tx.objectStore('credits').clear(),
    tx.objectStore('echeances_credits').clear(),
    tx.objectStore('objectifs_epargne').clear(),
    tx.objectStore('mouvements_epargne').clear(),
  ]);

  if (donnees.compte) {
    await tx.objectStore('comptes').put(donnees.compte);
  }
  for (const c of donnees.categories) await tx.objectStore('categories').put(c);
  for (const r of donnees.revenus) await tx.objectStore('revenus').put(r);
  for (const e of donnees.echeances_revenus) await tx.objectStore('echeances_revenus').put(e);
  for (const d of donnees.depenses) await tx.objectStore('depenses').put(d);
  for (const c of donnees.charges) await tx.objectStore('charges').put(c);
  for (const e of donnees.echeances_charges) await tx.objectStore('echeances_charges').put(e);
  for (const c of donnees.credits) await tx.objectStore('credits').put(c);
  for (const e of donnees.echeances_credits) await tx.objectStore('echeances_credits').put(e);
  for (const o of donnees.objectifs_epargne) await tx.objectStore('objectifs_epargne').put(o);
  for (const m of donnees.mouvements_epargne) await tx.objectStore('mouvements_epargne').put(m);
  await tx.done;
}

export async function reinitialiseDonnees(): Promise<void> {
  await remplaceTout(donneesVides());
}

// ---------------------------------------------------------------------------
// Suppressions : instantanés pour la corbeille du Journal (SPEC-JOURNAL §3)
// ---------------------------------------------------------------------------

/** Construit l'instantané durable d'une opération supprimée (§9.4). */
function fabriqueSuppression(payload: PayloadSuppression): Suppression {
  const base = { id: genererId(), nature: payload.nature, date_suppression: aujourdhui() };
  switch (payload.nature) {
    case 'revenu':
      return { ...base, libelle: payload.objet.libelle, montant: payload.objet.montant, sens: 'entree', payload };
    case 'depense':
      return { ...base, libelle: payload.objet.libelle, montant: payload.objet.montant, sens: 'sortie', payload };
    case 'charge':
      return { ...base, libelle: payload.objet.libelle, montant: payload.objet.montant, sens: 'sortie', payload };
    case 'credit':
      return { ...base, libelle: payload.objet.libelle, montant: payload.objet.mensualite, sens: 'sortie', payload };
    case 'objectif':
      return { ...base, libelle: payload.objet.libelle, montant: payload.objet.cible, sens: 'epargne', payload };
    case 'mouvement_epargne':
      return {
        ...base,
        libelle: payload.objet.libelle ?? (payload.objet.type === 'versement' ? 'Versement' : 'Retrait'),
        montant: payload.objet.montant,
        sens: 'epargne',
        payload,
      };
  }
}

// ---------------------------------------------------------------------------
// Compte singleton (§1.1 / §7.6)
// ---------------------------------------------------------------------------

export async function estPremierLancement(): Promise<boolean> {
  const db = await ouvreBase();
  const comptes = await db.getAll('comptes');
  return comptes.length === 0;
}

export interface NouveauCompte {
  nom?: string;
  solde_initial: number;
  date_reference: DateISO;
  monnaie?: string;
  seuil_journee_charge?: number | null;
}

/** Crée le compte unique (premier lancement) et pré-sème les catégories §1.2. */
export async function initialiseCompte(input: NouveauCompte): Promise<Compte> {
  exige(Number.isFinite(input.solde_initial), 'Solde initial invalide : nombre attendu.');
  const db = await ouvreBase();
  const existants = await db.getAll('comptes');
  exige(existants.length === 0, 'Un compte existe déjà : un seul compte est autorisé (§7.6).');
  await assureCategoriesPredefinies();
  const compte: Compte = {
    id: genererId(),
    nom: input.nom === undefined ? 'Compte principal' : verifieLibelle(input.nom, 'Nom du compte'),
    solde_initial: round2(input.solde_initial),
    date_reference: verifieDate(input.date_reference, 'Date de référence'),
    monnaie: (input.monnaie ?? 'EUR').toUpperCase(),
    seuil_journee_charge:
      input.seuil_journee_charge === null || input.seuil_journee_charge === undefined
        ? null
        : round2(input.seuil_journee_charge),
    created_at: horodatage(),
  };
  await db.put('comptes', compte);
  return compte;
}

export async function majCompte(maj: Partial<NouveauCompte>): Promise<Compte> {
  const db = await ouvreBase();
  const comptes = await db.getAll('comptes');
  const existant = comptes[0];
  exige(existant !== undefined, 'Aucun compte à modifier : commencez par le premier lancement.');
  const compte: Compte = {
    ...existant,
    nom: maj.nom === undefined ? existant.nom : verifieLibelle(maj.nom, 'Nom du compte'),
    solde_initial: maj.solde_initial === undefined ? existant.solde_initial : round2(maj.solde_initial),
    date_reference:
      maj.date_reference === undefined ? existant.date_reference : verifieDate(maj.date_reference, 'Date de référence'),
    monnaie: maj.monnaie === undefined ? existant.monnaie : maj.monnaie.toUpperCase(),
    seuil_journee_charge:
      maj.seuil_journee_charge === undefined
        ? existant.seuil_journee_charge
        : maj.seuil_journee_charge === null
          ? null
          : round2(maj.seuil_journee_charge),
  };
  await db.put('comptes', compte);
  return compte;
}

// ---------------------------------------------------------------------------
// Catégories (§1.2)
// ---------------------------------------------------------------------------

export interface NouvelleCategorie {
  type: 'revenu' | 'depense';
  nom: string;
  icone?: string | null;
  couleur?: string | null;
}

export async function ajouteCategorie(input: NouvelleCategorie): Promise<Categorie> {
  exige(input.type === 'revenu' || input.type === 'depense', 'Type de catégorie invalide (revenu ou depense).');
  const nom = verifieLibelle(input.nom, 'Nom de catégorie');
  const db = await ouvreBase();
  const existantes = await db.getAll('categories');
  exige(
    !categorieEnConflit(existantes, input.type, nom),
    `Une catégorie « ${nom} » existe déjà pour ce type.`,
  );
  const categorie: Categorie = {
    id: genererId(),
    type: input.type,
    nom,
    icone: input.icone ?? null,
    couleur: input.couleur ?? null,
    est_predefinie: false,
    created_at: horodatage(),
  };
  await db.put('categories', categorie);
  return categorie;
}

export async function majCategorie(
  id: Id,
  maj: { nom?: string; icone?: string | null; couleur?: string | null },
): Promise<Categorie> {
  const db = await ouvreBase();
  const existante = await db.get('categories', id);
  exige(existe(existante), 'Catégorie introuvable.');
  const cat = existante as Categorie;
  exige(!cat.est_predefinie, 'Une catégorie prédéfinie ne peut pas être modifiée (§1.2).');
  const nom = maj.nom === undefined ? cat.nom : verifieLibelle(maj.nom, 'Nom de catégorie');
  if (nom !== cat.nom) {
    const existantes = await db.getAll('categories');
    exige(
      !categorieEnConflit(existantes, cat.type, nom, id),
      `Une catégorie « ${nom} » existe déjà pour ce type.`,
    );
  }
  const majoree: Categorie = {
    ...cat,
    nom,
    icone: maj.icone === undefined ? cat.icone : maj.icone,
    couleur: maj.couleur === undefined ? cat.couleur : maj.couleur,
  };
  await db.put('categories', majoree);
  return majoree;
}

export async function supprimeCategorie(id: Id): Promise<void> {
  const db = await ouvreBase();
  const existante = await db.get('categories', id);
  exige(existe(existante), 'Catégorie introuvable.');
  const cat = existante as Categorie;
  exige(!cat.est_predefinie, 'Une catégorie prédéfinie ne peut pas être supprimée (§1.2).');
  const donnees = await chargeDonnees();
  exige(
    !categorieReferenciee(id, donnees),
    `Impossible de supprimer « ${cat.nom} » : des mouvements l'utilisent encore (§1.2).`,
  );
  await db.delete('categories', id);
}

// ---------------------------------------------------------------------------
// Revenus (§1.3/§1.4) — templates + échéances matérialisées
// ---------------------------------------------------------------------------

export interface NouveauRevenu {
  libelle: string;
  montant: number;
  categorie_id: Id;
  est_recurrent?: boolean;
  frequence_unite?: FrequenceUnite | null;
  frequence_valeur?: number | null;
  date_debut: DateISO;
  date_fin?: DateISO | null;
  statut?: StatutMouvement;
  date_paiement?: DateISO | null;
  est_exceptionnel?: boolean;
  /** Description facultative (alignée sur `Depense.note`). */
  note?: string | null;
}

function construitRevenu(input: NouveauRevenu, id: Id, created_at: string): Revenu {
  const estRecurrent = input.est_recurrent ?? false;
  const freq = estRecurrent
    ? verifieFrequence(input.frequence_unite, input.frequence_valeur)
    : { frequence_unite: null, frequence_valeur: null };
  const dateDebut = verifieDate(input.date_debut, 'Date de début');
  const dateFin = verifieDateNullable(input.date_fin, 'Date de fin');
  exige(dateFin === null || dateFin >= dateDebut, 'Date de fin antérieure à la date de début.');
  const statut: StatutMouvement = input.statut ?? 'prevu';
  exige(statut === 'prevu' || statut === 'paye', 'Statut invalide (prevu ou paye).');
  return {
    id,
    libelle: verifieLibelle(input.libelle),
    montant: verifieMontant(input.montant),
    categorie_id: input.categorie_id,
    est_recurrent: estRecurrent,
    frequence_unite: freq.frequence_unite,
    frequence_valeur: freq.frequence_valeur,
    date_debut: dateDebut,
    date_fin: dateFin,
    statut,
    date_paiement: verifieDateNullable(input.date_paiement, 'Date de paiement'),
    est_exceptionnel: input.est_exceptionnel ?? false,
    note: input.note ?? null,
    created_at,
  };
}

function nouvelleEcheanceRevenu(
  revenuId: Id,
  occ: { date_echeance: DateISO; montant: number },
): EcheanceRevenu {
  return {
    id: genererId(),
    revenu_id: revenuId,
    date_echeance: occ.date_echeance,
    montant: occ.montant,
    statut: 'en_attente',
    date_paiement: null,
    created_at: horodatage(),
  };
}

export async function ajouteRevenu(
  input: NouveauRevenu,
): Promise<{ revenu: Revenu; echeances: EcheanceRevenu[] }> {
  const revenu = construitRevenu(input, genererId(), horodatage());
  const echeances = revenu.est_recurrent
    ? occurrencesAvecSnapshot(
        {
          frequence_unite: revenu.frequence_unite as FrequenceUnite,
          frequence_valeur: revenu.frequence_valeur as number,
          date_debut: revenu.date_debut,
          date_fin: revenu.date_fin,
        },
        revenu.montant,
        revenu.date_debut,
        horizonMaterialisation(),
      ).map((o) => nouvelleEcheanceRevenu(revenu.id, o))
    : [];

  const db = await ouvreBase();
  const tx = db.transaction(['revenus', 'echeances_revenus'], 'readwrite');
  await tx.objectStore('revenus').put(revenu);
  for (const e of echeances) await tx.objectStore('echeances_revenus').put(e);
  await tx.done;
  return { revenu, echeances };
}

export async function majRevenu(id: Id, maj: Partial<NouveauRevenu>): Promise<Revenu> {
  const db = await ouvreBase();
  const tx = db.transaction(['revenus', 'echeances_revenus'], 'readwrite');
  const existant = await tx.objectStore('revenus').get(id);
  exige(existe(existant), 'Revenu introuvable.');
  const revenu = construitRevenu({ ...(existant as Revenu), ...maj }, id, (existant as Revenu).created_at);
  await tx.objectStore('revenus').put(revenu);

  const echeances = await tx.objectStore('echeances_revenus').index('par-parent').getAll(id);
  const auj = aujourdhui();
  if (revenu.est_recurrent) {
    const occurrences = occurrencesAvecSnapshot(
      {
        frequence_unite: revenu.frequence_unite as FrequenceUnite,
        frequence_valeur: revenu.frequence_valeur as number,
        date_debut: revenu.date_debut,
        date_fin: revenu.date_fin,
      },
      revenu.montant,
      auj,
      horizonMaterialisation(),
    );
    const plan = planifieRegenerationEcheances({ occurrences, echeancesExistantes: echeances, aujourdHui: auj });
    for (const idSuppr of plan.aSupprimerIds) await tx.objectStore('echeances_revenus').delete(idSuppr);
    for (const occ of plan.aCreer) await tx.objectStore('echeances_revenus').put(nouvelleEcheanceRevenu(id, occ));
  } else {
    for (const idSuppr of selectionneEcheancesASupprimer(echeances, auj)) {
      await tx.objectStore('echeances_revenus').delete(idSuppr);
    }
  }
  await tx.done;
  return revenu;
}

export async function supprimeRevenu(id: Id): Promise<Suppression> {
  const db = await ouvreBase();
  const tx = db.transaction(['revenus', 'echeances_revenus', 'suppressions'], 'readwrite');
  const revenu = await tx.objectStore('revenus').get(id);
  exige(existe(revenu), 'Revenu introuvable.');
  await tx.objectStore('revenus').delete(id);
  const echeances = await tx.objectStore('echeances_revenus').index('par-parent').getAll(id);
  // §6.3 : échéances futures non payées supprimées, historique et paiements conservés.
  const idsSuppr = selectionneEcheancesASupprimer(echeances, aujourdhui());
  for (const idSuppr of idsSuppr) {
    await tx.objectStore('echeances_revenus').delete(idSuppr);
  }
  // Instantané durable pour la corbeille du Journal : template + échéances
  // supprimées uniquement (les payées restent en base, §3.4 SPEC-JOURNAL).
  const snapshot = fabriqueSuppression({
    nature: 'revenu',
    objet: revenu as Revenu,
    enfants: echeances.filter((e) => idsSuppr.includes(e.id)),
  });
  await tx.objectStore('suppressions').put(snapshot);
  await tx.done;
  return snapshot;
}

// ---------------------------------------------------------------------------
// Charges (§1.6/§1.7)
// ---------------------------------------------------------------------------

export interface NouvelleCharge {
  libelle: string;
  montant: number;
  categorie_id: Id;
  frequence_unite: FrequenceUnite;
  frequence_valeur: number;
  date_debut: DateISO;
  date_fin?: DateISO | null;
  actif?: boolean;
  moyen_paiement?: string | null;
  /** Description facultative. */
  note?: string | null;
}

function construitCharge(input: NouvelleCharge, id: Id, created_at: string): Charge {
  const freq = verifieFrequence(input.frequence_unite, input.frequence_valeur);
  const dateDebut = verifieDate(input.date_debut, 'Date de début');
  const dateFin = verifieDateNullable(input.date_fin, 'Date de fin');
  exige(dateFin === null || dateFin >= dateDebut, 'Date de fin antérieure à la date de début.');
  return {
    id,
    libelle: verifieLibelle(input.libelle),
    montant: verifieMontant(input.montant),
    categorie_id: input.categorie_id,
    frequence_unite: freq.frequence_unite,
    frequence_valeur: freq.frequence_valeur,
    date_debut: dateDebut,
    date_fin: dateFin,
    actif: input.actif ?? true,
    moyen_paiement: input.moyen_paiement ?? null,
    note: input.note ?? null,
    created_at,
  };
}

function nouvelleEcheanceCharge(
  chargeId: Id,
  occ: { date_echeance: DateISO; montant: number },
): EcheanceCharge {
  return {
    id: genererId(),
    charge_id: chargeId,
    date_echeance: occ.date_echeance,
    montant: occ.montant,
    statut: 'en_attente',
    date_paiement: null,
    created_at: horodatage(),
  };
}

export async function ajouteCharge(
  input: NouvelleCharge,
): Promise<{ charge: Charge; echeances: EcheanceCharge[] }> {
  const charge = construitCharge(input, genererId(), horodatage());
  const echeances = occurrencesAvecSnapshot(
    {
      frequence_unite: charge.frequence_unite,
      frequence_valeur: charge.frequence_valeur,
      date_debut: charge.date_debut,
      date_fin: charge.date_fin,
    },
    charge.montant,
    charge.date_debut,
    horizonMaterialisation(),
  ).map((o) => nouvelleEcheanceCharge(charge.id, o));

  const db = await ouvreBase();
  const tx = db.transaction(['charges', 'echeances_charges'], 'readwrite');
  await tx.objectStore('charges').put(charge);
  for (const e of echeances) await tx.objectStore('echeances_charges').put(e);
  await tx.done;
  return { charge, echeances };
}

export async function majCharge(id: Id, maj: Partial<NouvelleCharge>): Promise<Charge> {
  const db = await ouvreBase();
  const tx = db.transaction(['charges', 'echeances_charges'], 'readwrite');
  const existant = await tx.objectStore('charges').get(id);
  exige(existe(existant), 'Charge introuvable.');
  const charge = construitCharge({ ...(existant as Charge), ...maj }, id, (existant as Charge).created_at);
  await tx.objectStore('charges').put(charge);

  const echeances = await tx.objectStore('echeances_charges').index('par-parent').getAll(id);
  const auj = aujourdhui();
  if (charge.actif) {
    // §2.7 : seules les échéances futures sont régénérées (snapshots conservés).
    const occurrences = occurrencesAvecSnapshot(
      {
        frequence_unite: charge.frequence_unite,
        frequence_valeur: charge.frequence_valeur,
        date_debut: charge.date_debut,
        date_fin: charge.date_fin,
      },
      charge.montant,
      auj,
      horizonMaterialisation(),
    );
    const plan = planifieRegenerationEcheances({ occurrences, echeancesExistantes: echeances, aujourdHui: auj });
    for (const idSuppr of plan.aSupprimerIds) await tx.objectStore('echeances_charges').delete(idSuppr);
    for (const occ of plan.aCreer) await tx.objectStore('echeances_charges').put(nouvelleEcheanceCharge(id, occ));
  }
  // §2.6 : actif = false gèle la génération ; les échéances existantes restent.
  await tx.done;
  return charge;
}

export async function supprimeCharge(id: Id): Promise<Suppression> {
  const db = await ouvreBase();
  const tx = db.transaction(['charges', 'echeances_charges', 'suppressions'], 'readwrite');
  const charge = await tx.objectStore('charges').get(id);
  exige(existe(charge), 'Charge introuvable.');
  await tx.objectStore('charges').delete(id);
  const echeances = await tx.objectStore('echeances_charges').index('par-parent').getAll(id);
  const idsSuppr = selectionneEcheancesASupprimer(echeances, aujourdhui());
  for (const idSuppr of idsSuppr) {
    await tx.objectStore('echeances_charges').delete(idSuppr);
  }
  const snapshot = fabriqueSuppression({
    nature: 'charge',
    objet: charge as Charge,
    enfants: echeances.filter((e) => idsSuppr.includes(e.id)),
  });
  await tx.objectStore('suppressions').put(snapshot);
  await tx.done;
  return snapshot;
}

// ---------------------------------------------------------------------------
// Crédits (§1.8/§1.9)
// ---------------------------------------------------------------------------

export interface NouveauCredit {
  libelle: string;
  capital_initial: number;
  taux_annuel: number;
  duree_mois: number;
  /** Défaut = mensualité calculée (§5.1). */
  mensualite?: number;
  /** Montant réel de la 1re mensualité s'il diffère ; null/absent = mensualité normale. */
  premiere_mensualite?: number | null;
  date_debut: DateISO;
  statut?: 'en_cours' | 'termine';
}

function construitCredit(input: NouveauCredit, id: Id, created_at: string): Credit {
  const capital = verifieMontant(input.capital_initial, 'Capital initial');
  exige(Number.isFinite(input.taux_annuel) && input.taux_annuel >= 0, 'Taux annuel invalide.');
  exige(Number.isInteger(input.duree_mois) && input.duree_mois >= 1, 'Durée invalide : nombre de mensualités ≥ 1 attendu.');
  const mensualite =
    input.mensualite === undefined
      ? calculeMensualite(capital, input.taux_annuel, input.duree_mois)
      : verifieMontant(input.mensualite, 'Mensualité');
  // 1re mensualité réelle : facultative, > 0 si renseignée (règle 2). Elle est
  // ignorée par le moteur quand duree_mois = 1 (l'unique échéance solde le CRD).
  const premiereMensualite =
    input.premiere_mensualite === undefined || input.premiere_mensualite === null
      ? null
      : verifieMontant(input.premiere_mensualite, 'Montant de la 1re mensualité');
  return {
    id,
    libelle: verifieLibelle(input.libelle),
    capital_initial: capital,
    taux_annuel: input.taux_annuel,
    duree_mois: input.duree_mois,
    mensualite,
    premiere_mensualite: premiereMensualite,
    date_debut: verifieDate(input.date_debut, 'Date de début'),
    statut: input.statut ?? 'en_cours',
    created_at,
  };
}

function nouvelleEcheanceCredit(
  creditId: Id,
  ligne: { date_echeance: DateISO; mensualite: number; crd_apres: number | null },
): EcheanceCredit {
  return {
    id: genererId(),
    credit_id: creditId,
    date_echeance: ligne.date_echeance,
    mensualite: ligne.mensualite,
    statut: 'en_attente',
    date_paiement: null,
    crd_apres: ligne.crd_apres,
    created_at: horodatage(),
  };
}

export async function ajouteCredit(
  input: NouveauCredit,
): Promise<{ credit: Credit; echeances: EcheanceCredit[] }> {
  const credit = construitCredit(input, genererId(), horodatage());
  const echeances = mensualitesAvecSnapshot(credit).map((l) => nouvelleEcheanceCredit(credit.id, l));

  const db = await ouvreBase();
  const tx = db.transaction(['credits', 'echeances_credits'], 'readwrite');
  await tx.objectStore('credits').put(credit);
  for (const e of echeances) await tx.objectStore('echeances_credits').put(e);
  await tx.done;
  return { credit, echeances };
}

export async function majCredit(id: Id, maj: Partial<NouveauCredit>): Promise<Credit> {
  const db = await ouvreBase();
  const tx = db.transaction(['credits', 'echeances_credits'], 'readwrite');
  const existant = await tx.objectStore('credits').get(id);
  exige(existe(existant), 'Crédit introuvable.');
  const credit = construitCredit({ ...(existant as Credit), ...maj }, id, (existant as Credit).created_at);
  await tx.objectStore('credits').put(credit);

  if (credit.statut === 'en_cours') {
    const echeances = await tx.objectStore('echeances_credits').index('par-parent').getAll(id);
    const auj = aujourdhui();
    const lignes = calculeMensualitesCredit(credit);
    const crdParDate = new Map(lignes.map((l) => [l.date_echeance, l.crd_apres]));
    const occurrences = lignes
      .filter((l) => l.date_echeance >= auj)
      .map((l) => ({ date_echeance: l.date_echeance, montant: l.mensualite }));
    const plan = planifieRegenerationEcheances({
      occurrences,
      echeancesExistantes: echeances.map((e) => ({
        id: e.id,
        date_echeance: e.date_echeance,
        montant: e.mensualite,
        statut: e.statut,
      })),
      aujourdHui: auj,
    });
    for (const idSuppr of plan.aSupprimerIds) await tx.objectStore('echeances_credits').delete(idSuppr);
    for (const occ of plan.aCreer) {
      await tx.objectStore('echeances_credits').put(
        nouvelleEcheanceCredit(id, {
          date_echeance: occ.date_echeance,
          mensualite: occ.montant,
          crd_apres: crdParDate.get(occ.date_echeance) ?? null,
        }),
      );
    }
  }
  await tx.done;
  return credit;
}

export async function supprimeCredit(id: Id): Promise<Suppression> {
  const db = await ouvreBase();
  const tx = db.transaction(['credits', 'echeances_credits', 'suppressions'], 'readwrite');
  const credit = await tx.objectStore('credits').get(id);
  exige(existe(credit), 'Crédit introuvable.');
  await tx.objectStore('credits').delete(id);
  const echeances = await tx.objectStore('echeances_credits').index('par-parent').getAll(id);
  const idsSuppr = selectionneEcheancesASupprimer(echeances, aujourdhui());
  for (const idSuppr of idsSuppr) {
    await tx.objectStore('echeances_credits').delete(idSuppr);
  }
  const snapshot = fabriqueSuppression({
    nature: 'credit',
    objet: credit as Credit,
    enfants: echeances.filter((e) => idsSuppr.includes(e.id)),
  });
  await tx.objectStore('suppressions').put(snapshot);
  await tx.done;
  return snapshot;
}

// ---------------------------------------------------------------------------
// Dépenses ponctuelles (§1.5)
// ---------------------------------------------------------------------------

export interface NouvelleDepense {
  libelle: string;
  montant: number;
  categorie_id: Id;
  date_depense: DateISO;
  statut?: StatutMouvement;
  date_paiement?: DateISO | null;
  note?: string | null;
}

function construitDepense(input: NouvelleDepense, id: Id, created_at: string): Depense {
  const statut: StatutMouvement = input.statut ?? 'prevu';
  exige(statut === 'prevu' || statut === 'paye', 'Statut invalide (prevu ou paye).');
  return {
    id,
    libelle: verifieLibelle(input.libelle),
    montant: verifieMontant(input.montant),
    categorie_id: input.categorie_id,
    date_depense: verifieDate(input.date_depense, 'Date de la dépense'),
    statut,
    date_paiement: verifieDateNullable(input.date_paiement, 'Date de paiement'),
    note: input.note ?? null,
    created_at,
  };
}

export async function ajouteDepense(input: NouvelleDepense): Promise<Depense> {
  const depense = construitDepense(input, genererId(), horodatage());
  const db = await ouvreBase();
  await db.put('depenses', depense);
  return depense;
}

export async function majDepense(id: Id, maj: Partial<NouvelleDepense>): Promise<Depense> {
  const db = await ouvreBase();
  const existante = await db.get('depenses', id);
  exige(existe(existante), 'Dépense introuvable.');
  // §1.5 : une dépense prévue devient payée en modifiant sa ligne, jamais en
  // en créant une seconde.
  const depense = construitDepense({ ...(existante as Depense), ...maj }, id, (existante as Depense).created_at);
  await db.put('depenses', depense);
  return depense;
}

export async function supprimeDepense(id: Id): Promise<Suppression> {
  const db = await ouvreBase();
  const tx = db.transaction(['depenses', 'suppressions'], 'readwrite');
  const depense = await tx.objectStore('depenses').get(id);
  exige(existe(depense), 'Dépense introuvable.');
  await tx.objectStore('depenses').delete(id);
  const snapshot = fabriqueSuppression({ nature: 'depense', objet: depense as Depense, enfants: [] });
  await tx.objectStore('suppressions').put(snapshot);
  await tx.done;
  return snapshot;
}

// ---------------------------------------------------------------------------
// Échéances : statuts (§2.5) et annulation de paiement (§6.3)
// ---------------------------------------------------------------------------

export type NatureEcheance = 'revenu' | 'charge' | 'credit';

export interface MajStatutEcheance {
  statut: 'en_attente' | 'paye' | 'ignore';
  date_paiement: DateISO | null;
}

/** Applique un statut d'échéance (une écriture atomique par opération). */
async function appliqueStatutEcheance(
  nature: NatureEcheance,
  id: Id,
  maj: MajStatutEcheance,
): Promise<void> {
  const db = await ouvreBase();
  if (nature === 'revenu') {
    const e = await db.get('echeances_revenus', id);
    exige(existe(e), 'Échéance introuvable.');
    // Idempotence : re-payer une échéance déjà payée est un no-op — la date de
    // paiement d'origine est conservée (aucune seconde déduction possible, D4).
    if ((e as EcheanceRevenu).statut === 'paye' && maj.statut === 'paye') return;
    await db.put('echeances_revenus', { ...(e as EcheanceRevenu), ...maj });
    return;
  }
  if (nature === 'charge') {
    const e = await db.get('echeances_charges', id);
    exige(existe(e), 'Échéance introuvable.');
    if ((e as EcheanceCharge).statut === 'paye' && maj.statut === 'paye') return;
    await db.put('echeances_charges', { ...(e as EcheanceCharge), ...maj });
    return;
  }
  // nature === 'credit' : la mise à jour du statut du crédit est jointe dans
  // la même transaction (§5.2 : CRD = 0 ⇒ statut 'termine').
  const tx = db.transaction(['echeances_credits', 'credits'], 'readwrite');
  const e = await tx.objectStore('echeances_credits').get(id);
  exige(existe(e), 'Échéance introuvable.');
  if ((e as EcheanceCredit).statut === 'paye' && maj.statut === 'paye') {
    await tx.done;
    return;
  }
  await tx.objectStore('echeances_credits').put({ ...(e as EcheanceCredit), ...maj });

  const credit = await tx.objectStore('credits').get((e as EcheanceCredit).credit_id);
  if (credit) {
    const echeances = await tx.objectStore('echeances_credits').index('par-parent').getAll(credit.id);
    const toutesPayees =
      echeances.length >= credit.duree_mois && echeances.every((l) => l.statut === 'paye');
    const crdNul = echeances.some((l) => l.statut === 'paye' && l.crd_apres === 0);
    if (toutesPayees || crdNul) {
      if (credit.statut !== 'termine') {
        await tx.objectStore('credits').put({ ...credit, statut: 'termine' });
      }
    } else if (credit.statut === 'termine') {
      // Annulation d'un paiement sur un crédit soldé : retour en cours.
      await tx.objectStore('credits').put({ ...credit, statut: 'en_cours' });
    }
  }
  await tx.done;
}

/** §2.5 — marquer une échéance payée : aucun mouvement n'est créé en plus.
 * Date de paiement par défaut : la date de l'échéance elle-même (jamais
 * « aujourd'hui ») ; l'appelant peut toujours fournir une autre date. */
export async function marqueEcheancePayee(
  nature: NatureEcheance,
  id: Id,
  datePaiement?: DateISO,
): Promise<void> {
  let date = datePaiement;
  if (date === undefined) {
    date = await dateDeLEcheance(nature, id);
  }
  verifieDate(date, 'Date de paiement');
  await appliqueStatutEcheance(nature, id, { statut: 'paye', date_paiement: date });
}

/** Date de l'échéance (utile au défaut de `marqueEcheancePayee`). */
async function dateDeLEcheance(nature: NatureEcheance, id: Id): Promise<DateISO> {
  const db = await ouvreBase();
  const e =
    nature === 'revenu'
      ? await db.get('echeances_revenus', id)
      : nature === 'charge'
        ? await db.get('echeances_charges', id)
        : await db.get('echeances_credits', id);
  exige(existe(e), 'Échéance introuvable.');
  return (e as { date_echeance: DateISO }).date_echeance;
}

/** §6.3 — supprimer un paiement = repasser l'échéance à `en_attente`. */
export async function annulePaiement(nature: NatureEcheance, id: Id): Promise<void> {
  await appliqueStatutEcheance(nature, id, { statut: 'en_attente', date_paiement: null });
}

/** §2.5 — sauter/annuler une occurrence (abonnement suspendu…). */
export async function ignoreEcheance(nature: NatureEcheance, id: Id): Promise<void> {
  await appliqueStatutEcheance(nature, id, { statut: 'ignore', date_paiement: null });
}

// ---------------------------------------------------------------------------
// Épargne (§1.10/§1.11)
// ---------------------------------------------------------------------------

export interface NouvelObjectif {
  libelle: string;
  cible: number;
  echeance_cible?: DateISO | null;
}

export async function ajouteObjectif(input: NouvelObjectif): Promise<ObjectifEpargne> {
  const objectif: ObjectifEpargne = {
    id: genererId(),
    libelle: verifieLibelle(input.libelle, "Libellé de l'objectif"),
    cible: verifieMontant(input.cible, 'Cible'),
    echeance_cible: verifieDateNullable(input.echeance_cible, 'Échéance cible'),
    created_at: horodatage(),
  };
  const db = await ouvreBase();
  await db.put('objectifs_epargne', objectif);
  return objectif;
}

export async function majObjectif(id: Id, maj: Partial<NouvelObjectif>): Promise<ObjectifEpargne> {
  const db = await ouvreBase();
  const existant = await db.get('objectifs_epargne', id);
  exige(existe(existant), 'Objectif introuvable.');
  const objectif: ObjectifEpargne = {
    ...(existant as ObjectifEpargne),
    libelle: maj.libelle === undefined ? (existant as ObjectifEpargne).libelle : verifieLibelle(maj.libelle, "Libellé de l'objectif"),
    cible: maj.cible === undefined ? (existant as ObjectifEpargne).cible : verifieMontant(maj.cible, 'Cible'),
    echeance_cible:
      maj.echeance_cible === undefined
        ? (existant as ObjectifEpargne).echeance_cible
        : verifieDateNullable(maj.echeance_cible, 'Échéance cible'),
  };
  await db.put('objectifs_epargne', objectif);
  return objectif;
}

/** §6.3 — les mouvements liés deviennent `objectif_id = NULL` (E conservée). */
export async function supprimeObjectif(id: Id): Promise<Suppression> {
  const db = await ouvreBase();
  const tx = db.transaction(['objectifs_epargne', 'mouvements_epargne', 'suppressions'], 'readwrite');
  const objectif = await tx.objectStore('objectifs_epargne').get(id);
  exige(existe(objectif), 'Objectif introuvable.');
  await tx.objectStore('objectifs_epargne').delete(id);
  const mouvements = await tx.objectStore('mouvements_epargne').index('par-objectif').getAll(id);
  for (const m of mouvements) {
    await tx.objectStore('mouvements_epargne').put({ ...m, objectif_id: null });
  }
  // Instantané : l'objectif + ses mouvements avec leur lien (restaurés à
  // l'identique par `restaureObjectif`, §3.8 SPEC-JOURNAL).
  const snapshot = fabriqueSuppression({
    nature: 'objectif',
    objet: objectif as ObjectifEpargne,
    enfants: mouvements,
  });
  await tx.objectStore('suppressions').put(snapshot);
  await tx.done;
  return snapshot;
}

export interface NouveauMouvementEpargne {
  objectif_id?: Id | null;
  type: 'versement' | 'retrait';
  montant: number;
  date_mouvement: DateISO;
  statut?: 'prevu' | 'realise';
  libelle?: string | null;
}

export async function ajouteMouvementEpargne(input: NouveauMouvementEpargne): Promise<MouvementEpargne> {
  exige(input.type === 'versement' || input.type === 'retrait', 'Type de mouvement invalide (versement ou retrait).');
  const mouvement: MouvementEpargne = {
    id: genererId(),
    objectif_id: input.objectif_id ?? null,
    type: input.type,
    montant: verifieMontant(input.montant),
    date_mouvement: verifieDate(input.date_mouvement, 'Date du mouvement'),
    statut: input.statut ?? 'realise',
    libelle: input.libelle ?? null,
    created_at: horodatage(),
  };
  const db = await ouvreBase();
  if (mouvement.objectif_id !== null) {
    const objectif = await db.get('objectifs_epargne', mouvement.objectif_id);
    exige(existe(objectif), 'Objectif d’épargne introuvable.');
  }
  await db.put('mouvements_epargne', mouvement);
  return mouvement;
}

export async function majMouvementEpargne(
  id: Id,
  maj: Partial<NouveauMouvementEpargne>,
): Promise<MouvementEpargne> {
  const db = await ouvreBase();
  const existant = await db.get('mouvements_epargne', id);
  exige(existe(existant), 'Mouvement d’épargne introuvable.');
  const m = existant as MouvementEpargne;
  const mouvement: MouvementEpargne = {
    ...m,
    objectif_id: maj.objectif_id === undefined ? m.objectif_id : maj.objectif_id,
    type: maj.type ?? m.type,
    montant: maj.montant === undefined ? m.montant : verifieMontant(maj.montant),
    date_mouvement:
      maj.date_mouvement === undefined ? m.date_mouvement : verifieDate(maj.date_mouvement, 'Date du mouvement'),
    statut: maj.statut ?? m.statut,
    libelle: maj.libelle === undefined ? m.libelle : maj.libelle,
  };
  await db.put('mouvements_epargne', mouvement);
  return mouvement;
}

export async function supprimeMouvementEpargne(id: Id): Promise<Suppression> {
  const db = await ouvreBase();
  const tx = db.transaction(['mouvements_epargne', 'suppressions'], 'readwrite');
  const mouvement = await tx.objectStore('mouvements_epargne').get(id);
  exige(existe(mouvement), 'Mouvement d’épargne introuvable.');
  await tx.objectStore('mouvements_epargne').delete(id);
  const snapshot = fabriqueSuppression({
    nature: 'mouvement_epargne',
    objet: mouvement as MouvementEpargne,
    enfants: [],
  });
  await tx.objectStore('suppressions').put(snapshot);
  await tx.done;
  return snapshot;
}

// ---------------------------------------------------------------------------

function existe<T>(v: T | undefined | null): v is T {
  return v !== undefined && v !== null;
}
