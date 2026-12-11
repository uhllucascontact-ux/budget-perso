/**
 * Corbeille du Journal (design/SPEC-JOURNAL §3) : persistance des
 * suppressions, restauration aller-retour exacte (y compris crédits payés),
 * anti-doublon, export/import rétrocompatible, annulation de paiement crédit.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { fermeBase } from '../src/db/db';
import {
  ajouteCategorie,
  ajouteCredit,
  ajouteDepense,
  ajouteObjectif,
  ajouteRevenu,
  annulePaiement,
  chargeDonnees,
  marqueEcheancePayee,
  supprimeCredit,
  supprimeDepense,
  supprimeObjectif,
  supprimeRevenu,
} from '../src/db/repositories';
import {
  annuleSuppression,
  listeSuppressions,
  remplaceSuppressions,
} from '../src/db/restaurations';
import { exporteJSONTexte, importeJSON } from '../src/engine/exportImport';
import { calculeCRD } from '../src/engine/credits';
import { calculeTableauDeBord } from '../src/engine/dashboard';
import { donneesVides } from '../src/types';

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
});

afterEach(async () => {
  await fermeBase();
});

describe('suppression → restauration (aller-retour exact)', () => {
  it('dépense : snapshot complet, restauration à l’identique, corbeille vidée', async () => {
    const dep = await ajouteDepense({
      libelle: 'Courses',
      montant: 85.4,
      categorie_id: 'cat',
      date_depense: '2026-12-03',
      statut: 'paye',
      date_paiement: '2026-12-03',
      note: 'marché',
    });
    const avant = await chargeDonnees();

    const snapshot = await supprimeDepense(dep.id);
    expect(snapshot.nature).toBe('depense');
    expect(snapshot.libelle).toBe('Courses');
    expect((await chargeDonnees()).depenses).toHaveLength(0);
    expect(await listeSuppressions()).toHaveLength(1);

    await annuleSuppression(snapshot);
    const apres = await chargeDonnees();
    expect(apres.depenses).toEqual(avant.depenses);
    expect(await listeSuppressions()).toHaveLength(0);
  });

  it('crédit avec paiements : l’historique payé reste en base, les futures sont restaurées', async () => {
    const { credit, echeances } = await ajouteCredit({
      libelle: 'Prêt auto',
      capital_initial: 12000,
      taux_annuel: 0,
      duree_mois: 24,
      mensualite: 500,
      date_debut: '2026-01-15',
    });
    // Une mensualité payée : jamais supprimée (§6.3), conservée pendant tout le cycle.
    await marqueEcheancePayee('credit', echeances[0].id, '2026-01-15');
    const avant = await chargeDonnees();
    const auj = new Date().toISOString().slice(0, 10);
    // §6.3 : supprimées = futures non payées ; conservées = payées + passées.
    const attenduesSupprimees = echeances.filter(
      (e) => e.statut !== 'paye' && e.date_echeance >= auj,
    );

    const snapshot = await supprimeCredit(credit.id);
    expect(snapshot.nature).toBe('credit');
    expect(snapshot.payload.nature === 'credit' && snapshot.payload.enfants).toHaveLength(
      attenduesSupprimees.length,
    );
    const pendant = await chargeDonnees();
    expect(pendant.echeances_credits).toHaveLength(echeances.length - attenduesSupprimees.length);
    expect(pendant.echeances_credits.some((e) => e.statut === 'paye')).toBe(true);

    await annuleSuppression(snapshot);
    const apres = await chargeDonnees();
    expect(apres.credits).toEqual(avant.credits);
    expect(apres.echeances_credits).toEqual(avant.echeances_credits);
    expect(await listeSuppressions()).toHaveLength(0);
  });

  it('objectif : les mouvements retrouvent leur lien', async () => {
    const objectif = await ajouteObjectif({ libelle: 'Vacances', cible: 2000 });
    await ajouteDepense({
      libelle: 'Témoin',
      montant: 10,
      categorie_id: 'cat',
      date_depense: '2026-12-01',
    });
    const avant = await chargeDonnees();

    const snapshot = await supprimeObjectif(objectif.id);
    const pendant = await chargeDonnees();
    expect(pendant.objectifs_epargne).toHaveLength(0);

    await annuleSuppression(snapshot);
    expect((await chargeDonnees()).objectifs_epargne).toEqual(avant.objectifs_epargne);
  });
});

describe('anti-doublon (§6.1)', () => {
  it('restaurer deux fois ne duplique rien et vide la corbeille', async () => {
    const { revenu } = await ajouteRevenu({
      libelle: 'Prime',
      montant: 300,
      categorie_id: 'cat',
      date_debut: '2026-12-15',
    });
    const snapshot = await supprimeRevenu(revenu.id);
    await annuleSuppression(snapshot);

    // Seconde restauration du même instantané (double clic) : put idempotent.
    await annuleSuppression(snapshot);
    const apres = await chargeDonnees();
    expect(apres.revenus).toHaveLength(1);
    expect(await listeSuppressions()).toHaveLength(0);
  });
});

describe('export/import de la corbeille (§6.4)', () => {
  it('la corbeille survit à l’aller-retour export/import', async () => {
    const categorie = await ajouteCategorie({ type: 'depense', nom: 'Courses' });
    await ajouteDepense({
      libelle: 'Test',
      montant: 5,
      categorie_id: categorie.id,
      date_depense: '2026-12-01',
    });
    const dep = await ajouteDepense({
      libelle: 'Supprimée',
      montant: 42,
      categorie_id: categorie.id,
      date_depense: '2026-12-02',
    });
    await supprimeDepense(dep.id);
    const suppressions = await listeSuppressions();

    const resultat = importeJSON(exporteJSONTexte(await chargeDonnees(), suppressions));
    expect(resultat.ok).toBe(true);
    if (!resultat.ok) return;
    expect(resultat.suppressions).toHaveLength(1);
    expect(resultat.suppressions[0].libelle).toBe('Supprimée');
    expect(resultat.suppressions[0].montant).toBe(42);
    expect(resultat.suppressions[0].payload.nature).toBe('depense');
  });

  it('rétrocompatibilité : un ancien export sans suppressions donne une corbeille vide', async () => {
    const sauvegarde = JSON.parse(exporteJSONTexte(donneesVides(), [])) as Record<string, unknown>;
    delete sauvegarde['suppressions'];
    const resultat = importeJSON(JSON.stringify(sauvegarde));
    expect(resultat.ok).toBe(true);
    if (!resultat.ok) return;
    expect(resultat.suppressions).toEqual([]);
  });

  it('remplaceSuppressions remplace intégralement la corbeille', async () => {
    const dep = await ajouteDepense({ libelle: 'X', montant: 1, categorie_id: 'cat', date_depense: '2026-12-01' });
    await supprimeDepense(dep.id);
    const snapshot = (await listeSuppressions())[0];
    await remplaceSuppressions([snapshot, { ...snapshot, id: 'autre' }]);
    expect(await listeSuppressions()).toHaveLength(2);
    await remplaceSuppressions([]);
    expect(await listeSuppressions()).toHaveLength(0);
  });
});

describe('annulation de paiement d’un crédit (§4.4 SPEC-JOURNAL)', () => {
  it('CRD recalculé et solde S impacté correctement', async () => {
    const { credit, echeances } = await ajouteCredit({
      libelle: 'Prêt',
      capital_initial: 12000,
      taux_annuel: 0,
      duree_mois: 24,
      mensualite: 500,
      date_debut: '2026-01-15',
    });
    const donnees = await chargeDonnees();
    const soldeInitial = calculeTableauDeBord(donnees, '2026-01').solde;

    await marqueEcheancePayee('credit', echeances[0].id, '2026-01-15');
    const apresPaiement = await chargeDonnees();
    const soldePaye = calculeTableauDeBord(apresPaiement, '2026-01').solde;
    expect(soldePaye).toBe(soldeInitial - 500);
    expect(calculeCRD(credit, 1)).toBe(11500);

    await annulePaiement('credit', echeances[0].id);
    const apresAnnulation = await chargeDonnees();
    // S retrouve sa valeur : l'argent n'est jamais sorti.
    expect(calculeTableauDeBord(apresAnnulation, '2026-01').solde).toBe(soldeInitial);
    const ech = apresAnnulation.echeances_credits[0];
    expect(ech.statut).toBe('en_attente');
    expect(ech.date_paiement).toBeNull();
    // CRD recalculé sans paiement : retour au capital initial.
    expect(calculeCRD(apresAnnulation.credits[0], 0)).toBe(12000);
  });
});
