/**
 * Export / import (§6.4 de specs/MODELE-FINANCIER.md).
 *  - JSON : sauvegarde autoritaire, ré-importable à l'identique (structure §6.4,
 *    identifiants en plus pour garantir la restitution exacte des liens
 *    parent/enfant et l'absence de régénération à l'import).
 *  - CSV  : export de consultation à plat des mouvements réalisés (non ré-importé).
 * Aucune de ces fonctions n'accède au réseau : tout reste dans le navigateur.
 */
import type {
  Categorie,
  Charge,
  Compte,
  Credit,
  DateISO,
  Depense,
  DonneesComplete,
  EcheanceCharge,
  EcheanceCredit,
  EcheanceRevenu,
  Id,
  ObjectifEpargne,
  MouvementEpargne,
  PayloadSuppression,
  Revenu,
  Suppression,
} from '../types';
import { donneesVides } from '../types';
import { genererId as genererIdentifiant } from '../id';
import { aujourdhui, estDateISO } from './dates';
import { formatDateAffichee } from '../format';

export const NOM_APP = 'BudgetPerso';
export const VERSION_SCHEMA = 1;

export type EcheanceRevenuExport = EcheanceRevenu & { revenu_libelle: string };
export type EcheanceChargeExport = EcheanceCharge & { charge_libelle: string };
export type EcheanceCreditExport = EcheanceCredit & { credit_libelle: string };

export interface SauvegardeJSON {
  app: string;
  version_schema: number;
  date_export: string;
  comptes: Compte[];
  categories: Categorie[];
  revenus: Revenu[];
  echeances_revenus: EcheanceRevenuExport[];
  depenses: Depense[];
  charges: Charge[];
  echeances_charges: EcheanceChargeExport[];
  credits: Credit[];
  echeances_credits: EcheanceCreditExport[];
  objectifs_epargne: ObjectifEpargne[];
  mouvements_epargne: MouvementEpargne[];
  /** Corbeille du Journal (SPEC-JOURNAL §3) — absente des anciens exports. */
  suppressions: Suppression[];
}

export type ResultatImport =
  | { ok: true; donnees: DonneesComplete; suppressions: Suppression[] }
  | { ok: false; erreurs: string[] };

// ---------------------------------------------------------------------------
// Export
// ---------------------------------------------------------------------------

export function exporteJSON(
  donnees: DonneesComplete,
  dateExport: DateISO = aujourdhui(),
  suppressions: Suppression[] = [],
): SauvegardeJSON {
  const libelleRevenu = indexLibelles(donnees.revenus);
  const libelleCharge = indexLibelles(donnees.charges);
  const libelleCredit = indexLibelles(donnees.credits);
  return {
    app: NOM_APP,
    version_schema: VERSION_SCHEMA,
    date_export: dateExport,
    comptes: donnees.compte ? [structuredCloneSimple(donnees.compte)] : [],
    categories: structuredCloneSimple(donnees.categories),
    revenus: structuredCloneSimple(donnees.revenus),
    echeances_revenus: donnees.echeances_revenus.map((e) => ({
      ...structuredCloneSimple(e),
      revenu_libelle: libelleRevenu.get(e.revenu_id) ?? '',
    })),
    depenses: structuredCloneSimple(donnees.depenses),
    charges: structuredCloneSimple(donnees.charges),
    echeances_charges: donnees.echeances_charges.map((e) => ({
      ...structuredCloneSimple(e),
      charge_libelle: libelleCharge.get(e.charge_id) ?? '',
    })),
    credits: structuredCloneSimple(donnees.credits),
    echeances_credits: donnees.echeances_credits.map((e) => ({
      ...structuredCloneSimple(e),
      credit_libelle: libelleCredit.get(e.credit_id) ?? '',
    })),
    objectifs_epargne: structuredCloneSimple(donnees.objectifs_epargne),
    mouvements_epargne: structuredCloneSimple(donnees.mouvements_epargne),
    suppressions: structuredCloneSimple(suppressions),
  };
}

export function exporteJSONTexte(
  donnees: DonneesComplete,
  suppressions: Suppression[] = [],
): string {
  return JSON.stringify(exporteJSON(donnees, aujourdhui(), suppressions), null, 2);
}

function indexLibelles<T extends { id: Id; libelle: string }>(lignes: T[]): Map<Id, string> {
  return new Map(lignes.map((l) => [l.id, l.libelle]));
}

function structuredCloneSimple<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

// ---------------------------------------------------------------------------
// Export CSV (consultation, non ré-importé)
// ---------------------------------------------------------------------------

interface LigneCSV {
  date: DateISO;
  type: string;
  libelle: string;
  categorie: string;
  montant: number;
  sens: 'Entrée' | 'Sortie' | 'Épargne';
}

export function exporteCSV(donnees: DonneesComplete): string {
  const nomCategorie = new Map(donnees.categories.map((c) => [c.id, c.nom]));
  const libelleRevenu = indexLibelles(donnees.revenus);
  const libelleCharge = indexLibelles(donnees.charges);
  const libelleCredit = indexLibelles(donnees.credits);
  const lignes: LigneCSV[] = [];

  const datePaiement = (date: DateISO, dp: DateISO | null): DateISO => dp ?? date;

  for (const r of donnees.revenus) {
    if (r.statut !== 'paye') continue;
    lignes.push({
      date: datePaiement(r.date_debut, r.date_paiement),
      type: 'Revenu',
      libelle: r.libelle,
      categorie: nomCategorie.get(r.categorie_id) ?? '',
      montant: r.montant,
      sens: 'Entrée',
    });
  }
  for (const e of donnees.echeances_revenus) {
    if (e.statut !== 'paye') continue;
    lignes.push({
      date: datePaiement(e.date_echeance, e.date_paiement),
      type: 'Revenu',
      libelle: libelleRevenu.get(e.revenu_id) ?? '(revenu supprimé)',
      categorie: '',
      montant: e.montant,
      sens: 'Entrée',
    });
  }
  for (const d of donnees.depenses) {
    if (d.statut !== 'paye') continue;
    lignes.push({
      date: datePaiement(d.date_depense, d.date_paiement),
      type: 'Dépense',
      libelle: d.libelle,
      categorie: nomCategorie.get(d.categorie_id) ?? '',
      montant: d.montant,
      sens: 'Sortie',
    });
  }
  for (const e of donnees.echeances_charges) {
    if (e.statut !== 'paye') continue;
    lignes.push({
      date: datePaiement(e.date_echeance, e.date_paiement),
      type: 'Charge',
      libelle: libelleCharge.get(e.charge_id) ?? '(charge supprimée)',
      categorie: '',
      montant: e.montant,
      sens: 'Sortie',
    });
  }
  for (const e of donnees.echeances_credits) {
    if (e.statut !== 'paye') continue;
    lignes.push({
      date: datePaiement(e.date_echeance, e.date_paiement),
      type: 'Crédit',
      libelle: libelleCredit.get(e.credit_id) ?? '(crédit supprimé)',
      categorie: '',
      montant: e.mensualite,
      sens: 'Sortie',
    });
  }
  for (const m of donnees.mouvements_epargne) {
    if (m.statut !== 'realise') continue;
    lignes.push({
      date: m.date_mouvement,
      type: 'Épargne',
      libelle: m.libelle ?? (m.type === 'versement' ? 'Versement' : 'Retrait'),
      categorie: '',
      montant: m.montant,
      sens: 'Épargne',
    });
  }

  lignes.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

  const entete = 'date;type;libelle;categorie;montant;sens';
  const corps = lignes.map((l) =>
    [
      formatDateAffichee(l.date),
      l.type,
      l.libelle,
      l.categorie,
      l.montant.toFixed(2).replace('.', ','),
      l.sens,
    ]
      .map(echappeCSV)
      .join(';'),
  );
  return [entete, ...corps].join('\r\n');
}

function echappeCSV(champ: string): string {
  return /[;"\n\r]/.test(champ) ? `"${champ.replace(/"/g, '""')}"` : champ;
}

// ---------------------------------------------------------------------------
// Import JSON (validation + remplacement contrôlé)
// ---------------------------------------------------------------------------

type Erreurs = string[];

function table(inconnu: Record<string, unknown>, nom: string, erreurs: Erreurs): unknown[] {
  const v = inconnu[nom];
  if (!Array.isArray(v)) {
    erreurs.push(`Table « ${nom} » manquante ou invalide.`);
    return [];
  }
  return v;
}

function texte(
  v: unknown,
  chemin: string,
  erreurs: Erreurs,
  opts: { nonVide?: boolean } = {},
): string | null {
  if (typeof v !== 'string') {
    erreurs.push(`${champ(chemin)} : texte attendu.`);
    return null;
  }
  if (opts.nonVide && v.trim() === '') {
    erreurs.push(`${champ(chemin)} : ne doit pas être vide.`);
    return null;
  }
  return v;
}

function texteNullable(v: unknown, chemin: string, erreurs: Erreurs): string | null {
  if (v === null || v === undefined) return null;
  return texte(v, chemin, erreurs);
}

function nombre(
  v: unknown,
  chemin: string,
  erreurs: Erreurs,
  opts: { min?: number; strict?: boolean; entier?: boolean; nullable?: boolean } = {},
): number | null {
  if (v === null && opts.nullable) return null;
  if (typeof v !== 'number' || !Number.isFinite(v)) {
    erreurs.push(`${champ(chemin)} : nombre attendu.`);
    return null;
  }
  if (opts.entier && !Number.isInteger(v)) {
    erreurs.push(`${champ(chemin)} : nombre entier attendu.`);
    return null;
  }
  if (opts.min !== undefined) {
    const ok = opts.strict ? v > opts.min : v >= opts.min;
    if (!ok) {
      erreurs.push(`${champ(chemin)} : doit être ${opts.strict ? 'strictement supérieur' : 'supérieur ou égal'} à ${opts.min}.`);
      return null;
    }
  }
  return v;
}

function boolen(v: unknown, chemin: string, erreurs: Erreurs): boolean | null {
  if (typeof v !== 'boolean') {
    erreurs.push(`${champ(chemin)} : booléen attendu.`);
    return null;
  }
  return v;
}

function date(v: unknown, chemin: string, erreurs: Erreurs): DateISO | null {
  if (!estDateISO(v)) {
    erreurs.push(`${champ(chemin)} : date invalide (format AAAA-MM-JJ attendu).`);
    return null;
  }
  return v;
}

function dateNullable(v: unknown, chemin: string, erreurs: Erreurs): DateISO | null {
  if (v === null || v === undefined) return null;
  return date(v, chemin, erreurs);
}

function enumere<T extends string>(
  v: unknown,
  valeurs: readonly T[],
  chemin: string,
  erreurs: Erreurs,
): T | null {
  if (typeof v === 'string' && (valeurs as readonly string[]).includes(v)) {
    return v as T;
  }
  erreurs.push(`${champ(chemin)} : valeur attendue parmi ${valeurs.join(', ')}.`);
  return null;
}

function champ(chemin: string): string {
  return `Champ « ${chemin} »`;
}

function dateCreation(v: unknown): string {
  return typeof v === 'string' && v !== '' ? v : new Date().toISOString();
}

interface CtxImport {
  erreurs: Erreurs;
  idsVus: Set<string>;
  categoriesParId: Map<Id, Categorie>;
  objectifsParId: Map<Id, ObjectifEpargne>;
}

function identifiant(v: unknown, chemin: string, ctx: CtxImport): Id {
  const id = typeof v === 'string' && v !== '' ? v : genererId();
  if (ctx.idsVus.has(id)) {
    ctx.erreurs.push(`${champ(chemin)} : identifiant en doublon (${id}).`);
  }
  ctx.idsVus.add(id);
  return id;
}

function genererId(): Id {
  return genererIdentifiant();
}

function categorieObligatoire(v: unknown, chemin: string, ctx: CtxImport): Id {
  const id = texte(v, chemin, ctx.erreurs, { nonVide: true }) ?? '';
  if (id !== '' && !ctx.categoriesParId.has(id)) {
    ctx.erreurs.push(`${champ(chemin)} : catégorie introuvable (${id}).`);
  }
  return id;
}

function resolveParent<T extends { id: Id; libelle: string }>(
  lignes: T[],
  idFourni: unknown,
  libelleFourni: unknown,
  cheminId: string,
  cheminLibelle: string,
  ctx: CtxImport,
): Id {
  const id = typeof idFourni === 'string' && idFourni !== '' ? idFourni : null;
  if (id !== null) {
    const trouve = lignes.find((l) => l.id === id);
    if (trouve) return trouve.id;
  }
  const libelle = typeof libelleFourni === 'string' ? libelleFourni : null;
  if (libelle !== null) {
    const candidats = lignes.filter((l) => l.libelle === libelle);
    if (candidats.length === 1) return candidats[0].id;
    if (candidats.length > 1) {
      ctx.erreurs.push(
        `${champ(cheminLibelle)} : plusieurs éléments portent le libellé « ${libelle} », ${champ(cheminId)} requis.`,
      );
      return '';
    }
  }
  ctx.erreurs.push(`${champ(cheminId)} / ${champ(cheminLibelle)} : élément parent introuvable.`);
  return '';
}

/**
 * Validation + reconstruction. En cas de succès, renvoie des données prêtes à
 * remplacer intégralement la base locale (transaction unique côté dépôt).
 */
export function importeJSON(texteJSON: string): ResultatImport {
  const erreurs: Erreurs = [];
  let brut: unknown;
  try {
    brut = JSON.parse(texteJSON);
  } catch {
    return { ok: false, erreurs: ['Fichier illisible : JSON invalide.'] };
  }
  if (typeof brut !== 'object' || brut === null || Array.isArray(brut)) {
    return { ok: false, erreurs: ['Fichier invalide : objet JSON attendu.'] };
  }
  const obj = brut as Record<string, unknown>;

  if (obj['app'] !== NOM_APP) {
    erreurs.push(`Application non reconnue (« app » doit valoir « ${NOM_APP} »).`);
  }
  if (obj['version_schema'] !== VERSION_SCHEMA) {
    erreurs.push(
      `Version de schéma non prise en charge : ${String(obj['version_schema'])} (attendu ${VERSION_SCHEMA}).`,
    );
    return { ok: false, erreurs };
  }

  const ctx: CtxImport = { erreurs, idsVus: new Set(), categoriesParId: new Map(), objectifsParId: new Map() };

  // --- comptes (singleton) ---
  const comptes: Compte[] = [];
  for (const [i, row] of table(obj, 'comptes', erreurs).entries()) {
    const r = row as Record<string, unknown>;
    const solde = nombre(r['solde_initial'], `comptes[${i}].solde_initial`, erreurs);
    const dRef = date(r['date_reference'], `comptes[${i}].date_reference`, erreurs);
    if (solde === null || dRef === null) continue;
    comptes.push({
      id: identifiant(r['id'], `comptes[${i}].id`, ctx),
      nom: texte(r['nom'], `comptes[${i}].nom`, erreurs, { nonVide: true }) ?? 'Compte principal',
      solde_initial: solde,
      date_reference: dRef,
      monnaie: texte(r['monnaie'] ?? 'EUR', `comptes[${i}].monnaie`, erreurs) ?? 'EUR',
      seuil_journee_charge: nombre(r['seuil_journee_charge'] ?? null, `comptes[${i}].seuil_journee_charge`, erreurs, {
        min: 0,
        nullable: true,
      }),
      created_at: dateCreation(r['created_at']),
    });
  }
  if (comptes.length > 1) {
    erreurs.push('Un seul compte est autorisé (§7.6) : la sauvegarde en contient plusieurs.');
  }

  // --- categories ---
  const categories: Categorie[] = [];
  for (const [i, row] of table(obj, 'categories', erreurs).entries()) {
    const r = row as Record<string, unknown>;
    const type = enumere(r['type'], ['revenu', 'depense'] as const, `categories[${i}].type`, erreurs);
    const nom = texte(r['nom'], `categories[${i}].nom`, erreurs, { nonVide: true });
    if (type === null || nom === null) continue;
    const cat: Categorie = {
      id: identifiant(r['id'], `categories[${i}].id`, ctx),
      type,
      nom,
      icone: texteNullable(r['icone'] ?? null, `categories[${i}].icone`, erreurs),
      couleur: texteNullable(r['couleur'] ?? null, `categories[${i}].couleur`, erreurs),
      est_predefinie: boolen(r['est_predefinie'] ?? false, `categories[${i}].est_predefinie`, erreurs) ?? false,
      created_at: dateCreation(r['created_at']),
    };
    const conflit = [...categories].some((c) => c.type === cat.type && c.nom === cat.nom);
    if (conflit) {
      erreurs.push(`Catégorie en doublon : ${cat.type}/${cat.nom}.`);
    }
    categories.push(cat);
  }
  for (const c of categories) ctx.categoriesParId.set(c.id, c);

  // --- revenus ---
  const revenus: Revenu[] = [];
  for (const [i, row] of table(obj, 'revenus', erreurs).entries()) {
    const r = row as Record<string, unknown>;
    const montant = nombre(r['montant'], `revenus[${i}].montant`, erreurs, { min: 0, strict: true });
    const dateDebut = date(r['date_debut'], `revenus[${i}].date_debut`, erreurs);
    const statut = enumere(r['statut'], ['prevu', 'paye'] as const, `revenus[${i}].statut`, erreurs);
    const estRecurrent = boolen(r['est_recurrent'] ?? false, `revenus[${i}].est_recurrent`, erreurs) ?? false;
    const frequenceUnite =
      r['frequence_unite'] === null || r['frequence_unite'] === undefined
        ? null
        : enumere(r['frequence_unite'], ['jours', 'semaines', 'mois'] as const, `revenus[${i}].frequence_unite`, erreurs);
    const frequenceValeur =
      r['frequence_valeur'] === null || r['frequence_valeur'] === undefined
        ? null
        : nombre(r['frequence_valeur'], `revenus[${i}].frequence_valeur`, erreurs, { min: 1, entier: true });
    if (estRecurrent && (frequenceUnite === null || frequenceValeur === null)) {
      erreurs.push(`revenus[${i}] : fréquence obligatoire pour un revenu récurrent.`);
    }
    if (montant === null || dateDebut === null || statut === null) continue;
    const dateFin = dateNullable(r['date_fin'] ?? null, `revenus[${i}].date_fin`, erreurs);
    if (dateFin !== null && dateFin < dateDebut) {
      erreurs.push(`revenus[${i}] : date_fin antérieure à date_debut.`);
    }
    revenus.push({
      id: identifiant(r['id'], `revenus[${i}].id`, ctx),
      libelle: texte(r['libelle'], `revenus[${i}].libelle`, erreurs, { nonVide: true }) ?? '',
      montant,
      categorie_id: categorieObligatoire(r['categorie_id'], `revenus[${i}].categorie_id`, ctx),
      est_recurrent: estRecurrent,
      frequence_unite: frequenceUnite,
      frequence_valeur: frequenceValeur,
      date_debut: dateDebut,
      date_fin: dateFin,
      statut,
      date_paiement: dateNullable(r['date_paiement'] ?? null, `revenus[${i}].date_paiement`, erreurs),
      est_exceptionnel: boolen(r['est_exceptionnel'] ?? false, `revenus[${i}].est_exceptionnel`, erreurs) ?? false,
      // Rétrocompatible : les anciens exports sans `note` restent importables.
      note: texteNullable(r['note'] ?? null, `revenus[${i}].note`, erreurs),
      created_at: dateCreation(r['created_at']),
    });
  }

  // --- depenses ---
  const depenses: Depense[] = [];
  for (const [i, row] of table(obj, 'depenses', erreurs).entries()) {
    const r = row as Record<string, unknown>;
    const montant = nombre(r['montant'], `depenses[${i}].montant`, erreurs, { min: 0, strict: true });
    const dateDepense = date(r['date_depense'], `depenses[${i}].date_depense`, erreurs);
    const statut = enumere(r['statut'], ['prevu', 'paye'] as const, `depenses[${i}].statut`, erreurs);
    if (montant === null || dateDepense === null || statut === null) continue;
    depenses.push({
      id: identifiant(r['id'], `depenses[${i}].id`, ctx),
      libelle: texte(r['libelle'], `depenses[${i}].libelle`, erreurs, { nonVide: true }) ?? '',
      montant,
      categorie_id: categorieObligatoire(r['categorie_id'], `depenses[${i}].categorie_id`, ctx),
      date_depense: dateDepense,
      statut,
      date_paiement: dateNullable(r['date_paiement'] ?? null, `depenses[${i}].date_paiement`, erreurs),
      note: texteNullable(r['note'] ?? null, `depenses[${i}].note`, erreurs),
      created_at: dateCreation(r['created_at']),
    });
  }

  // --- charges ---
  const charges: Charge[] = [];
  for (const [i, row] of table(obj, 'charges', erreurs).entries()) {
    const r = row as Record<string, unknown>;
    const montant = nombre(r['montant'], `charges[${i}].montant`, erreurs, { min: 0, strict: true });
    const dateDebut = date(r['date_debut'], `charges[${i}].date_debut`, erreurs);
    const unite = enumere(
      r['frequence_unite'],
      ['jours', 'semaines', 'mois'] as const,
      `charges[${i}].frequence_unite`,
      erreurs,
    );
    const valeur = nombre(r['frequence_valeur'], `charges[${i}].frequence_valeur`, erreurs, {
      min: 1,
      entier: true,
    });
    if (montant === null || dateDebut === null || unite === null || valeur === null) continue;
    const dateFin = dateNullable(r['date_fin'] ?? null, `charges[${i}].date_fin`, erreurs);
    if (dateFin !== null && dateFin < dateDebut) {
      erreurs.push(`charges[${i}] : date_fin antérieure à date_debut.`);
    }
    charges.push({
      id: identifiant(r['id'], `charges[${i}].id`, ctx),
      libelle: texte(r['libelle'], `charges[${i}].libelle`, erreurs, { nonVide: true }) ?? '',
      montant,
      categorie_id: categorieObligatoire(r['categorie_id'], `charges[${i}].categorie_id`, ctx),
      frequence_unite: unite,
      frequence_valeur: valeur,
      date_debut: dateDebut,
      date_fin: dateFin,
      actif: boolen(r['actif'] ?? true, `charges[${i}].actif`, erreurs) ?? true,
      // Rétrocompatible : les anciens exports sans ces champs restent importables.
      moyen_paiement: texteNullable(r['moyen_paiement'] ?? null, `charges[${i}].moyen_paiement`, erreurs),
      note: texteNullable(r['note'] ?? null, `charges[${i}].note`, erreurs),
      created_at: dateCreation(r['created_at']),
    });
  }

  // --- credits ---
  const credits: Credit[] = [];
  for (const [i, row] of table(obj, 'credits', erreurs).entries()) {
    const r = row as Record<string, unknown>;
    const capital = nombre(r['capital_initial'], `credits[${i}].capital_initial`, erreurs, {
      min: 0,
      strict: true,
    });
    const duree = nombre(r['duree_mois'], `credits[${i}].duree_mois`, erreurs, { min: 1, entier: true });
    const mensualite = nombre(r['mensualite'], `credits[${i}].mensualite`, erreurs, { min: 0, strict: true });
    // Rétrocompatible : les anciens exports sans `premiere_mensualite` restent
    // importables (null = mensualité normale).
    const premiereMensualite = nombre(
      r['premiere_mensualite'] ?? null,
      `credits[${i}].premiere_mensualite`,
      erreurs,
      { min: 0, strict: true, nullable: true },
    );
    const dateDebut = date(r['date_debut'], `credits[${i}].date_debut`, erreurs);
    const statut = enumere(r['statut'], ['en_cours', 'termine'] as const, `credits[${i}].statut`, erreurs);
    const taux = nombre(r['taux_annuel'], `credits[${i}].taux_annuel`, erreurs, { min: 0 });
    if (capital === null || duree === null || mensualite === null || dateDebut === null || statut === null || taux === null) {
      continue;
    }
    credits.push({
      id: identifiant(r['id'], `credits[${i}].id`, ctx),
      libelle: texte(r['libelle'], `credits[${i}].libelle`, erreurs, { nonVide: true }) ?? '',
      capital_initial: capital,
      taux_annuel: taux,
      duree_mois: duree,
      mensualite,
      premiere_mensualite: premiereMensualite,
      date_debut: dateDebut,
      statut,
      created_at: dateCreation(r['created_at']),
    });
  }

  // --- objectifs ---
  const objectifs: ObjectifEpargne[] = [];
  for (const [i, row] of table(obj, 'objectifs_epargne', erreurs).entries()) {
    const r = row as Record<string, unknown>;
    const cible = nombre(r['cible'], `objectifs_epargne[${i}].cible`, erreurs, { min: 0, strict: true });
    if (cible === null) continue;
    const obj: ObjectifEpargne = {
      id: identifiant(r['id'], `objectifs_epargne[${i}].id`, ctx),
      libelle: texte(r['libelle'], `objectifs_epargne[${i}].libelle`, erreurs, { nonVide: true }) ?? '',
      cible,
      echeance_cible: dateNullable(r['echeance_cible'] ?? null, `objectifs_epargne[${i}].echeance_cible`, erreurs),
      created_at: dateCreation(r['created_at']),
    };
    objectifs.push(obj);
    ctx.objectifsParId.set(obj.id, obj);
  }

  // --- échéances ---
  const echeancesRevenus: EcheanceRevenu[] = [];
  for (const [i, row] of table(obj, 'echeances_revenus', erreurs).entries()) {
    const r = row as Record<string, unknown>;
    const dateEcheance = date(r['date_echeance'], `echeances_revenus[${i}].date_echeance`, erreurs);
    const montant = nombre(r['montant'], `echeances_revenus[${i}].montant`, erreurs, {
      min: 0,
      strict: true,
    });
    const statut = enumere(
      r['statut'],
      ['en_attente', 'paye', 'ignore'] as const,
      `echeances_revenus[${i}].statut`,
      erreurs,
    );
    if (dateEcheance === null || montant === null || statut === null) continue;
    echeancesRevenus.push({
      id: identifiant(r['id'], `echeances_revenus[${i}].id`, ctx),
      revenu_id: resolveParent(
        revenus,
        r['revenu_id'],
        r['revenu_libelle'],
        `echeances_revenus[${i}].revenu_id`,
        `echeances_revenus[${i}].revenu_libelle`,
        ctx,
      ),
      date_echeance: dateEcheance,
      montant,
      statut,
      date_paiement: dateNullable(r['date_paiement'] ?? null, `echeances_revenus[${i}].date_paiement`, erreurs),
      created_at: dateCreation(r['created_at']),
    });
  }

  const echeancesCharges: EcheanceCharge[] = [];
  for (const [i, row] of table(obj, 'echeances_charges', erreurs).entries()) {
    const r = row as Record<string, unknown>;
    const dateEcheance = date(r['date_echeance'], `echeances_charges[${i}].date_echeance`, erreurs);
    const montant = nombre(r['montant'], `echeances_charges[${i}].montant`, erreurs, {
      min: 0,
      strict: true,
    });
    const statut = enumere(
      r['statut'],
      ['en_attente', 'paye', 'ignore'] as const,
      `echeances_charges[${i}].statut`,
      erreurs,
    );
    if (dateEcheance === null || montant === null || statut === null) continue;
    echeancesCharges.push({
      id: identifiant(r['id'], `echeances_charges[${i}].id`, ctx),
      charge_id: resolveParent(
        charges,
        r['charge_id'],
        r['charge_libelle'],
        `echeances_charges[${i}].charge_id`,
        `echeances_charges[${i}].charge_libelle`,
        ctx,
      ),
      date_echeance: dateEcheance,
      montant,
      statut,
      date_paiement: dateNullable(r['date_paiement'] ?? null, `echeances_charges[${i}].date_paiement`, erreurs),
      created_at: dateCreation(r['created_at']),
    });
  }

  const echeancesCredits: EcheanceCredit[] = [];
  for (const [i, row] of table(obj, 'echeances_credits', erreurs).entries()) {
    const r = row as Record<string, unknown>;
    const dateEcheance = date(r['date_echeance'], `echeances_credits[${i}].date_echeance`, erreurs);
    const mensualite = nombre(r['mensualite'], `echeances_credits[${i}].mensualite`, erreurs, {
      min: 0,
      strict: true,
    });
    const statut = enumere(
      r['statut'],
      ['en_attente', 'paye', 'ignore'] as const,
      `echeances_credits[${i}].statut`,
      erreurs,
    );
    const crdApres = nombre(r['crd_apres'] ?? null, `echeances_credits[${i}].crd_apres`, erreurs, {
      min: 0,
      nullable: true,
    });
    if (dateEcheance === null || mensualite === null || statut === null) continue;
    echeancesCredits.push({
      id: identifiant(r['id'], `echeances_credits[${i}].id`, ctx),
      credit_id: resolveParent(
        credits,
        r['credit_id'],
        r['credit_libelle'],
        `echeances_credits[${i}].credit_id`,
        `echeances_credits[${i}].credit_libelle`,
        ctx,
      ),
      date_echeance: dateEcheance,
      mensualite,
      statut,
      date_paiement: dateNullable(r['date_paiement'] ?? null, `echeances_credits[${i}].date_paiement`, erreurs),
      crd_apres: crdApres,
      created_at: dateCreation(r['created_at']),
    });
  }

  // --- mouvements épargne ---
  const mouvements: MouvementEpargne[] = [];
  for (const [i, row] of table(obj, 'mouvements_epargne', erreurs).entries()) {
    const r = row as Record<string, unknown>;
    const montant = nombre(r['montant'], `mouvements_epargne[${i}].montant`, erreurs, {
      min: 0,
      strict: true,
    });
    const dateMvt = date(r['date_mouvement'], `mouvements_epargne[${i}].date_mouvement`, erreurs);
    const type = enumere(r['type'], ['versement', 'retrait'] as const, `mouvements_epargne[${i}].type`, erreurs);
    const statut = enumere(
      r['statut'],
      ['prevu', 'realise'] as const,
      `mouvements_epargne[${i}].statut`,
      erreurs,
    );
    if (montant === null || dateMvt === null || type === null || statut === null) continue;
    let objectifId: Id | null = null;
    if (r['objectif_id'] !== null && r['objectif_id'] !== undefined) {
      const id = texte(r['objectif_id'], `mouvements_epargne[${i}].objectif_id`, erreurs, { nonVide: true });
      if (id !== null) {
        if (!ctx.objectifsParId.has(id)) {
          erreurs.push(`mouvements_epargne[${i}].objectif_id : objectif introuvable (${id}).`);
        }
        objectifId = id;
      }
    }
    mouvements.push({
      id: identifiant(r['id'], `mouvements_epargne[${i}].id`, ctx),
      objectif_id: objectifId,
      type,
      montant,
      date_mouvement: dateMvt,
      statut,
      libelle: texteNullable(r['libelle'] ?? null, `mouvements_epargne[${i}].libelle`, erreurs),
      created_at: dateCreation(r['created_at']),
    });
  }

  // --- suppressions (corbeille du Journal, SPEC-JOURNAL §3) ---------------
  // Rétrocompatible : un ancien export sans ce champ = corbeille vide.
  const suppressions: Suppression[] = [];
  if (obj['suppressions'] !== undefined && obj['suppressions'] !== null) {
    for (const [i, row] of table(obj, 'suppressions', erreurs).entries()) {
      const r = row as Record<string, unknown>;
      const nature = enumere(
        r['nature'],
        ['revenu', 'depense', 'charge', 'credit', 'objectif', 'mouvement_epargne'] as const,
        `suppressions[${i}].nature`,
        erreurs,
      );
      const dateSuppr = date(r['date_suppression'], `suppressions[${i}].date_suppression`, erreurs);
      const libelle = texte(r['libelle'], `suppressions[${i}].libelle`, erreurs, { nonVide: true });
      const montant = nombre(r['montant'], `suppressions[${i}].montant`, erreurs);
      const sens = enumere(r['sens'], ['entree', 'sortie', 'epargne'] as const, `suppressions[${i}].sens`, erreurs);
      const payload = r['payload'];
      if (typeof payload !== 'object' || payload === null) {
        erreurs.push(`Champ « suppressions[${i}].payload » : objet attendu.`);
        continue;
      }
      const p = payload as Record<string, unknown>;
      if (typeof p['objet'] !== 'object' || p['objet'] === null) {
        erreurs.push(`Champ « suppressions[${i}].payload.objet » : objet attendu.`);
        continue;
      }
      if (!Array.isArray(p['enfants'])) {
        erreurs.push(`Champ « suppressions[${i}].payload.enfants » : tableau attendu.`);
        continue;
      }
      if (nature === null || dateSuppr === null || libelle === null || montant === null || sens === null) {
        continue;
      }
      suppressions.push({
        id: identifiant(r['id'], `suppressions[${i}].id`, ctx),
        nature,
        date_suppression: dateSuppr,
        libelle,
        montant,
        sens,
        payload: payload as PayloadSuppression,
      });
    }
  }

  if (erreurs.length > 0) {
    return { ok: false, erreurs };
  }

  const donnees: DonneesComplete = {
    ...donneesVides(),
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
  return { ok: true, donnees, suppressions };
}
