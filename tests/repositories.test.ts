/**
 * Tests de la couche de persistance (repositories) sur IndexedDB simulé.
 * Vérifie la matérialisation des échéances, les règles §2.7/§6.3 et
 * l'aller-retour export/import réel (§8.10).
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { fermeBase } from '../src/db/db';
import {
  ajouteCharge,
  ajouteCategorie,
  ajouteCredit,
  ajouteDepense,
  ajouteMouvementEpargne,
  ajouteObjectif,
  annulePaiement,
  assureCategoriesPredefinies,
  CATEGORIES_PREDEFINIES,
  chargeDonnees,
  estPremierLancement,
  initialiseCompte,
  majCharge,
  marqueEcheancePayee,
  remplaceTout,
  supprimeCategorie,
  supprimeCharge,
  supprimeObjectif,
} from '../src/db/repositories';
import {
  ajouteMoisAuMois,
  aujourdhui,
  moisDe,
} from '../src/engine/dates';
import { exporteJSON, importeJSON } from '../src/engine/exportImport';
import { calculeTableauDeBord } from '../src/engine/dashboard';
import { fabriqueJeu310, MOIS_EXEMPLE } from './helpers/jeu310';

beforeEach(async () => {
  globalThis.indexedDB = new IDBFactory();
  await fermeBase();
});

afterEach(async () => {
  await fermeBase();
});

describe('repositories — premier lancement et catégories (§1.2)', () => {
  it('initialiseCompte crée le compte singleton et pré-sème les catégories par défaut', async () => {
    expect(await estPremierLancement()).toBe(true);
    await initialiseCompte({ solde_initial: 1500, date_reference: aujourdhui() });
    expect(await estPremierLancement()).toBe(false);

    const donnees = await chargeDonnees();
    expect(donnees.compte?.solde_initial).toBe(1500);
    expect(donnees.categories).toHaveLength(CATEGORIES_PREDEFINIES.length);
    expect(donnees.categories.every((c) => c.est_predefinie)).toBe(true);
    expect(donnees.categories.map((c) => c.nom)).toContain('Salaire');
    expect(donnees.categories.map((c) => c.nom)).toContain('Alimentation');

    await expect(initialiseCompte({ solde_initial: 0, date_reference: aujourdhui() })).rejects.toThrow(
      'un seul compte est autorisé',
    );
  });

  it('règles §1.2 : homonymes refusés, catégorie prédéfinie protégée, catégorie utilisée non supprimable', async () => {
    await assureCategoriesPredefinies();
    await expect(ajouteCategorie({ type: 'depense', nom: 'Alimentation' })).rejects.toThrow(
      'existe déjà',
    );
    const donnees = await chargeDonnees();
    const predefinie = donnees.categories.find((c) => c.nom === 'Alimentation');
    if (!predefinie) throw new Error('catégorie absente');
    await expect(supprimeCategorie(predefinie.id)).rejects.toThrow('prédéfinie');

    const perso = await ajouteCategorie({ type: 'depense', nom: 'Animaux' });
    await ajouteDepense({
      libelle: 'Croquettes',
      montant: 40,
      categorie_id: perso.id,
      date_depense: aujourdhui(),
    });
    await expect(supprimeCategorie(perso.id)).rejects.toThrow('utilisent encore');
  });

  it('validation des écritures : montant strictement positif', async () => {
    const perso = await ajouteCategorie({ type: 'depense', nom: 'Animaux' });
    await expect(
      ajouteDepense({ libelle: 'X', montant: 0, categorie_id: perso.id, date_depense: aujourdhui() }),
    ).rejects.toThrow('strictement positif');
    await expect(
      ajouteDepense({ libelle: 'X', montant: 10, categorie_id: perso.id, date_depense: '2026-13-45' }),
    ).rejects.toThrow('date');
  });
});

describe('repositories — matérialisation et snapshots (§2.7/§7.8)', () => {
  it('une charge mensuelle jour 31 génère des échéances bornées aux mois courts', async () => {
    await initialiseCompte({ solde_initial: 0, date_reference: '2026-01-01' });
    const { echeances } = await ajouteCharge({
      libelle: 'Loyer',
      montant: 800,
      categorie_id: 'cat-quelconque',
      frequence_unite: 'mois',
      frequence_valeur: 1,
      date_debut: '2026-01-31',
    });
    const dates = echeances.map((e) => e.date_echeance);
    expect(dates).toContain('2026-01-31');
    expect(dates).toContain('2026-02-28');
    expect(dates).toContain('2026-04-30');
    expect(dates).toContain('2026-03-31');
    // Jamais de report au mois suivant.
    expect(dates.filter((d) => d.endsWith('-01') && d.slice(0, 7) !== '2026-01')).toEqual([]);
  });

  it('modifier le montant ne touche pas les échéances passées (§8.8)', async () => {
    await initialiseCompte({ solde_initial: 0, date_reference: '2026-01-01' });
    const dateDebut = `${ajouteMoisAuMois(moisDe(aujourdhui()), -3)}-05`;
    const { charge, echeances } = await ajouteCharge({
      libelle: 'Abonnement',
      montant: 800,
      categorie_id: 'cat-x',
      frequence_unite: 'mois',
      frequence_valeur: 1,
      date_debut: dateDebut,
    });
    expect(echeances.length).toBeGreaterThanOrEqual(3);

    await majCharge(charge.id, { montant: 900 });
    const donnees = await chargeDonnees();
    const auj = aujourdhui();
    const recuperees = donnees.echeances_charges.filter((e) => e.charge_id === charge.id);
    for (const e of recuperees) {
      if (e.date_echeance < auj) {
        expect(e.montant).toBe(800); // snapshot passé conservé
      } else {
        expect(e.montant).toBe(900); // futur régénéré
      }
    }
    expect(recuperees.some((e) => e.date_echeance < auj && e.montant === 800)).toBe(true);
  });

  it('§6.3 : supprimer une charge conserve les paiements passés', async () => {
    await initialiseCompte({ solde_initial: 0, date_reference: '2026-01-01' });
    const dateDebut = `${ajouteMoisAuMois(moisDe(aujourdhui()), -3)}-05`;
    const { charge, echeances } = await ajouteCharge({
      libelle: 'Abonnement',
      montant: 800,
      categorie_id: 'cat-x',
      frequence_unite: 'mois',
      frequence_valeur: 1,
      date_debut: dateDebut,
    });
    const auj = aujourdhui();
    const future = echeances.find((e) => e.date_echeance >= auj);
    if (future) {
      await marqueEcheancePayee('charge', future.id, auj); // paiement anticipé
    }
    const passees = echeances.filter((e) => e.date_echeance < auj);
    expect(passees.length).toBeGreaterThanOrEqual(3);

    await supprimeCharge(charge.id);
    const donnees = await chargeDonnees();
    const restantes = donnees.echeances_charges.filter((e) => e.charge_id === charge.id);
    // Passé conservé + éventuel paiement anticipé conservé, plus de futur non payé.
    for (const e of restantes) {
      expect(e.date_echeance < auj || e.statut === 'paye').toBe(true);
    }
    expect(restantes.length).toBe(passees.length + (future ? 1 : 0));
    expect(donnees.charges.find((c) => c.id === charge.id)).toBeUndefined();
  });
});

describe('repositories — statuts d’échéances (§2.5/§6.3) sans double comptage', () => {
  it('marquer une charge payée ne crée aucune dépense (§8.5)', async () => {
    await initialiseCompte({ solde_initial: 0, date_reference: '2026-01-01' });
    const { charge, echeances } = await ajouteCharge({
      libelle: 'Loyer',
      montant: 800,
      categorie_id: 'cat-x',
      frequence_unite: 'mois',
      frequence_valeur: 1,
      date_debut: `${ajouteMoisAuMois(moisDe(aujourdhui()), -1)}-05`,
    });
    const avant = await chargeDonnees();
    const nbDepensesAvant = avant.depenses.length;

    const cible = echeances.find((e) => e.date_echeance < aujourdhui()) ?? echeances[0];
    await marqueEcheancePayee('charge', cible.id, cible.date_echeance);
    const apres = await chargeDonnees();
    expect(apres.depenses.length).toBe(nbDepensesAvant); // aucune ligne créée
    const majoree = apres.echeances_charges.find((e) => e.id === cible.id);
    expect(majoree?.statut).toBe('paye');
    expect(majoree?.date_paiement).toBe(cible.date_echeance);
    expect(apres.charges.find((c) => c.id === charge.id)).toBeDefined();

    // Annuler un paiement = retour à en_attente (jamais de suppression).
    await annulePaiement('charge', cible.id);
    const apresAnnulation = await chargeDonnees();
    expect(apresAnnulation.echeances_charges.find((e) => e.id === cible.id)?.statut).toBe('en_attente');
    expect(apresAnnulation.echeances_charges.find((e) => e.id === cible.id)?.date_paiement).toBeNull();
    expect(apresAnnulation.echeances_charges).toHaveLength(apres.echeances_charges.length);
  });

  it('§5.2 : un crédit entièrement payé passe à statut termine', async () => {
    await initialiseCompte({ solde_initial: 0, date_reference: '2026-01-01' });
    const { credit, echeances } = await ajouteCredit({
      libelle: 'Prêt',
      capital_initial: 1200,
      taux_annuel: 0,
      duree_mois: 2,
      date_debut: '2026-01-15',
    });
    expect(echeances).toHaveLength(2);
    expect(echeances[0].crd_apres).toBe(600);
    expect(echeances[1].crd_apres).toBe(0);

    await marqueEcheancePayee('credit', echeances[0].id, '2026-01-15');
    await marqueEcheancePayee('credit', echeances[1].id, '2026-02-15');
    const apres = await chargeDonnees();
    expect(apres.credits.find((c) => c.id === credit.id)?.statut).toBe('termine');

    await annulePaiement('credit', echeances[1].id);
    const apresAnnulation = await chargeDonnees();
    expect(apresAnnulation.credits.find((c) => c.id === credit.id)?.statut).toBe('en_cours');
  });
});

describe('repositories — épargne (§6.3)', () => {
  it('supprimer un objectif ne perd pas l’épargne : objectif_id → NULL', async () => {
    await initialiseCompte({ solde_initial: 0, date_reference: aujourdhui() });
    const objectif = await ajouteObjectif({ libelle: 'Vacances', cible: 600 });
    await ajouteMouvementEpargne({
      objectif_id: objectif.id,
      type: 'versement',
      montant: 150,
      date_mouvement: aujourdhui(),
    });
    await supprimeObjectif(objectif.id);
    const donnees = await chargeDonnees();
    expect(donnees.objectifs_epargne).toHaveLength(0);
    expect(donnees.mouvements_epargne).toHaveLength(1);
    expect(donnees.mouvements_epargne[0].objectif_id).toBeNull();
  });
});

describe('repositories — §8.10 : import réel (remplacement contrôlé)', () => {
  it('l’import remplace intégralement la base et restitue les mêmes calculs', async () => {
    await initialiseCompte({ solde_initial: 0, date_reference: '2026-01-01' });
    await ajouteDepense({
      libelle: 'À effacer',
      montant: 10,
      categorie_id: 'cat-x',
      date_depense: '2026-01-01',
    });

    const jeu = fabriqueJeu310();
    const texte = exporteJSON(jeu);
    const resultat = importeJSON(JSON.stringify(texte));
    expect(resultat.ok).toBe(true);
    if (!resultat.ok) return;

    await remplaceTout(resultat.donnees);
    const relu = await chargeDonnees();

    expect(relu.depenses.find((d) => d.libelle === 'À effacer')).toBeUndefined();
    // IndexedDB renvoie les lignes dans l'ordre des clés : comparaison par id.
    expect(normalise(relu)).toEqual(normalise(jeu));
    const tb = calculeTableauDeBord(relu, MOIS_EXEMPLE);
    expect(tb.solde).toBe(4365);
    expect(tb.disponible).toBe(4110);
    expect(tb.depensable).toBe(3960);
  });
});

describe('repositories — dates relatives', () => {
  it('horizon de matérialisation : les occurrences s’arrêtent à 12 mois glissants', async () => {
    await initialiseCompte({ solde_initial: 0, date_reference: '2026-01-01' });
    const { echeances } = await ajouteCharge({
      libelle: 'Annuelle',
      montant: 100,
      categorie_id: 'cat-x',
      frequence_unite: 'mois',
      frequence_valeur: 12,
      date_debut: aujourdhui(),
    });
    // Une occurrence par an : au moins la première, jamais plus que l'horizon.
    expect(echeances.length).toBeGreaterThanOrEqual(1);
    expect(echeances.length).toBeLessThanOrEqual(2);
    expect(echeances[0].date_echeance).toBe(aujourdhui());
  });
});

type Jeu = ReturnType<typeof fabriqueJeu310>;

/** Trie chaque table par id pour comparer indépendamment de l'ordre IndexedDB. */
function normalise(d: Jeu): Jeu {
  const parId = <T extends { id: string }>(lignes: T[]): T[] =>
    [...lignes].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return {
    compte: d.compte,
    categories: parId(d.categories),
    revenus: parId(d.revenus),
    echeances_revenus: parId(d.echeances_revenus),
    depenses: parId(d.depenses),
    charges: parId(d.charges),
    echeances_charges: parId(d.echeances_charges),
    credits: parId(d.credits),
    echeances_credits: parId(d.echeances_credits),
    objectifs_epargne: parId(d.objectifs_epargne),
    mouvements_epargne: parId(d.mouvements_epargne),
  };
}
