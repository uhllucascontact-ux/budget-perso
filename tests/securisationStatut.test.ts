/**
 * Sécurisation du statut payé/à payer : idempotence (aucune seconde déduction),
 * annulation exacte, règle §3.1 (`date_paiement >= date_reference`) et
 * cohérence de l'impact affiché avec le moteur (D4).
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { fermeBase } from '../src/db/db';
import {
  ajouteCharge,
  ajouteCredit,
  ajouteDepense,
  annulePaiement,
  chargeDonnees,
  initialiseCompte,
  marqueEcheancePayee,
  majDepense,
} from '../src/db/repositories';
import { calculeTableauDeBord } from '../src/engine/dashboard';
import { simuleChangementStatut } from '../src/impactStatut';

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
});

afterEach(async () => {
  await fermeBase();
});

async function solde(): Promise<number> {
  return calculeTableauDeBord(await chargeDonnees(), '2026-12').solde;
}

describe('idempotence de marqueEcheancePayee (double clic)', () => {
  it('charge : une seule déduction, date de paiement d’origine conservée', async () => {
    await initialiseCompte({ solde_initial: 1000, date_reference: '2026-06-01' });
    const { echeances } = await ajouteCharge({
      libelle: 'Loyer',
      montant: 300,
      categorie_id: 'cat',
      frequence_unite: 'mois',
      frequence_valeur: 1,
      date_debut: '2026-12-05',
    });
    const ech = echeances[0];
    expect(await solde()).toBe(1000);

    await marqueEcheancePayee('charge', ech.id, '2026-12-05');
    expect(await solde()).toBe(700);

    // Double clic / double appel avec une date différente : no-op.
    await marqueEcheancePayee('charge', ech.id, '2026-12-20');
    expect(await solde()).toBe(700);

    const relue = (await chargeDonnees()).echeances_charges.find((e) => e.id === ech.id);
    expect(relue?.statut).toBe('paye');
    expect(relue?.date_paiement).toBe('2026-12-05');
  });

  it('crédit : une seule déduction, un seul crd_apres, mensualités non dupliquées', async () => {
    await initialiseCompte({ solde_initial: 1000, date_reference: '2026-06-01' });
    const { echeances } = await ajouteCredit({
      libelle: 'Prêt',
      capital_initial: 1200,
      taux_annuel: 0,
      duree_mois: 2,
      mensualite: 600,
      date_debut: '2026-12-15',
    });

    await marqueEcheancePayee('credit', echeances[0].id, '2026-12-15');
    await marqueEcheancePayee('credit', echeances[0].id, '2026-12-15');
    expect(await solde()).toBe(400);

    const donnees = await chargeDonnees();
    expect(donnees.echeances_credits).toHaveLength(2);
    const payees = donnees.echeances_credits.filter((e) => e.statut === 'paye');
    expect(payees).toHaveLength(1);
    expect(payees[0].crd_apres).toBe(600);
  });

  it('dépense : re-payer une dépense payée ne déduit pas une seconde fois', async () => {
    await initialiseCompte({ solde_initial: 1000, date_reference: '2026-06-01' });
    const dep = await ajouteDepense({
      libelle: 'Courses',
      montant: 250,
      categorie_id: 'cat',
      date_depense: '2026-12-03',
      statut: 'paye',
      date_paiement: '2026-12-03',
    });
    expect(await solde()).toBe(750);
    await majDepense(dep.id, { statut: 'paye', date_paiement: '2026-12-03' });
    await majDepense(dep.id, { statut: 'paye', date_paiement: '2026-12-20' });
    expect(await solde()).toBe(750);
  });
});

describe('annulation exacte', () => {
  it('payer puis annuler ramène le solde à sa valeur initiale', async () => {
    await initialiseCompte({ solde_initial: 1000, date_reference: '2026-06-01' });
    const { echeances } = await ajouteCharge({
      libelle: 'Assurance',
      montant: 120,
      categorie_id: 'cat',
      frequence_unite: 'mois',
      frequence_valeur: 1,
      date_debut: '2026-12-10',
    });
    await marqueEcheancePayee('charge', echeances[0].id, '2026-12-10');
    expect(await solde()).toBe(880);
    await annulePaiement('charge', echeances[0].id);
    expect(await solde()).toBe(1000);
  });
});

describe('règle §3.1 — paiement antérieur à la date de référence', () => {
  it('marquer payé avec une date antérieure à date_reference ne déduit pas', async () => {
    // Le solde initial inclut déjà les paiements d'avant la date de référence.
    await initialiseCompte({ solde_initial: 1000, date_reference: '2026-06-01' });
    const { echeances } = await ajouteCharge({
      libelle: 'Abonnement',
      montant: 300,
      categorie_id: 'cat',
      frequence_unite: 'mois',
      frequence_valeur: 1,
      date_debut: '2026-12-05',
    });
    const ech = echeances[0];

    // Paiement « déjà effectué » avant la référence : jamais redéduit.
    await marqueEcheancePayee('charge', ech.id, '2026-05-01');
    expect(await solde()).toBe(1000);

    // Le jour même de la date de référence : déjà inclus dans le solde
    // de référence (« affiché par la banque à cette date »), non déduit.
    await annulePaiement('charge', ech.id);
    await marqueEcheancePayee('charge', ech.id, '2026-06-01');
    expect(await solde()).toBe(1000);

    // À l'inverse, une date de paiement strictement postérieure déduit.
    await annulePaiement('charge', ech.id);
    await marqueEcheancePayee('charge', ech.id, '2026-12-05');
    expect(await solde()).toBe(700);
  });
});

describe('date de paiement par défaut = date de l’échéance', () => {
  it('marqueEcheancePayee sans date utilise la date de l’échéance (jamais aujourd’hui)', async () => {
    await initialiseCompte({ solde_initial: 1000, date_reference: '2026-06-01' });
    const { echeances } = await ajouteCharge({
      libelle: 'Loyer',
      montant: 300,
      categorie_id: 'cat',
      frequence_unite: 'mois',
      frequence_valeur: 1,
      date_debut: '2026-12-05',
    });
    const ech = echeances[0];
    await marqueEcheancePayee('charge', ech.id);
    const relue = (await chargeDonnees()).echeances_charges.find((e) => e.id === ech.id);
    expect(relue?.date_paiement).toBe(ech.date_echeance);
  });
});

describe('transparence UI : opération déjà incluse dans le solde de référence', () => {
  it('déclenche dejaIncluse quand la date de paiement est ≤ date_reference (§3.1)', async () => {
    await initialiseCompte({ solde_initial: 1000, date_reference: '2026-06-01' });
    const { echeances } = await ajouteCharge({
      libelle: 'Frais',
      montant: 200,
      categorie_id: 'cat',
      frequence_unite: 'mois',
      frequence_valeur: 1,
      date_debut: '2026-12-05',
    });
    const cible = { type: 'charge' as const, estEcheance: true, idSource: echeances[0].id };

    // Veille de la date de référence : déjà incluse, solde inchangé.
    const veille = simuleChangementStatut(await chargeDonnees(), cible, true, '2026-05-31');
    expect(veille.dejaIncluse).toBe(true);
    expect(veille.soldeApres).toBe(veille.soldeAvant);

    // Jour même : idem (« solde affiché par la banque à cette date »).
    const jourMeme = simuleChangementStatut(await chargeDonnees(), cible, true, '2026-06-01');
    expect(jourMeme.dejaIncluse).toBe(true);
    expect(jourMeme.soldeApres).toBe(jourMeme.soldeAvant);
    expect(jourMeme.dateReference).toBe('2026-06-01');

    // Strictement postérieur : pas d'annonce « déjà incluse ».
    const apres = simuleChangementStatut(await chargeDonnees(), cible, true, '2026-12-05');
    expect(apres.dejaIncluse).toBe(false);
    expect(apres.soldeApres).toBe(800);
  });
});

describe('impact affiché = calcul réel (jamais d’estimation)', () => {
  it('la simulation annonce exactement le solde après écriture', async () => {
    await initialiseCompte({ solde_initial: 1000, date_reference: '2026-06-01' });
    const { echeances } = await ajouteCharge({
      libelle: 'Loyer',
      montant: 300,
      categorie_id: 'cat',
      frequence_unite: 'mois',
      frequence_valeur: 1,
      date_debut: '2026-12-05',
    });
    const donnees = await chargeDonnees();

    const impact = simuleChangementStatut(
      donnees,
      { type: 'charge', estEcheance: true, idSource: echeances[0].id },
      true,
      '2026-12-05',
    );
    expect(impact.soldeAvant).toBe(1000);
    expect(impact.soldeApres).toBe(700);

    await marqueEcheancePayee('charge', echeances[0].id, '2026-12-05');
    expect(await solde()).toBe(impact.soldeApres);

    // Inversement : l'annulation annoncée est exacte elle aussi.
    const impactRetour = simuleChangementStatut(
      await chargeDonnees(),
      { type: 'charge', estEcheance: true, idSource: echeances[0].id },
      false,
      '2026-12-05',
    );
    expect(impactRetour.soldeApres).toBe(1000);
  });

  it('épargne : aucun impact sur le solde (D2), signalé comme tel', async () => {
    await initialiseCompte({ solde_initial: 1000, date_reference: '2026-06-01' });
    const impact = simuleChangementStatut(
      await chargeDonnees(),
      { type: 'epargne', estEcheance: false, idSource: 'me-1' },
      true,
      '2026-12-05',
    );
    expect(impact.soldeAvant).toBe(1000);
    expect(impact.soldeApres).toBe(1000);
    expect(impact.sansImpact).toBe(true);
  });
});
