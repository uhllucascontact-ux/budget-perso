/**
 * Mission « bouton de mise à jour » — logique pure de `src/miseAJour.ts`.
 * Source de vérité : la version publiée dans `version.json`, comparée à la
 * version du bundle installé (plus aucune détection par service worker).
 * Couverture de `compareVersion` (différent/identique/invalide/absent),
 * `parseVersionPubliee`, `resoutEtatMiseAJour`, `messageEtatMiseAJour` et
 * `chargeVersionPubliee` (fetch mocké, contournement des caches).
 */
import { describe, expect, it, vi } from 'vitest';
import {
  chargeVersionPubliee,
  compareVersion,
  messageEtatMiseAJour,
  parseVersionPubliee,
  resoutEtatMiseAJour,
  type ContexteMiseAJour,
  type EtatMiseAJour,
  type ReponseVersion,
} from '../src/miseAJour';

describe('mise à jour — compareVersion (différent/identique/invalide/absent)', () => {
  it('différent : les deux versions sont valides et distinctes', () => {
    expect(compareVersion('0.2.2', '0.2.1')).toBe('different');
    expect(compareVersion('0.2.1', '0.2.2')).toBe('different');
    expect(compareVersion('1.0.0', '0.2.1')).toBe('different');
    expect(compareVersion('0.3.0-beta.1', '0.2.1')).toBe('different');
    expect(compareVersion(' 0.2.2 ', '0.2.1')).toBe('different');
  });

  it('identique : les deux versions sont valides et égales', () => {
    expect(compareVersion('0.2.1', '0.2.1')).toBe('identique');
    expect(compareVersion(' 0.2.1 ', '0.2.1')).toBe('identique');
    expect(compareVersion('1.0.0-rc.1', '1.0.0-rc.1')).toBe('identique');
  });

  it('invalide : format non reconnu de part ou d’autre', () => {
    expect(compareVersion('0.2', '0.2.1')).toBe('invalide');
    expect(compareVersion('abc', '0.2.1')).toBe('invalide');
    expect(compareVersion('0.2.1', 'x')).toBe('invalide');
    expect(compareVersion('v0.2.1', '0.2.1')).toBe('invalide');
  });

  it('absent : l’une des deux versions manque ou est vide', () => {
    expect(compareVersion(null, '0.2.1')).toBe('absent');
    expect(compareVersion(undefined, '0.2.1')).toBe('absent');
    expect(compareVersion('', '0.2.1')).toBe('absent');
    expect(compareVersion('   ', '0.2.1')).toBe('absent');
    expect(compareVersion('0.2.1', null)).toBe('absent');
    expect(compareVersion('0.2.1', '')).toBe('absent');
    expect(compareVersion(null, null)).toBe('absent');
  });
});

describe('mise à jour — parseVersionPubliee', () => {
  it('extrait la version d’un version.json valide', () => {
    expect(parseVersionPubliee({ version: '0.2.1', date_build: '2026-12-12T08:00:00.000Z' })).toBe('0.2.1');
    expect(parseVersionPubliee({ version: ' 0.2.1 ' })).toBe('0.2.1');
    expect(parseVersionPubliee({ version: '0.2.1', autre: 42 })).toBe('0.2.1');
  });

  it('champ absent ou vide → null', () => {
    expect(parseVersionPubliee({})).toBeNull();
    expect(parseVersionPubliee({ version: '' })).toBeNull();
    expect(parseVersionPubliee({ version: '   ' })).toBeNull();
    expect(parseVersionPubliee({ date_build: '2026-12-12T08:00:00.000Z' })).toBeNull();
  });

  it('champ non texte ou contenu non objet → null', () => {
    expect(parseVersionPubliee({ version: 42 })).toBeNull();
    expect(parseVersionPubliee({ version: null })).toBeNull();
    expect(parseVersionPubliee(null)).toBeNull();
    expect(parseVersionPubliee('0.2.1')).toBeNull();
    expect(parseVersionPubliee(['0.2.1'])).toBeNull();
    expect(parseVersionPubliee(undefined)).toBeNull();
  });
});

interface Ligne {
  nom: string;
  contexte: ContexteMiseAJour;
  attendu: EtatMiseAJour;
}

const COMBINAISONS: Ligne[] = [
  // --- Pas d’échec : la comparaison de versions pilote le résultat. ---
  {
    nom: 'en ligne, version publiée différente → nouvelle-version',
    contexte: { versionPubliee: '0.2.2', versionInstallee: '0.2.1', enLigne: true },
    attendu: 'nouvelle-version',
  },
  {
    nom: 'en ligne, versions identiques → a-jour',
    contexte: { versionPubliee: '0.2.1', versionInstallee: '0.2.1', enLigne: true },
    attendu: 'a-jour',
  },
  {
    nom: 'en ligne, version publiée invalide → echec',
    contexte: { versionPubliee: 'invalide', versionInstallee: '0.2.1', enLigne: true },
    attendu: 'echec',
  },
  {
    nom: 'en ligne, version publiée absente → echec',
    contexte: { versionPubliee: null, versionInstallee: '0.2.1', enLigne: true },
    attendu: 'echec',
  },
  {
    nom: 'hors ligne, version publiée différente → nouvelle-version',
    contexte: { versionPubliee: '0.2.2', versionInstallee: '0.2.1', enLigne: false },
    attendu: 'nouvelle-version',
  },
  {
    nom: 'hors ligne, versions identiques → a-jour',
    contexte: { versionPubliee: '0.2.1', versionInstallee: '0.2.1', enLigne: false },
    attendu: 'a-jour',
  },
  {
    nom: 'hors ligne, version publiée invalide → hors-ligne',
    contexte: { versionPubliee: 'invalide', versionInstallee: '0.2.1', enLigne: false },
    attendu: 'hors-ligne',
  },
  {
    nom: 'hors ligne, version publiée absente → hors-ligne',
    contexte: { versionPubliee: null, versionInstallee: '0.2.1', enLigne: false },
    attendu: 'hors-ligne',
  },

  // --- echec explicite à false : équivalent à l’absence d’échec. ---
  {
    nom: 'echec=false, en ligne, version différente → nouvelle-version',
    contexte: { versionPubliee: '0.2.2', versionInstallee: '0.2.1', enLigne: true, echec: false },
    attendu: 'nouvelle-version',
  },
  {
    nom: 'echec=false, en ligne, versions identiques → a-jour',
    contexte: { versionPubliee: '0.2.1', versionInstallee: '0.2.1', enLigne: true, echec: false },
    attendu: 'a-jour',
  },
  {
    nom: 'echec=false, en ligne, version absente → echec',
    contexte: { versionPubliee: null, versionInstallee: '0.2.1', enLigne: true, echec: false },
    attendu: 'echec',
  },
  {
    nom: 'echec=false, hors ligne, versions identiques → a-jour',
    contexte: { versionPubliee: '0.2.1', versionInstallee: '0.2.1', enLigne: false, echec: false },
    attendu: 'a-jour',
  },

  // --- echec=true : l’échec prime sur la comparaison. En ligne → échec
  //     temporaire (« echec »), hors ligne → « hors-ligne ». Le message
  //     « indisponible » reste réservé à un cas réellement impossible. ---
  {
    nom: 'echec=true, en ligne, version différente → echec',
    contexte: { versionPubliee: '0.2.2', versionInstallee: '0.2.1', enLigne: true, echec: true },
    attendu: 'echec',
  },
  {
    nom: 'echec=true, en ligne, versions identiques → echec',
    contexte: { versionPubliee: '0.2.1', versionInstallee: '0.2.1', enLigne: true, echec: true },
    attendu: 'echec',
  },
  {
    nom: 'echec=true, en ligne, version absente → echec',
    contexte: { versionPubliee: null, versionInstallee: '0.2.1', enLigne: true, echec: true },
    attendu: 'echec',
  },
  {
    nom: 'echec=true, hors ligne, version différente → hors-ligne',
    contexte: { versionPubliee: '0.2.2', versionInstallee: '0.2.1', enLigne: false, echec: true },
    attendu: 'hors-ligne',
  },
  {
    nom: 'echec=true, hors ligne, versions identiques → hors-ligne',
    contexte: { versionPubliee: '0.2.1', versionInstallee: '0.2.1', enLigne: false, echec: true },
    attendu: 'hors-ligne',
  },
  {
    nom: 'echec=true, hors ligne, version absente → hors-ligne',
    contexte: { versionPubliee: null, versionInstallee: '0.2.1', enLigne: false, echec: true },
    attendu: 'hors-ligne',
  },
];

describe('mise à jour — resoutEtatMiseAJour (comparaison de versions)', () => {
  it('chaque combinaison du tableau est unique', () => {
    const cles = new Set(COMBINAISONS.map((l) => JSON.stringify(l.contexte)));
    expect(cles.size).toBe(COMBINAISONS.length);
  });

  it.each(COMBINAISONS)('$nom', ({ contexte, attendu }) => {
    expect(resoutEtatMiseAJour(contexte)).toBe(attendu);
  });

  it('n’a aucun chemin menant à « indisponible » (réservé à l’impossible)', () => {
    for (const { contexte } of COMBINAISONS) {
      expect(resoutEtatMiseAJour(contexte)).not.toBe('indisponible');
    }
  });
});

describe('mise à jour — chargeVersionPubliee (fetch mocké)', () => {
  it('lit la version publiée avec contournement total des caches', async () => {
    const fetcher = vi.fn(
      async (_url: string, _init?: RequestInit): Promise<ReponseVersion> => ({
        ok: true,
        json: async () => ({ version: '0.2.1', date_build: '2026-12-12T08:00:00.000Z' }),
      }),
    );
    const resultat = await chargeVersionPubliee(fetcher);
    expect(resultat).toEqual({ versionPubliee: '0.2.1', echec: false });
    expect(fetcher).toHaveBeenCalledTimes(1);
    const [url, init] = fetcher.mock.calls[0];
    expect(url).toMatch(/^\.\/version\.json\?t=\d+$/);
    expect(init).toEqual({ cache: 'no-store' });
  });

  it('paramètre anti-cache unique : deux vérifications demandent deux URL distinctes', async () => {
    const urls: string[] = [];
    const fetcher = async (url: string): Promise<ReponseVersion> => {
      urls.push(url);
      return { ok: true, json: async () => ({ version: '0.2.1' }) };
    };
    // Horloge figée et avancée entre les deux appels : Date.now() est la source
    // du paramètre anti-cache.
    const horloge = vi.spyOn(Date, 'now').mockReturnValueOnce(1000).mockReturnValueOnce(2000);
    try {
      await chargeVersionPubliee(fetcher);
      await chargeVersionPubliee(fetcher);
    } finally {
      horloge.mockRestore();
    }
    expect(urls).toEqual(['./version.json?t=1000', './version.json?t=2000']);
  });

  it('champ version absent dans la réponse → lecture non exploitable, pas d’échec de fetch', async () => {
    const fetcher = async (): Promise<ReponseVersion> => ({
      ok: true,
      json: async () => ({ date_build: '2026-12-12T08:00:00.000Z' }),
    });
    expect(await chargeVersionPubliee(fetcher)).toEqual({ versionPubliee: null, echec: false });
  });

  it('réponse HTTP en erreur → echec', async () => {
    const fetcher = async (): Promise<ReponseVersion> => ({
      ok: false,
      json: async () => ({ version: '0.2.1' }),
    });
    expect(await chargeVersionPubliee(fetcher)).toEqual({ versionPubliee: null, echec: true });
  });

  it('JSON illisible → echec', async () => {
    const fetcher = async (): Promise<ReponseVersion> => ({
      ok: true,
      json: async () => {
        throw new SyntaxError('JSON invalide');
      },
    });
    expect(await chargeVersionPubliee(fetcher)).toEqual({ versionPubliee: null, echec: true });
  });

  it('fetch rejeté (réseau) → echec, sans exception propagée', async () => {
    const fetcher = async (): Promise<ReponseVersion> => {
      throw new TypeError('Réseau indisponible');
    };
    expect(await chargeVersionPubliee(fetcher)).toEqual({ versionPubliee: null, echec: true });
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

  it('indisponible : erreur réservée à un cas réellement impossible', () => {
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
