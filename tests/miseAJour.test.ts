/**
 * Mission « bouton de mise à jour » — logique pure de `src/miseAJour.ts`.
 * Couverture exhaustive de `resoutEtatMiseAJour` (24 combinaisons de
 * serviceWorkerDisponible × enLigne × miseAJourDetectee × echec) et des
 * messages de `messageEtatMiseAJour` (SPEC-MAJ-UI §4 + décision
 * Orchestrateur : échec temporaire en ligne ≠ indisponible).
 */
import { describe, expect, it } from 'vitest';
import {
  messageEtatMiseAJour,
  resoutEtatMiseAJour,
  type ContexteMiseAJour,
  type EtatMiseAJour,
} from '../src/miseAJour';

interface Ligne {
  nom: string;
  contexte: ContexteMiseAJour;
  attendu: EtatMiseAJour;
}

const COMBINAISONS: Ligne[] = [
  // --- Pas d’échec (champ absent) : le service worker pilote le résultat. ---
  {
    nom: 'SW dispo, en ligne, mise à jour détectée → nouvelle-version',
    contexte: { serviceWorkerDisponible: true, enLigne: true, miseAJourDetectee: true },
    attendu: 'nouvelle-version',
  },
  {
    nom: 'SW dispo, en ligne, tout à jour → a-jour',
    contexte: { serviceWorkerDisponible: true, enLigne: true, miseAJourDetectee: false },
    attendu: 'a-jour',
  },
  {
    nom: 'SW dispo, hors ligne, mise à jour détectée → nouvelle-version',
    contexte: { serviceWorkerDisponible: true, enLigne: false, miseAJourDetectee: true },
    attendu: 'nouvelle-version',
  },
  {
    nom: 'SW dispo, hors ligne, tout à jour → a-jour',
    contexte: { serviceWorkerDisponible: true, enLigne: false, miseAJourDetectee: false },
    attendu: 'a-jour',
  },
  {
    nom: 'SW absent, en ligne, mise à jour détectée → indisponible',
    contexte: { serviceWorkerDisponible: false, enLigne: true, miseAJourDetectee: true },
    attendu: 'indisponible',
  },
  {
    nom: 'SW absent, en ligne, tout à jour → indisponible',
    contexte: { serviceWorkerDisponible: false, enLigne: true, miseAJourDetectee: false },
    attendu: 'indisponible',
  },
  {
    nom: 'SW absent, hors ligne, mise à jour détectée → indisponible',
    contexte: { serviceWorkerDisponible: false, enLigne: false, miseAJourDetectee: true },
    attendu: 'indisponible',
  },
  {
    nom: 'SW absent, hors ligne, tout à jour → indisponible',
    contexte: { serviceWorkerDisponible: false, enLigne: false, miseAJourDetectee: false },
    attendu: 'indisponible',
  },

  // --- echec explicite à false : équivalent à l’absence d’échec. ---
  {
    nom: 'echec=false, SW dispo, en ligne, mise à jour détectée → nouvelle-version',
    contexte: { serviceWorkerDisponible: true, enLigne: true, miseAJourDetectee: true, echec: false },
    attendu: 'nouvelle-version',
  },
  {
    nom: 'echec=false, SW dispo, en ligne, tout à jour → a-jour',
    contexte: { serviceWorkerDisponible: true, enLigne: true, miseAJourDetectee: false, echec: false },
    attendu: 'a-jour',
  },
  {
    nom: 'echec=false, SW dispo, hors ligne, mise à jour détectée → nouvelle-version',
    contexte: { serviceWorkerDisponible: true, enLigne: false, miseAJourDetectee: true, echec: false },
    attendu: 'nouvelle-version',
  },
  {
    nom: 'echec=false, SW dispo, hors ligne, tout à jour → a-jour',
    contexte: { serviceWorkerDisponible: true, enLigne: false, miseAJourDetectee: false, echec: false },
    attendu: 'a-jour',
  },
  {
    nom: 'echec=false, SW absent, en ligne, mise à jour détectée → indisponible',
    contexte: { serviceWorkerDisponible: false, enLigne: true, miseAJourDetectee: true, echec: false },
    attendu: 'indisponible',
  },
  {
    nom: 'echec=false, SW absent, en ligne, tout à jour → indisponible',
    contexte: { serviceWorkerDisponible: false, enLigne: true, miseAJourDetectee: false, echec: false },
    attendu: 'indisponible',
  },
  {
    nom: 'echec=false, SW absent, hors ligne, mise à jour détectée → indisponible',
    contexte: { serviceWorkerDisponible: false, enLigne: false, miseAJourDetectee: true, echec: false },
    attendu: 'indisponible',
  },
  {
    nom: 'echec=false, SW absent, hors ligne, tout à jour → indisponible',
    contexte: { serviceWorkerDisponible: false, enLigne: false, miseAJourDetectee: false, echec: false },
    attendu: 'indisponible',
  },

  // --- echec=true : l’échec prime sur tout le reste. En ligne → échec
  //     temporaire (« echec »), hors ligne → « hors-ligne ». Le message
  //     « indisponible » reste réservé à l’absence réelle de service worker. ---
  {
    nom: 'echec=true, en ligne, SW dispo, mise à jour détectée → echec',
    contexte: { serviceWorkerDisponible: true, enLigne: true, miseAJourDetectee: true, echec: true },
    attendu: 'echec',
  },
  {
    nom: 'echec=true, en ligne, SW dispo, tout à jour → echec',
    contexte: { serviceWorkerDisponible: true, enLigne: true, miseAJourDetectee: false, echec: true },
    attendu: 'echec',
  },
  {
    nom: 'echec=true, hors ligne, SW dispo, mise à jour détectée → hors-ligne',
    contexte: { serviceWorkerDisponible: true, enLigne: false, miseAJourDetectee: true, echec: true },
    attendu: 'hors-ligne',
  },
  {
    nom: 'echec=true, hors ligne, SW dispo, tout à jour → hors-ligne',
    contexte: { serviceWorkerDisponible: true, enLigne: false, miseAJourDetectee: false, echec: true },
    attendu: 'hors-ligne',
  },
  {
    nom: 'echec=true, en ligne, SW absent, mise à jour détectée → echec',
    contexte: { serviceWorkerDisponible: false, enLigne: true, miseAJourDetectee: true, echec: true },
    attendu: 'echec',
  },
  {
    nom: 'echec=true, en ligne, SW absent, tout à jour → echec',
    contexte: { serviceWorkerDisponible: false, enLigne: true, miseAJourDetectee: false, echec: true },
    attendu: 'echec',
  },
  {
    nom: 'echec=true, hors ligne, SW absent, mise à jour détectée → hors-ligne',
    contexte: { serviceWorkerDisponible: false, enLigne: false, miseAJourDetectee: true, echec: true },
    attendu: 'hors-ligne',
  },
  {
    nom: 'echec=true, hors ligne, SW absent, tout à jour → hors-ligne',
    contexte: { serviceWorkerDisponible: false, enLigne: false, miseAJourDetectee: false, echec: true },
    attendu: 'hors-ligne',
  },
];

describe('mise à jour — resoutEtatMiseAJour (combinaisons exhaustives)', () => {
  it('couvre bien les 24 combinaisons des quatre paramètres', () => {
    expect(COMBINAISONS).toHaveLength(24);
    const cles = new Set(COMBINAISONS.map((l) => JSON.stringify(l.contexte)));
    expect(cles.size).toBe(24);
  });

  it.each(COMBINAISONS)('$nom', ({ contexte, attendu }) => {
    expect(resoutEtatMiseAJour(contexte)).toBe(attendu);
  });
});

describe('mise à jour — messageEtatMiseAJour', () => {
  it('a-jour : confirmation informative', () => {
    expect(messageEtatMiseAJour('a-jour')).toEqual({
      type: 'info',
      message: 'Vous êtes à jour.',
    });
  });

  it('nouvelle-version : annonce positive d’application de la mise à jour', () => {
    expect(messageEtatMiseAJour('nouvelle-version')).toEqual({
      type: 'succes',
      message: 'Mise à jour trouvée — application au frais…',
    });
  });

  it('hors-ligne : erreur avec invitation à réessayer une fois connecté', () => {
    expect(messageEtatMiseAJour('hors-ligne')).toEqual({
      type: 'erreur',
      message: 'Impossible de vérifier : vous êtes hors ligne. Réessayez une fois connecté.',
    });
  });

  it('echec : erreur temporaire en ligne (réseau/passager), réessai possible', () => {
    expect(messageEtatMiseAJour('echec')).toEqual({
      type: 'erreur',
      message: 'Impossible de vérifier les mises à jour pour le moment. Réessayez dans un instant.',
    });
  });

  it('indisponible : erreur réservée à l’absence de service worker', () => {
    expect(messageEtatMiseAJour('indisponible')).toEqual({
      type: 'erreur',
      message:
        'Mise à jour automatique indisponible dans ce navigateur. Fermez complètement l’application puis rouvrez-la.',
    });
  });

  it('chaque état a un message distinct, non vide, de type toast valide', () => {
    const etats: EtatMiseAJour[] = ['a-jour', 'nouvelle-version', 'hors-ligne', 'echec', 'indisponible'];
    const resultats = etats.map((etat) => messageEtatMiseAJour(etat));
    for (const r of resultats) {
      expect(['succes', 'info', 'erreur']).toContain(r.type);
      expect(r.message.trim().length).toBeGreaterThan(0);
    }
    expect(new Set(resultats.map((r) => r.message)).size).toBe(5);
  });
});
