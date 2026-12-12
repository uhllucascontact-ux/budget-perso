/**
 * Base locale IndexedDB — schéma §1 de specs/MODELE-FINANCIER.md.
 *
 * Principes :
 *  - Aucune donnée ne quitte le navigateur : la base est l'unique persistance.
 *  - Wrapper `idb` (promesses/transactions typées) : nos accès sont du CRUD
 *    simple à index peu nombreux, pas besoin d'une couche de requêtes (Dexie).
 *  - Versionnage : `VERSION_SCHEMA_BASE` + fonction `upgrade` incrémentale,
 *    permettant d'ajouter des versions (v2, v3…) sans migration cassante.
 */
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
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
  Id,
  MouvementEpargne,
  ObjectifEpargne,
  Revenu,
  Suppression,
} from '../types';

export const NOM_BASE = 'budgetperso';
export const VERSION_SCHEMA_BASE = 4;

export interface BudgetDB extends DBSchema {
  comptes: {
    key: Id;
    value: Compte;
  };
  categories: {
    key: Id;
    value: Categorie;
    indexes: { 'par-cle': [string, string] };
  };
  revenus: {
    key: Id;
    value: Revenu;
    indexes: { 'par-date': DateISO; 'par-categorie': Id };
  };
  echeances_revenus: {
    key: Id;
    value: EcheanceRevenu;
    indexes: { 'par-parent': Id; 'par-date': DateISO };
  };
  depenses: {
    key: Id;
    value: Depense;
    indexes: { 'par-date': DateISO; 'par-categorie': Id };
  };
  charges: {
    key: Id;
    value: Charge;
    indexes: { 'par-date': DateISO; 'par-categorie': Id };
  };
  echeances_charges: {
    key: Id;
    value: EcheanceCharge;
    indexes: { 'par-parent': Id; 'par-date': DateISO };
  };
  credits: {
    key: Id;
    value: Credit;
  };
  echeances_credits: {
    key: Id;
    value: EcheanceCredit;
    indexes: { 'par-parent': Id; 'par-date': DateISO };
  };
  objectifs_epargne: {
    key: Id;
    value: ObjectifEpargne;
  };
  mouvements_epargne: {
    key: Id;
    value: MouvementEpargne;
    indexes: { 'par-objectif': Id; 'par-date': DateISO };
  };
  suppressions: {
    key: Id;
    value: Suppression;
    indexes: { 'par-date': DateISO };
  };
}

export const NOMS_STORES = [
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
  'suppressions',
] as const;

export type NomStore = (typeof NOMS_STORES)[number];

let connexion: Promise<IDBPDatabase<BudgetDB>> | null = null;

/**
 * Ouvre (une seule fois) la base locale.
 * Refus explicite si IndexedDB est indisponible (navigation privée, ancien
 * navigateur) : l'application doit afficher une erreur plutôt que de perdre
 * silencieusement les données.
 */
export function ouvreBase(): Promise<IDBPDatabase<BudgetDB>> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(
      new Error(
        "Stockage local indisponible : IndexedDB n'est pas disponible dans ce navigateur. Vos données ne peuvent pas être enregistrées.",
      ),
    );
  }
  if (connexion === null) {
    connexion = openDB<BudgetDB>(NOM_BASE, VERSION_SCHEMA_BASE, {
      async upgrade(db, ancienneVersion, _nouvelleVersion, transaction) {
        // v1 — création initiale du schéma (§1).
        if (ancienneVersion < 1) {
          db.createObjectStore('comptes', { keyPath: 'id' });

          const categories = db.createObjectStore('categories', { keyPath: 'id' });
          // UNIQUE(type, nom) — §1.2 : pas de catégories homonymes.
          categories.createIndex('par-cle', ['type', 'nom'], { unique: true });

          const revenus = db.createObjectStore('revenus', { keyPath: 'id' });
          revenus.createIndex('par-date', 'date_debut');
          revenus.createIndex('par-categorie', 'categorie_id');

          const echeancesRevenus = db.createObjectStore('echeances_revenus', { keyPath: 'id' });
          echeancesRevenus.createIndex('par-parent', 'revenu_id');
          echeancesRevenus.createIndex('par-date', 'date_echeance');

          const depenses = db.createObjectStore('depenses', { keyPath: 'id' });
          depenses.createIndex('par-date', 'date_depense');
          depenses.createIndex('par-categorie', 'categorie_id');

          const charges = db.createObjectStore('charges', { keyPath: 'id' });
          charges.createIndex('par-date', 'date_debut');
          charges.createIndex('par-categorie', 'categorie_id');

          const echeancesCharges = db.createObjectStore('echeances_charges', { keyPath: 'id' });
          echeancesCharges.createIndex('par-parent', 'charge_id');
          echeancesCharges.createIndex('par-date', 'date_echeance');

          db.createObjectStore('credits', { keyPath: 'id' });

          const echeancesCredits = db.createObjectStore('echeances_credits', { keyPath: 'id' });
          echeancesCredits.createIndex('par-parent', 'credit_id');
          echeancesCredits.createIndex('par-date', 'date_echeance');

          db.createObjectStore('objectifs_epargne', { keyPath: 'id' });

          const mouvements = db.createObjectStore('mouvements_epargne', { keyPath: 'id' });
          mouvements.createIndex('par-objectif', 'objectif_id');
          mouvements.createIndex('par-date', 'date_mouvement');
        }
        // Les futures versions ajouteront leurs étapes ici :
        // if (ancienneVersion < 3) { ... }

        // v2 — champ `note` (description facultative) ajouté aux revenus :
        // normalisation des enregistrements existants (rétrolecture garantie).
        if (ancienneVersion < 2) {
          const revenus = transaction?.objectStore('revenus');
          if (revenus !== undefined) {
            const lignes = await revenus.getAll();
            for (const r of lignes) {
              await revenus.put({ ...r, note: r.note ?? null });
            }
          }
        }

        // v3 — corbeille du Journal (design/SPEC-JOURNAL §9.4) : instantanés
        // des opérations supprimées, conservation illimitée.
        if (ancienneVersion < 3) {
          const suppressions = db.createObjectStore('suppressions', { keyPath: 'id' });
          suppressions.createIndex('par-date', 'date_suppression');
        }

        // v4 — champ `premiere_mensualite` (montant réel de la 1re mensualité)
        // ajouté aux crédits : normalisation des enregistrements existants
        // (rétrolecture garantie, comme le champ `note` des revenus en v2).
        if (ancienneVersion < 4) {
          const credits = transaction?.objectStore('credits');
          if (credits !== undefined) {
            const lignes = await credits.getAll();
            for (const c of lignes) {
              await credits.put({ ...c, premiere_mensualite: c.premiere_mensualite ?? null });
            }
          }
        }
      },
      blocked() {
        console.warn('Base BudgetPerso bloquée par une autre onglet de l’application.');
      },
      blocking() {
        // Une autre onglet demande une mise à jour du schéma : libérer la connexion.
        void fermeBase();
      },
    });
  }
  return connexion;
}

/** Ferme la connexion (utile en tests et lors d'un blocage de version). */
export async function fermeBase(): Promise<void> {
  if (connexion !== null) {
    const db = await connexion.catch(() => null);
    connexion = null;
    db?.close();
  }
}
