import { describe, expect, it } from 'vitest';
import {
  exporteCSV,
  exporteJSON,
  exporteJSONTexte,
  importeJSON,
  VERSION_SCHEMA,
} from '../src/engine/exportImport';
import { calculeEpargne, calculeTableauDeBord } from '../src/engine/dashboard';
import { fabriqueJeu310, MOIS_EXEMPLE } from './helpers/jeu310';

describe('export/import — critère §8.10 : aller-retour exact', () => {
  it('l’import d’un JSON exporté reproduit exactement S, E et tous les statuts', () => {
    const donnees = fabriqueJeu310();
    const texte = exporteJSONTexte(donnees);
    const resultat = importeJSON(texte);

    expect(resultat.ok).toBe(true);
    if (!resultat.ok) return;

    const tbAvant = calculeTableauDeBord(donnees, MOIS_EXEMPLE);
    const tbApres = calculeTableauDeBord(resultat.donnees, MOIS_EXEMPLE);

    expect(tbApres.solde).toBe(tbAvant.solde);
    expect(tbApres.solde).toBe(4365);
    expect(tbApres.disponible).toBe(4110);
    expect(tbApres.depensable).toBe(3960);
    expect(calculeEpargne(resultat.donnees)).toBe(calculeEpargne(donnees));
    expect(calculeEpargne(resultat.donnees)).toBe(150);

    // Tous les statuts et montants sont restitués à l'identique.
    expect(resultat.donnees).toEqual(donnees);
  });

  it('la sauvegarde est autonome : pas de régénération, échéances et snapshots conservés', () => {
    const donnees = fabriqueJeu310();
    const sauvegarde = exporteJSON(donnees, '2026-12-11');
    expect(sauvegarde.app).toBe('BudgetPerso');
    expect(sauvegarde.version_schema).toBe(VERSION_SCHEMA);
    expect(sauvegarde.date_export).toBe('2026-12-11');
    // Toutes les échéances sont explicites, avec leur statut (§6.4).
    expect(sauvegarde.echeances_revenus).toHaveLength(2);
    expect(sauvegarde.echeances_charges).toHaveLength(8);
    expect(sauvegarde.echeances_credits).toHaveLength(2);
    expect(sauvegarde.echeances_charges[0].charge_libelle).toBe('Loyer');
    expect(sauvegarde.echeances_credits[0].credit_libelle).toBe('Prêt auto');
  });

  it('version de schéma non supportée : refus explicite', () => {
    const donnees = fabriqueJeu310();
    const sauvegarde = { ...exporteJSON(donnees), version_schema: VERSION_SCHEMA + 1 };
    const resultat = importeJSON(JSON.stringify(sauvegarde));
    expect(resultat.ok).toBe(false);
    if (resultat.ok) return;
    expect(resultat.erreurs.join(' ')).toContain('Version de schéma non prise en charge');
  });

  it('JSON illisible ou application inconnue : refus explicite', () => {
    expect(importeJSON('ceci n’est pas du JSON').ok).toBe(false);
    const resultat = importeJSON(JSON.stringify({ app: 'AutreAppli', version_schema: VERSION_SCHEMA }));
    expect(resultat.ok).toBe(false);
    if (resultat.ok) return;
    expect(resultat.erreurs.join(' ')).toContain('Application non reconnue');
  });

  it('données invalides : messages d’erreur en français, aucune écriture partielle', () => {
    const donnees = fabriqueJeu310();
    const sauvegarde = exporteJSON(donnees);
    const casse = JSON.parse(JSON.stringify(sauvegarde)) as typeof sauvegarde;
    casse.depenses[0].montant = -300;
    casse.categories[0].nom = '';
    casse.echeances_charges[0].date_echeance = '2026-02-30';

    const resultat = importeJSON(JSON.stringify(casse));
    expect(resultat.ok).toBe(false);
    if (resultat.ok) return;
    const messages = resultat.erreurs.join('\n');
    expect(messages).toContain('strictement supérieur à 0');
    expect(messages).toContain('ne doit pas être vide');
    expect(messages).toContain('date invalide');
  });

  it('parent introuvable et catégories en doublon : refusés', () => {
    const donnees = fabriqueJeu310();
    const sauvegarde = exporteJSON(donnees);
    const casse = JSON.parse(JSON.stringify(sauvegarde)) as typeof sauvegarde;
    casse.echeances_revenus[0].revenu_id = 'inexistant';
    casse.echeances_revenus[0].revenu_libelle = 'Libellé qui n’existe pas';
    casse.categories.push({ ...casse.categories[0] });

    const resultat = importeJSON(JSON.stringify(casse));
    expect(resultat.ok).toBe(false);
    if (resultat.ok) return;
    const messages = resultat.erreurs.join('\n');
    expect(messages).toContain('introuvable');
    expect(messages).toContain('doublon');
  });

  it('résolution parent par libellé quand l’identifiant est absent', () => {
    const donnees = fabriqueJeu310();
    const sauvegarde = exporteJSON(donnees);
    const sansIds = JSON.parse(JSON.stringify(sauvegarde)) as {
      echeances_revenus: Array<Record<string, unknown>>;
    };
    for (const e of sansIds.echeances_revenus) {
      e['revenu_id'] = undefined;
      e['id'] = undefined;
    }
    const resultat = importeJSON(JSON.stringify(sansIds));
    expect(resultat.ok).toBe(true);
    if (!resultat.ok) return;
    expect(resultat.donnees.echeances_revenus.every((e) => e.revenu_id === 'rev-salaire')).toBe(true);
    expect(calculeTableauDeBord(resultat.donnees, MOIS_EXEMPLE).solde).toBe(4365);
  });

  it('un seul compte autorisé (§7.6)', () => {
    const donnees = fabriqueJeu310();
    const sauvegarde = exporteJSON(donnees);
    const deuxComptes = JSON.parse(JSON.stringify(sauvegarde)) as typeof sauvegarde;
    deuxComptes.comptes.push({ ...deuxComptes.comptes[0], id: 'compte-2' });
    const resultat = importeJSON(JSON.stringify(deuxComptes));
    expect(resultat.ok).toBe(false);
    if (resultat.ok) return;
    expect(resultat.erreurs.join(' ')).toContain('Un seul compte est autorisé');
  });
});

describe('export CSV (§6.4 — consultation, non ré-importé)', () => {
  it('mouvements réalisés uniquement, format français (jj/mm/aaaa, virgule décimale)', () => {
    const donnees = fabriqueJeu310();
    const csv = exporteCSV(donnees);
    const lignes = csv.split('\r\n');
    expect(lignes[0]).toBe('date;type;libelle;categorie;montant;sens');

    // Revenus payés (2) + dépenses payées (3) + charges payées (6) + crédit
    // payé (1) + épargne réalisée (1) = 13 mouvements.
    expect(lignes).toHaveLength(14);
    expect(csv).toContain('01/01/2026;Revenu;Salaire');
    expect(csv).toContain('2500,00');
    expect(csv).toContain('10/02/2026;Dépense;Courses;Alimentation;300,00;Sortie');
    // Aucun mouvement non payé n'est exporté (Voyage prévu, échéances en attente).
    expect(csv).not.toContain('Voyage');
    expect(csv).not.toContain('28/02/2026');
  });

  it('échappement des champs contenant le séparateur', () => {
    const donnees = fabriqueJeu310();
    donnees.depenses[0].libelle = 'Courses; marché';
    const csv = exporteCSV(donnees);
    expect(csv).toContain('"Courses; marché"');
  });
});
