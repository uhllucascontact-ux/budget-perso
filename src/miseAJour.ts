/**
 * Logique de mise à jour de l'application (mission « bouton de mise à jour »).
 * Source de vérité : la version publiée dans `version.json` (généré à chaque
 * build), comparée à la version du bundle installé. Le service worker n'est
 * plus un indicateur : `sw.js` est identique entre deux publications, seul le
 * contenu de l'app change.
 *
 * Fonctions pures, testables sans navigateur ; le fetch et le rechargement
 * sont pilotés par la couche UI.
 */

export type EtatMiseAJour =
  | 'a-jour'
  | 'nouvelle-version'
  | 'hors-ligne'
  | 'echec'
  | 'indisponible';

/** Issue de la comparaison de deux numéros de version. */
export type ResultatComparaisonVersion = 'identique' | 'different' | 'invalide' | 'absent';

/** Motif minimal d'une version : m.m.p, avec suffixe pré-version optionnel. */
const MOTIF_VERSION = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;

export interface ContexteMiseAJour {
  /** Version publiée lue dans `version.json` (null si le champ est absent). */
  versionPubliee: string | null;
  /** Version du bundle actuellement chargé (`VERSION_APPLI`). */
  versionInstallee: string;
  enLigne: boolean;
  /** Le fetch ou la lecture de `version.json` a échoué. */
  echec?: boolean;
}

/** Réponse minimale attendue de `version.json` (structure de `Response`). */
export interface ReponseVersion {
  ok: boolean;
  json(): Promise<unknown>;
}

export type FetcherVersion = (url: string, init?: RequestInit) => Promise<ReponseVersion>;

export interface ResultatLectureVersion {
  /** Version publiée, ou null si le champ est absent ou non exploitable. */
  versionPubliee: string | null;
  /** true si `version.json` n'a pas pu être lu (réseau, HTTP, JSON). */
  echec: boolean;
}

/**
 * Extrait la version d'un `version.json` parsé. Champ absent, vide ou non
 * texte → null (l'appelant considère la vérification impossible).
 */
export function parseVersionPubliee(contenu: unknown): string | null {
  if (typeof contenu !== 'object' || contenu === null) return null;
  const version = (contenu as { version?: unknown }).version;
  if (typeof version !== 'string') return null;
  const nettoye = version.trim();
  return nettoye === '' ? null : nettoye;
}

/**
 * Compare deux numéros de version :
 * - `different` : les deux sont valides et distincts → une version existe ;
 * - `identique` : les deux sont valides et égaux → à jour ;
 * - `invalide` : l'un des deux n'est pas un numéro de version reconnu ;
 * - `absent` : l'un des deux est absent ou vide.
 */
export function compareVersion(
  versionPubliee: string | null | undefined,
  versionInstallee: string | null | undefined,
): ResultatComparaisonVersion {
  if (
    typeof versionPubliee !== 'string' ||
    versionPubliee.trim() === '' ||
    typeof versionInstallee !== 'string' ||
    versionInstallee.trim() === ''
  ) {
    return 'absent';
  }
  const publiee = versionPubliee.trim();
  const installee = versionInstallee.trim();
  if (!MOTIF_VERSION.test(publiee) || !MOTIF_VERSION.test(installee)) {
    return 'invalide';
  }
  return publiee === installee ? 'identique' : 'different';
}

export function resoutEtatMiseAJour(contexte: ContexteMiseAJour): EtatMiseAJour {
  if (contexte.echec === true) {
    // Échec de la lecture de version.json : hors ligne → message « hors
    // ligne », sinon échec temporaire (réseau, déploiement…).
    return contexte.enLigne ? 'echec' : 'hors-ligne';
  }
  switch (compareVersion(contexte.versionPubliee, contexte.versionInstallee)) {
    case 'different':
      return 'nouvelle-version';
    case 'identique':
      return 'a-jour';
    case 'invalide':
    case 'absent':
      // version.json illisible ou incomplet (déploiement partiel…) : la
      // vérification est impossible, un réessai reste possible → même cas que
      // l'échec. « indisponible » reste réservé à un cas réellement
      // impossible : aucun chemin courant ne le retourne.
      return contexte.enLigne ? 'echec' : 'hors-ligne';
  }
}

export function messageEtatMiseAJour(etat: EtatMiseAJour): { type: 'succes' | 'info' | 'erreur'; message: string } {
  switch (etat) {
    case 'a-jour':
      return { type: 'info', message: 'Vous êtes à jour.' };
    case 'nouvelle-version':
      return { type: 'succes', message: 'Mise à jour trouvée — application au frais…' };
    case 'hors-ligne':
      return {
        type: 'erreur',
        message: 'Impossible de vérifier : vous êtes hors ligne. Réessayez une fois connecté.',
      };
    case 'echec':
      return {
        type: 'erreur',
        message: 'Impossible de vérifier les mises à jour pour le moment. Réessayez dans un instant.',
      };
    case 'indisponible':
      return {
        type: 'erreur',
        message: 'Mise à jour automatique indisponible dans ce navigateur. Fermez complètement l’application puis rouvrez-la.',
      };
  }
}

/**
 * Lit la version publiée dans `./version.json`, en contournant tous les
 * caches : `cache: 'no-store'` (cache HTTP du navigateur/CDN) + paramètre
 * anti-cache unique (le service worker exclut lui-même `version.json` de son
 * cache runtime). Ne jette jamais : tout échec est signalé dans le résultat.
 */
export async function chargeVersionPubliee(fetcher: FetcherVersion): Promise<ResultatLectureVersion> {
  try {
    const reponse = await fetcher(`./version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!reponse.ok) return { versionPubliee: null, echec: true };
    try {
      return { versionPubliee: parseVersionPubliee(await reponse.json()), echec: false };
    } catch {
      return { versionPubliee: null, echec: true };
    }
  } catch {
    return { versionPubliee: null, echec: true };
  }
}
