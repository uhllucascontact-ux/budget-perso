/**
 * Logique de mise à jour de l'application (mission « bouton de mise à jour »).
 * Résolution de l'état de la vérification en fonctions pures, testables sans
 * navigateur ; le service worker est piloté par la couche UI.
 */

export type EtatMiseAJour =
  | 'a-jour'
  | 'nouvelle-version'
  | 'hors-ligne'
  | 'echec'
  | 'indisponible';

export interface ContexteMiseAJour {
  /** Le navigateur expose un service worker et un enregistrement existe. */
  serviceWorkerDisponible: boolean;
  enLigne: boolean;
  /** Une nouvelle version du service worker a été détectée. */
  miseAJourDetectee: boolean;
  /** La vérification elle-même a échoué (réseau, registre…). */
  echec?: boolean;
}

export function resoutEtatMiseAJour(contexte: ContexteMiseAJour): EtatMiseAJour {
  if (contexte.echec === true) {
    // Échec de la vérification : hors ligne → message « hors ligne », sinon
    // échec temporaire (réseau, registre…). « indisponible » reste réservé à
    // l'absence réelle de service worker (pas d'enregistrement).
    return contexte.enLigne ? 'echec' : 'hors-ligne';
  }
  if (!contexte.serviceWorkerDisponible) {
    return 'indisponible';
  }
  return contexte.miseAJourDetectee ? 'nouvelle-version' : 'a-jour';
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
