/**
 * Badges / étiquettes d'état (SPEC-UI §2.5).
 * Toujours un texte — la couleur seule ne porte jamais l'information (§8).
 */

export type Ton = 'positif' | 'negatif' | 'warning' | 'info' | 'prevu' | 'neutre';

const CLASSES_TON: Record<Ton, string> = {
  positif: 'bg-positive-100 text-positive-600',
  negatif: 'bg-negative-100 text-negative-600',
  warning: 'bg-warning-100 text-warning-500',
  info: 'bg-info-100 text-info-500',
  prevu: 'bg-primary-100 text-primary-700',
  neutre: 'bg-neutral-100 text-neutral-600',
};

export interface BadgeProps {
  ton?: Ton;
  children: string;
  className?: string;
}

export function Badge({ ton = 'neutre', children, className = '' }: BadgeProps) {
  return (
    <span
      className={[
        'inline-flex h-6 items-center rounded-full px-2.5 text-xs font-medium',
        CLASSES_TON[ton],
        className,
      ].join(' ')}
    >
      {children}
    </span>
  );
}
