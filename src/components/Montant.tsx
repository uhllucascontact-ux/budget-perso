/**
 * Affichage d'un montant (SPEC-UI §1.4 / §2.2) — format FR, chiffres tabulaires,
 * teinte positive/négative adaptée au thème via les variables --ton-*.
 */
import { formatMontant, formatMontantSigne } from '../format';
import type { Ton } from './Badge';

const CLASSES_TON: Record<Ton, string> = {
  positif: 'text-[var(--ton-positif)]',
  negatif: 'text-[var(--ton-negatif)]',
  warning: 'text-[var(--ton-avertissement)]',
  info: 'text-[var(--ton-info)]',
  prevu: 'text-primary-500',
  neutre: 'text-text-main',
};

export interface MontantProps {
  valeur: number;
  ton?: Ton;
  /** Affiche + / − devant le montant (jamais la couleur seule, §8). */
  signe?: boolean;
  className?: string;
}

export function Montant({ valeur, ton = 'neutre', signe = false, className = '' }: MontantProps) {
  const texte = signe
    ? formatMontantSigne(valeur, ton === 'positif' ? 'positif' : ton === 'negatif' ? 'negatif' : 'neutre')
    : formatMontant(valeur);
  return <span className={['tabular font-semibold', CLASSES_TON[ton], className].join(' ')}>{texte}</span>;
}
