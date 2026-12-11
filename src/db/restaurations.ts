/**
 * Restauration après « Annuler » sur un toast de suppression (SPEC-UI §2.8).
 *
 * La suppression (§6.3) conserve l'historique payé mais efface les échéances
 * futures non payées : l'annulation doit donc réécrire l'objet ET toutes ses
 * échéances exactement comme elles étaient (identifiants compris), sans rien
 * régénérer. Opération écrite en une transaction, complémentaire de
 * `src/db/repositories.ts` (non modifié).
 */
import type {
  Charge,
  Credit,
  Depense,
  EcheanceCharge,
  EcheanceCredit,
  EcheanceRevenu,
  MouvementEpargne,
  ObjectifEpargne,
  Revenu,
} from '../types';
import { ouvreBase } from './db';

/** Restaure un revenu et toutes ses échéances à l'état antérieur à la suppression. */
export async function restaureRevenu(revenu: Revenu, echeances: EcheanceRevenu[]): Promise<void> {
  const db = await ouvreBase();
  const tx = db.transaction(['revenus', 'echeances_revenus'], 'readwrite');
  await tx.objectStore('revenus').put(revenu);
  for (const e of echeances) {
    await tx.objectStore('echeances_revenus').put(e);
  }
  await tx.done;
}

/** Restaure une dépense supprimée (aucun enfant, aucune régénération). */
export async function restaureDepense(depense: Depense): Promise<void> {
  const db = await ouvreBase();
  await db.put('depenses', depense);
}

/** Restaure une charge et toutes ses échéances (§6.3) sans rien régénérer. */
export async function restaureCharge(charge: Charge, echeances: EcheanceCharge[]): Promise<void> {
  const db = await ouvreBase();
  const tx = db.transaction(['charges', 'echeances_charges'], 'readwrite');
  await tx.objectStore('charges').put(charge);
  for (const e of echeances) {
    await tx.objectStore('echeances_charges').put(e);
  }
  await tx.done;
}

/** Restaure un crédit et toutes ses mensualités (§6.3) sans rien régénérer. */
export async function restaureCredit(credit: Credit, echeances: EcheanceCredit[]): Promise<void> {
  const db = await ouvreBase();
  const tx = db.transaction(['credits', 'echeances_credits'], 'readwrite');
  await tx.objectStore('credits').put(credit);
  for (const e of echeances) {
    await tx.objectStore('echeances_credits').put(e);
  }
  await tx.done;
}

/**
 * Restaure un objectif d'épargne et rétablit le lien de ses mouvements
 * (`supprimeObjectif` met `objectif_id = NULL`, §6.3).
 */
export async function restaureObjectif(
  objectif: ObjectifEpargne,
  mouvements: MouvementEpargne[],
): Promise<void> {
  const db = await ouvreBase();
  const tx = db.transaction(['objectifs_epargne', 'mouvements_epargne'], 'readwrite');
  await tx.objectStore('objectifs_epargne').put(objectif);
  for (const m of mouvements) {
    await tx.objectStore('mouvements_epargne').put(m);
  }
  await tx.done;
}

/** Restaure un mouvement d'épargne supprimé (aucun effet sur le solde, D2). */
export async function restaureMouvementEpargne(mouvement: MouvementEpargne): Promise<void> {
  const db = await ouvreBase();
  await db.put('mouvements_epargne', mouvement);
}
