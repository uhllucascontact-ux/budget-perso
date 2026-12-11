/**
 * Tests de la logique du Journal (design/SPEC-JOURNAL) : normalisation des
 * statuts (correctifs « Ignoré »/« Réalisé »), filtres, tri, matrice d'actions
 * §5.2 et filtres de la section « Supprimé ».
 */
import { describe, expect, it } from 'vitest';
import {
  FILTRES_JOURNAL_VIDES,
  actionsPossibles,
  filtreEtTrieJournal,
  filtreSuppressions,
  filtresJournalModifies,
  libelleAction,
  statutJournal,
  type LigneJournal,
} from '../src/pages/logiqueJournal';
import { badgeStatut } from '../src/pages/typesMouvement';
import { donneesVides, type Suppression } from '../src/types';
import { tousLesMouvements } from '../src/pages/logiqueCalendrier';

function ligne(surcharge: Partial<LigneJournal> & { id: string }): LigneJournal {
  return {
    type: 'depense',
    libelle: 'Test',
    montant: 10,
    sens: 'sortie',
    statut: 'prevu',
    date: '2026-12-10',
    idSource: 'src',
    estEcheance: false,
    ...surcharge,
  };
}

function suppression(surcharge: Partial<Suppression> & { id: string }): Suppression {
  return {
    nature: 'depense',
    date_suppression: '2026-12-11',
    libelle: 'Supprimée',
    montant: 10,
    sens: 'sortie',
    payload: { nature: 'depense', objet: { id: 'x' } as never, enfants: [] },
    ...surcharge,
  };
}

describe('statutJournal + badges (correctifs §2.5)', () => {
  it('normalisation : payé/reçu/réalisé → paye ; à payer/à recevoir/prévu → à payer ; ignoré', () => {
    expect(statutJournal({ statut: 'paye' })).toBe('paye');
    expect(statutJournal({ statut: 'prevu' })).toBe('a-payer');
    expect(statutJournal({ statut: 'ignore' })).toBe('ignore');
  });

  it('badge : « Ignoré » pour ignore (jamais « À payer »)', () => {
    expect(badgeStatut({ type: 'charge', statut: 'ignore' })).toEqual({ texte: 'Ignoré', ton: 'neutre' });
  });

  it('badge : épargne réalisée → « Réalisé » (jamais « Ignoré »)', () => {
    expect(badgeStatut({ type: 'epargne', statut: 'paye' })).toEqual({ texte: 'Réalisé', ton: 'positif' });
    expect(badgeStatut({ type: 'epargne', statut: 'prevu' })).toEqual({ texte: 'Prévu', ton: 'info' });
    expect(badgeStatut({ type: 'revenu', statut: 'paye' })).toEqual({ texte: 'Payé', ton: 'positif' });
    expect(badgeStatut({ type: 'depense', statut: 'prevu' })).toEqual({ texte: 'À payer', ton: 'warning' });
    expect(badgeStatut({ type: 'revenu', statut: 'prevu' })).toEqual({ texte: 'À recevoir', ton: 'prevu' });
  });
});

describe('filtres et tri', () => {
  const lignes = [
    ligne({ id: 'a', libelle: 'Salaire', type: 'revenu', sens: 'entree', montant: 2000, statut: 'paye', date: '2026-12-01' }),
    ligne({ id: 'b', libelle: 'Courses', montant: 50, date: '2026-12-10' }),
    ligne({ id: 'c', libelle: 'Loyer', type: 'charge', montant: 800, statut: 'paye', date: '2026-11-05', estEcheance: true }),
    ligne({ id: 'd', libelle: 'Versement', type: 'epargne', sens: 'epargne', montant: 100, statut: 'paye', date: '2026-12-20' }),
    ligne({ id: 'e', libelle: 'Assurance', type: 'charge', montant: 60, statut: 'ignore', date: '2026-12-15', estEcheance: true }),
  ];

  it('recherche insensible à la casse sur le libellé', () => {
    const r = filtreEtTrieJournal(lignes, { ...FILTRES_JOURNAL_VIDES, recherche: 'sala' }, '2026-12');
    expect(r.map((l) => l.id)).toEqual(['a']);
  });

  it('filtre par type', () => {
    const r = filtreEtTrieJournal(lignes, { ...FILTRES_JOURNAL_VIDES, type: 'charge' }, '2026-12');
    expect(r.map((l) => l.id).sort()).toEqual(['c', 'e']);
  });

  it('filtre par statut normalisé (Payé / À payer / Ignoré)', () => {
    expect(
      filtreEtTrieJournal(lignes, { ...FILTRES_JOURNAL_VIDES, statut: 'paye' }, '2026-12').map((l) => l.id),
    ).toEqual(['d', 'a', 'c']);
    expect(
      filtreEtTrieJournal(lignes, { ...FILTRES_JOURNAL_VIDES, statut: 'a-payer' }, '2026-12').map((l) => l.id),
    ).toEqual(['b']);
    expect(
      filtreEtTrieJournal(lignes, { ...FILTRES_JOURNAL_VIDES, statut: 'ignore' }, '2026-12').map((l) => l.id),
    ).toEqual(['e']);
  });

  it('filtre par période (défaut « Tout ») et tri date/montant', () => {
    const ceMois = filtreEtTrieJournal(lignes, { ...FILTRES_JOURNAL_VIDES, periode: 'mois' }, '2026-12');
    expect(ceMois.map((l) => l.id).sort()).toEqual(['a', 'b', 'd', 'e']);

    const triDate = filtreEtTrieJournal(lignes, FILTRES_JOURNAL_VIDES, '2026-12');
    expect(triDate.map((l) => l.id)).toEqual(['d', 'e', 'b', 'a', 'c']);

    const triMontant = filtreEtTrieJournal(
      lignes,
      { ...FILTRES_JOURNAL_VIDES, tri: 'montant-desc' },
      '2026-12',
    );
    expect(triMontant.map((l) => l.id)).toEqual(['a', 'c', 'd', 'e', 'b']);
  });

  it('filtresModifies détecte tout écart au défaut', () => {
    expect(filtresJournalModifies(FILTRES_JOURNAL_VIDES)).toBe(false);
    expect(filtresJournalModifies({ ...FILTRES_JOURNAL_VIDES, periode: 'mois' })).toBe(true);
    expect(filtresJournalModifies({ ...FILTRES_JOURNAL_VIDES, statut: 'paye' })).toBe(true);
  });
});

describe('matrice d’actions (§5.2)', () => {
  it('échéance payée : Modifier + Annuler le paiement, JAMAIS Supprimer (§6.3)', () => {
    for (const type of ['revenu', 'charge', 'credit'] as const) {
      const actions = actionsPossibles(
        ligne({ id: `e-${type}`, type, sens: type === 'revenu' ? 'entree' : 'sortie', statut: 'paye', estEcheance: true }),
      );
      expect(actions).toEqual(['modifier', 'annuler_paiement']);
      expect(actions).not.toContain('supprimer');
    }
  });

  it('échéance à payer : Modifier + Marquer payé, jamais Supprimer', () => {
    const actions = actionsPossibles(ligne({ id: 'x', type: 'charge', statut: 'prevu', estEcheance: true }));
    expect(actions).toEqual(['modifier', 'marquer_paye']);
    expect(actions).not.toContain('supprimer');
  });

  it('dépense : selon le statut, Supprimer toujours dernier', () => {
    expect(actionsPossibles(ligne({ id: 'p', statut: 'prevu' }))).toEqual([
      'modifier',
      'marquer_paye',
      'supprimer',
    ]);
    expect(actionsPossibles(ligne({ id: 'q', statut: 'paye' }))).toEqual([
      'modifier',
      'marquer_a_payer',
      'supprimer',
    ]);
  });

  it('épargne : marquages réalisés/à faire, Supprimer présent, pas d’annulation de paiement', () => {
    const realisee = actionsPossibles(
      ligne({ id: 'ep', type: 'epargne', sens: 'epargne', statut: 'paye' }),
    );
    expect(realisee).toEqual(['modifier', 'marquer_a_payer', 'supprimer']);
    const prevue = actionsPossibles(
      ligne({ id: 'ep2', type: 'epargne', sens: 'epargne', statut: 'prevu' }),
    );
    expect(prevue).toEqual(['modifier', 'marquer_paye', 'supprimer']);
  });

  it('libellés adaptés à la nature (glossaire §6)', () => {
    const rev = ligne({ id: 'r', type: 'revenu', statut: 'prevu' });
    expect(libelleAction('marquer_paye', rev)).toBe('Marquer reçu');
    const ep = ligne({ id: 'e2', type: 'epargne', statut: 'paye' });
    expect(libelleAction('marquer_a_payer', ep)).toBe('Marquer à faire');
    const ch = ligne({ id: 'c2', type: 'charge', statut: 'paye', estEcheance: true });
    expect(libelleAction('annuler_paiement', ch)).toBe('Annuler le paiement');
    expect(libelleAction('supprimer', rev)).toBe('Supprimer');
  });
});

describe('section « Supprimé » (§3)', () => {
  const liste = [
    suppression({ id: 's1', libelle: 'Loyer', date_suppression: '2026-12-11', montant: 800 }),
    suppression({ id: 's2', libelle: 'Prêt auto', nature: 'credit', date_suppression: '2026-12-03', montant: 215.62 }),
    suppression({ id: 's3', libelle: 'Vacances', nature: 'objectif', date_suppression: '2026-12-12', montant: 2000 }),
    suppression({ id: 's4', libelle: 'Courses', date_suppression: '2026-12-11', montant: 50 }),
  ];

  it('tri par date de suppression (défaut : récent d’abord)', () => {
    const r = filtreSuppressions(liste, { recherche: '', type: 'tous', tri: 'date-desc' });
    expect(r.map((s) => s.id)).toEqual(['s3', 's1', 's4', 's2']);
  });

  it('tri par montant croissant et recherche', () => {
    const r = filtreSuppressions(liste, { recherche: '', type: 'tous', tri: 'montant-asc' });
    expect(r.map((s) => s.id)).toEqual(['s4', 's2', 's1', 's3']);
    const q = filtreSuppressions(liste, { recherche: 'prêt', type: 'tous', tri: 'date-desc' });
    expect(q.map((s) => s.id)).toEqual(['s2']);
  });

  it('filtre Type commun : un objectif compte comme épargne', () => {
    const ep = filtreSuppressions(liste, { recherche: '', type: 'epargne', tri: 'date-desc' });
    expect(ep.map((s) => s.id)).toEqual(['s3']);
    const dep = filtreSuppressions(liste, { recherche: '', type: 'depense', tri: 'date-desc' });
    expect(dep.map((s) => s.id).sort()).toEqual(['s1', 's4']);
    expect(filtreSuppressions(liste, { recherche: '', type: 'revenu', tri: 'date-desc' })).toHaveLength(0);
  });
});

describe('agrégation du Journal (toutes natures, sans doublon)', () => {
  it('l’épargne réalisée figure dans le Journal mais les templates récurrents non', () => {
    const d = donneesVides();
    d.revenus = [
      {
        id: 'rev-rec', libelle: 'Salaire', montant: 2000, categorie_id: 'c',
        est_recurrent: true, frequence_unite: 'mois', frequence_valeur: 1,
        date_debut: '2026-01-05', date_fin: null, statut: 'prevu', date_paiement: null,
        est_exceptionnel: false, note: null, created_at: '',
      },
    ];
    d.echeances_revenus = [
      { id: 'er1', revenu_id: 'rev-rec', date_echeance: '2026-12-05', montant: 2000, statut: 'paye', date_paiement: '2026-12-05', created_at: '' },
    ];
    d.mouvements_epargne = [
      { id: 'me1', objectif_id: null, type: 'versement', montant: 150, date_mouvement: '2026-12-06', statut: 'realise', libelle: null, created_at: '' },
    ];
    const lignes = tousLesMouvements(d);
    expect(lignes.map((l) => l.id).sort()).toEqual(['ech-revenu-er1', 'epargne-me1']);
    expect(lignes.find((l) => l.id === 'epargne-me1')?.statut).toBe('paye');
  });
});
