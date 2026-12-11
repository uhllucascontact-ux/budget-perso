/**
 * Constantes de présentation des mouvements (SPEC-JOURNAL §2.5/§9.2) —
 * partagées par le Calendrier et le Journal : icônes/tons de type, libellés et
 * badge de statut. Correctifs inclus : statut `ignore` → « Ignoré » (jamais
 * « À payer »), épargne réalisée → « Réalisé » (jamais « Ignoré »).
 */
import {
  CreditCard,
  PiggyBank,
  Receipt,
  TrendingDown,
  TrendingUp,
  type LucideIcon,
} from 'lucide-react';
import type { Ton } from '../components/Badge';
import type { TypeMouvementJour } from './logiqueCalendrier';

export const ICONE_TYPE: Record<TypeMouvementJour, LucideIcon> = {
  revenu: TrendingUp,
  depense: TrendingDown,
  charge: Receipt,
  credit: CreditCard,
  epargne: PiggyBank,
};

export const LIBELLE_TYPE_COURT: Record<TypeMouvementJour, string> = {
  revenu: 'Revenu',
  depense: 'Dépense',
  charge: 'Charge',
  credit: 'Crédit',
  epargne: 'Épargne',
};

export const TON_TYPE: Record<TypeMouvementJour, Ton> = {
  revenu: 'positif',
  depense: 'negatif',
  charge: 'warning',
  credit: 'prevu',
  epargne: 'info',
};

/**
 * Badge de statut (SPEC-JOURNAL §2.5) — toujours un texte, jamais la couleur
 * seule. `statut` est la valeur normalisée (« prevu » | « paye » | « ignore »).
 */
export function badgeStatut(m: {
  type: TypeMouvementJour;
  statut: 'prevu' | 'paye' | 'ignore';
}): { texte: string; ton: Ton } {
  if (m.statut === 'ignore') return { texte: 'Ignoré', ton: 'neutre' };
  if (m.statut === 'paye') {
    return m.type === 'epargne'
      ? { texte: 'Réalisé', ton: 'positif' }
      : { texte: 'Payé', ton: 'positif' };
  }
  if (m.type === 'revenu') return { texte: 'À recevoir', ton: 'prevu' };
  if (m.type === 'epargne') return { texte: 'Prévu', ton: 'info' };
  return { texte: 'À payer', ton: 'warning' };
}
