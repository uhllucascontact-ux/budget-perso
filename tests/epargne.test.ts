/**
 * Invariant D2 (specs/MODELE-FINANCIER §0.1/§3.8/§3.9) : l'épargne ne déplace
 * jamais d'argent du compte bancaire — S inchangé, E et D = A − E impactés.
 */
import { describe, expect, it } from 'vitest';
import { calculeEpargne, calculeTableauDeBord } from '../src/engine/dashboard';
import { fabriqueJeu310, MOIS_EXEMPLE } from './helpers/jeu310';
import type { MouvementEpargne } from '../src/types';

function mouvement(surcharge: Partial<MouvementEpargne> & { id: string }): MouvementEpargne {
  return {
    objectif_id: null,
    type: 'versement',
    montant: 100,
    date_mouvement: '2026-02-10',
    statut: 'realise',
    libelle: null,
    created_at: '',
    ...surcharge,
  };
}

describe('D2 — l’épargne ne bouge pas le solde bancaire', () => {
  it('un versement réalisé laisse S inchangé, augmente E et diminue D', () => {
    const donnees = fabriqueJeu310();
    const avant = calculeTableauDeBord(donnees, MOIS_EXEMPLE);
    donnees.mouvements_epargne.push(mouvement({ id: 'me-versement', montant: 250 }));

    const apres = calculeTableauDeBord(donnees, MOIS_EXEMPLE);
    expect(apres.solde).toBe(avant.solde);
    expect(apres.disponible).toBe(avant.disponible);
    expect(apres.epargne).toBe(avant.epargne + 250);
    expect(apres.depensable).toBe(avant.depensable - 250);
    expect(calculeEpargne(donnees)).toBe(avant.epargne + 250);
  });

  it('un retrait réalisé laisse S inchangé, diminue E et augmente D', () => {
    const donnees = fabriqueJeu310();
    const avant = calculeTableauDeBord(donnees, MOIS_EXEMPLE);
    donnees.mouvements_epargne.push(mouvement({ id: 'me-retrait', type: 'retrait', montant: 100 }));

    const apres = calculeTableauDeBord(donnees, MOIS_EXEMPLE);
    expect(apres.solde).toBe(avant.solde);
    expect(apres.epargne).toBe(avant.epargne - 100);
    expect(apres.depensable).toBe(avant.depensable + 100);
  });

  it('un mouvement prévu ne compte pas dans E (seuls les réalisés, §3.8)', () => {
    const donnees = fabriqueJeu310();
    const avant = calculeEpargne(donnees);
    donnees.mouvements_epargne.push(mouvement({ id: 'me-prevu', montant: 500, statut: 'prevu' }));
    expect(calculeEpargne(donnees)).toBe(avant);
  });
});
