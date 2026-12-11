/**
 * Miroir littéral des jetons graphiques (SPEC-UI §1.3 / §3.1).
 *
 * Recharts exige des valeurs de couleur littérales (props `stroke`, `fill`,
 * `contentStyle`…), impossibles en classe Tailwind. Ce module est le SEUL
 * endroit autorisé à répéter les hex : il référence exactement les jetons de
 * `tailwind.config.ts` et de `src/index.css`. Aucun composant ne déclare de
 * couleur hexadécimale (§9.1).
 */

/** Jetons `cat-1` … `cat-8` (ordre d'usage sur les graphiques, §1.3). */
export const COULEURS_CATEGORIES: readonly string[] = [
  '#3B63E0',
  '#16A34A',
  '#D97706',
  '#7C3AED',
  '#0891B2',
  '#DB2777',
  '#65A30D',
  '#EA580C',
];

/** Couleur de la part regroupée « Autres » (§3.4) — jeton `neutral-400`. */
export const COULEUR_AUTRES = '#94A3B8';

/** Couleur de la série principale — jeton `primary-500` (§3.2). */
export const COULEUR_PRINCIPALE = '#3B63E0';

/** Couleurs des types de mouvement (miroir des jetons §1.1, cf. src/couleurs.ts). */
export const COULEUR_TYPE: Record<'revenu' | 'depense' | 'charge' | 'credit' | 'epargne', string> = {
  revenu: '#16A34A', // positive-500
  depense: '#DC2626', // negative-500
  charge: '#D97706', // warning-500
  credit: '#3B63E0', // primary-500
  epargne: '#0891B2', // info-500
};

export function couleurCategorie(indice: number): string {
  return COULEURS_CATEGORIES[indice % COULEURS_CATEGORIES.length];
}

/** Convention §3.3 : prévu = teinte claire, payé = teinte soutenue. */
export const COULEURS_BARRES = {
  revenus_prevus: '#BCD0FF', // primary-200
  revenus_payes: '#3B63E0', // primary-500
  depenses_prevues: '#FEE2E2', // negative-100
  depenses_payees: '#DC2626', // negative-500
  epargne: '#16A34A', // positive-500
} as const;

export interface JetonsGraphique {
  /** Grille et séparateurs (§3.1). */
  grille: string;
  /** Texte des axes et légendes. */
  texte: string;
  /** Séparation entre parts de donut (§3.4) = couleur de surface. */
  surface: string;
  /** Tooltip (§3.5). */
  tooltipFond: string;
  tooltipTexte: string;
}

export function jetonsGraphique(sombre: boolean): JetonsGraphique {
  // Clair : neutral-200 / neutral-500 / neutral-0 / neutral-900 (§1.1).
  // Sombre : dark-border / dark-text-muted / dark-surface / dark-surface-2 (§1.2).
  return sombre
    ? {
        grille: '#243049',
        texte: '#94A3B8',
        surface: '#111A2E',
        tooltipFond: '#17213A',
        tooltipTexte: '#E2E8F0',
      }
    : {
        grille: '#E2E8F0',
        texte: '#64748B',
        surface: '#FFFFFF',
        tooltipFond: '#0F172A',
        tooltipTexte: '#FFFFFF',
      };
}
