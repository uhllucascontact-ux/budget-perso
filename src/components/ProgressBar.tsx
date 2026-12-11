/**
 * Barre de progression (SPEC-UI §4.9) — % toujours doublé d'un texte.
 */
import { formatPourcent } from '../format';

export interface ProgressBarProps {
  valeur: number;
  /** Cible maximale (0 ou négatif = aucune barre). */
  maximum: number;
  label: string;
  className?: string;
}

export function ProgressBar({ valeur, maximum, label, className = '' }: ProgressBarProps) {
  const fraction = maximum > 0 ? Math.min(1, Math.max(0, valeur / maximum)) : 0;
  return (
    <div className={['flex items-center gap-3', className].join(' ')}>
      <div
        role="progressbar"
        aria-valuenow={Math.round(fraction * 100)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label}
        className="h-2 flex-1 overflow-hidden rounded-full bg-neutral-100 dark:bg-white/10"
      >
        <div
          className="h-full rounded-full bg-positive-500 transition-[width] duration-500 ease-out dark:bg-[var(--ton-positif)]"
          style={{ width: `${fraction * 100}%` }}
        />
      </div>
      <span className="tabular text-sm font-medium text-text-main">{formatPourcent(fraction)}</span>
    </div>
  );
}
