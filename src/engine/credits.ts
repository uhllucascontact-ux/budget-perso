/**
 * Crédits (§5 de specs/MODELE-FINANCIER.md) : mensualité, amortissement,
 * capital restant dû (CRD) et durée restante.
 * Arrondis 2 décimales à chaque étape ; la dernière mensualité absorbe le
 * résidu d'arrondi (CRD final = 0, §5.1/§7.11).
 */
import type { Credit, EcheanceCredit } from '../types';
import { ajouterMois, dateISO, dernierJourDuMois, parseDate } from './dates';
import { calculeOccurrences } from './recurrence';
import { round2 } from './money';

/** §5.1 — mensualité théorique. */
export function calculeMensualite(capital: number, tauxAnnuel: number, dureeMois: number): number {
  if (!(capital > 0)) {
    throw new Error(`Capital initial invalide : ${capital}`);
  }
  if (!Number.isInteger(dureeMois) || dureeMois < 1) {
    throw new Error(`Durée invalide : ${dureeMois}`);
  }
  if (!(tauxAnnuel >= 0)) {
    throw new Error(`Taux invalide : ${tauxAnnuel}`);
  }
  const i = tauxAnnuel / 12;
  if (i === 0) {
    return round2(capital / dureeMois);
  }
  return round2((capital * i) / (1 - Math.pow(1 + i, -dureeMois)));
}

export interface LigneAmortissement {
  /** 1..n */
  indice: number;
  crd_avant: number;
  part_interet: number;
  part_capital: number;
  mensualite: number;
  crd_apres: number;
}

/**
 * §5.2 — récurrence d'amortissement sur `dureeMois` mensualités, avec la
 * mensualité réellement stockée (l'utilisateur peut la remplacer).
 * `premiereMensualite` : montant réel de la 1re mensualité s'il diffère
 * (frais de dossier, mensualité partielle…) ; ignoré quand `dureeMois` = 1,
 * où l'unique échéance est aussi la dernière et solde le CRD (règle prioritaire).
 */
export function calculeAmortissement(
  capital: number,
  tauxAnnuel: number,
  dureeMois: number,
  mensualiteStockee?: number,
  premiereMensualite?: number | null,
): LigneAmortissement[] {
  const i = tauxAnnuel / 12;
  const mensualite = mensualiteStockee ?? calculeMensualite(capital, tauxAnnuel, dureeMois);
  const montantPremiere = dureeMois > 1 ? premiereMensualite ?? null : null;
  const lignes: LigneAmortissement[] = [];
  let crd = round2(capital);

  for (let k = 1; k <= dureeMois; k++) {
    const crdAvant = crd;
    const partInteret = round2(crdAvant * i);
    // Dernière mensualité : le résidu d'arrondi est absorbé (§5.1) — prioritaire,
    // y compris quand k = 1 (durée 1 : `premiereMensualite` est ignorée).
    const mensualiteK =
      k === dureeMois
        ? round2(crdAvant + partInteret)
        : k === 1 && montantPremiere !== null
          ? round2(montantPremiere)
          : round2(mensualite);
    const partCapital = round2(mensualiteK - partInteret);
    const crdApres = k === dureeMois ? 0 : round2(crdAvant * (1 + i) - mensualiteK);
    lignes.push({
      indice: k,
      crd_avant: crdAvant,
      part_interet: partInteret,
      part_capital: partCapital,
      mensualite: mensualiteK,
      crd_apres: crdApres,
    });
    crd = crdApres;
  }
  return lignes;
}

/** CRD après `nbMensualitesPayees` mensualités (§5.2). */
export function calculeCRD(credit: Credit, nbMensualitesPayees: number): number {
  const n = Math.min(Math.max(0, nbMensualitesPayees), credit.duree_mois);
  if (n === 0) {
    return round2(credit.capital_initial);
  }
  const lignes = calculeAmortissement(
    credit.capital_initial,
    credit.taux_annuel,
    credit.duree_mois,
    credit.mensualite,
    credit.premiere_mensualite ?? null,
  );
  return lignes[n - 1].crd_apres;
}

/** Durée restante = n − mensualités payées, bornée à 0 (§5.2). */
export function dureeRestante(credit: Credit, nbMensualitesPayees: number): number {
  return Math.max(0, credit.duree_mois - Math.max(0, nbMensualitesPayees));
}

export function creditEstTermine(credit: Credit, nbMensualitesPayees: number): boolean {
  return credit.statut === 'termine' || dureeRestante(credit, nbMensualitesPayees) === 0;
}

/**
 * Mensualités théoriques d'un crédit : dates (moteur `mois`, N=1, jour ancre
 * borné aux mois courts — §5.3), montants (snapshot) et `crd_apres`.
 * Après la n-ième mensualité, plus rien n'est généré (§5.3/§7.3).
 */
export function calculeMensualitesCredit(credit: Credit): EcheanceCredit[] {
  const { an: an0, mois: mois0, jour: jourAncre } = parseDate(credit.date_debut);
  // La n-ième mensualité tombe le mois ancre + (n − 1) mois, jour borné (§2.4).
  const dernier = ajouterMois(an0, mois0, credit.duree_mois - 1);
  const borneFin = dateISO(
    dernier.an,
    dernier.mois,
    Math.min(jourAncre, dernierJourDuMois(dernier.mois, dernier.an)),
  );

  const dates = calculeOccurrences(
    {
      frequence_unite: 'mois',
      frequence_valeur: 1,
      date_debut: credit.date_debut,
      date_fin: borneFin,
    },
    credit.date_debut,
    borneFin,
  );

  const lignes = calculeAmortissement(
    credit.capital_initial,
    credit.taux_annuel,
    credit.duree_mois,
    credit.mensualite,
    credit.premiere_mensualite ?? null,
  );
  return dates.map((date, idx) => ({
    id: '',
    credit_id: credit.id,
    date_echeance: date,
    mensualite: lignes[idx].mensualite,
    statut: 'en_attente' as const,
    date_paiement: null,
    crd_apres: lignes[idx].crd_apres,
    created_at: '',
  }));
}
