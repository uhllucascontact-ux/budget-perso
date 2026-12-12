/**
 * Rétrocompatibilité d'import : les anciens exports sans `note` sur les revenus
 * restent importables ; les nouveaux exports conservent la description.
 */
import { describe, expect, it } from 'vitest';
import { exporteJSON, exporteJSONTexte, importeJSON } from '../src/engine/exportImport';
import { fabriqueJeu310 } from './helpers/jeu310';

describe('import — champ note des revenus (rétrocompatibilité)', () => {
  it('un export ancien sans note sur les revenus est importable, note = null', () => {
    const sauvegarde = exporteJSON(fabriqueJeu310());
    // Simulation d'un export antérieur : le champ `note` n'existait pas.
    for (const r of sauvegarde.revenus) {
      delete (r as Partial<typeof r>).note;
    }
    const resultat = importeJSON(JSON.stringify(sauvegarde));

    expect(resultat.ok).toBe(true);
    if (!resultat.ok) return;
    for (const r of resultat.donnees.revenus) {
      expect(r.note).toBeNull();
    }
  });

  it('la description des revenus survit à l’aller-retour export/import', () => {
    const donnees = fabriqueJeu310();
    const resultat = importeJSON(exporteJSONTexte(donnees));

    expect(resultat.ok).toBe(true);
    if (!resultat.ok) return;
    const freelance = resultat.donnees.revenus.find((r) => r.id === 'rev-freelance');
    expect(freelance?.note).toBe('Prestation unique');
    const salaire = resultat.donnees.revenus.find((r) => r.id === 'rev-salaire');
    expect(salaire?.note).toBeNull();
  });

  it('une note de type invalide est refusée avec un message en français', () => {
    const sauvegarde = JSON.parse(exporteJSONTexte(fabriqueJeu310())) as ReturnType<typeof exporteJSON>;
    (sauvegarde.revenus[0] as unknown as Record<string, unknown>)['note'] = 42;
    const resultat = importeJSON(JSON.stringify(sauvegarde));

    expect(resultat.ok).toBe(false);
    if (resultat.ok) return;
    expect(resultat.erreurs.join(' ')).toContain('texte attendu');
  });
});

describe('import — moyen_paiement et note des charges (correctif UI C2)', () => {
  it('aller-retour complet : le moyen de paiement et la description sont restitués', () => {
    const donnees = fabriqueJeu310();
    donnees.charges[0].moyen_paiement = 'Prélèvement automatique';
    donnees.charges[0].note = 'Loyer appartement';

    const resultat = importeJSON(exporteJSONTexte(donnees));

    expect(resultat.ok).toBe(true);
    if (!resultat.ok) return;
    expect(resultat.donnees.charges[0].moyen_paiement).toBe('Prélèvement automatique');
    expect(resultat.donnees.charges[0].note).toBe('Loyer appartement');
    expect(resultat.donnees).toEqual(donnees);
  });

  it('rétrocompatibilité : un export ancien sans ces champs est importable', () => {
    const sauvegarde = exporteJSON(fabriqueJeu310());
    for (const c of sauvegarde.charges) {
      delete (c as Partial<typeof c>).moyen_paiement;
      delete (c as Partial<typeof c>).note;
    }
    const resultat = importeJSON(JSON.stringify(sauvegarde));

    expect(resultat.ok).toBe(true);
    if (!resultat.ok) return;
    for (const c of resultat.donnees.charges) {
      expect(c.moyen_paiement ?? null).toBeNull();
      expect(c.note ?? null).toBeNull();
    }
  });

  it('symétrie export/import : aucune table ne perd de champ (aller-retour exact)', () => {
    const donnees = fabriqueJeu310();
    const resultat = importeJSON(exporteJSONTexte(donnees));
    expect(resultat.ok).toBe(true);
    if (!resultat.ok) return;
    // toEqual couvre les 11 tables : tout champ exporté doit revenir à l'identique.
    expect(resultat.donnees).toEqual(donnees);
  });
});

describe('import — premiere_mensualite des crédits (rétrocompatibilité)', () => {
  it('un export ancien sans le champ est importable, premiere_mensualite = null', () => {
    const sauvegarde = exporteJSON(fabriqueJeu310());
    // Simulation d'un export antérieur : le champ `premiere_mensualite` n'existait pas.
    for (const c of sauvegarde.credits) {
      delete (c as Partial<typeof c>).premiere_mensualite;
    }
    const resultat = importeJSON(JSON.stringify(sauvegarde));

    expect(resultat.ok).toBe(true);
    if (!resultat.ok) return;
    for (const c of resultat.donnees.credits) {
      expect(c.premiere_mensualite).toBeNull();
    }
  });

  it('la 1re mensualité réelle survit à l’aller-retour export/import (symétrie)', () => {
    const donnees = fabriqueJeu310();
    donnees.credits[0].premiere_mensualite = 250;

    const resultat = importeJSON(exporteJSONTexte(donnees));

    expect(resultat.ok).toBe(true);
    if (!resultat.ok) return;
    expect(resultat.donnees.credits[0].premiere_mensualite).toBe(250);
    // Symétrie exacte : le champ ne casse aucune table (aller-retour complet).
    expect(resultat.donnees).toEqual(donnees);
  });

  it('un montant nul ou négatif est refusé avec un message en français', () => {
    const sauvegarde = JSON.parse(exporteJSONTexte(fabriqueJeu310())) as ReturnType<typeof exporteJSON>;
    (sauvegarde.credits[0] as unknown as Record<string, unknown>)['premiere_mensualite'] = 0;
    const resultat = importeJSON(JSON.stringify(sauvegarde));

    expect(resultat.ok).toBe(false);
    if (resultat.ok) return;
    expect(resultat.erreurs.join(' ')).toContain('strictement supérieur');

    (sauvegarde.credits[0] as unknown as Record<string, unknown>)['premiere_mensualite'] = -5;
    const resultatNegatif = importeJSON(JSON.stringify(sauvegarde));
    expect(resultatNegatif.ok).toBe(false);
  });

  it('un type invalide est refusé avec un message en français', () => {
    const sauvegarde = JSON.parse(exporteJSONTexte(fabriqueJeu310())) as ReturnType<typeof exporteJSON>;
    (sauvegarde.credits[0] as unknown as Record<string, unknown>)['premiere_mensualite'] = 'abc';
    const resultat = importeJSON(JSON.stringify(sauvegarde));

    expect(resultat.ok).toBe(false);
    if (resultat.ok) return;
    expect(resultat.erreurs.join(' ')).toContain('nombre attendu');
  });
});
