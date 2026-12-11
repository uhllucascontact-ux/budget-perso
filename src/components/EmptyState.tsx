/**
 * État vide (SPEC-UI §2.9) — icône, titre, description, action.
 */
import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

export interface EmptyStateProps {
  icone: LucideIcon;
  titre: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({ icone: Icone, titre, description, action, className = '' }: EmptyStateProps) {
  return (
    <div className={['flex flex-col items-center justify-center gap-3 py-12 text-center', className].join(' ')}>
      <span className="inline-flex size-12 items-center justify-center rounded-full bg-neutral-100 dark:bg-white/5">
        <Icone className="size-6 text-neutral-400" aria-hidden="true" />
      </span>
      <h2 className="text-lg font-medium text-text-main">{titre}</h2>
      {description !== undefined && (
        <p className="max-w-sm text-sm text-text-muted">{description}</p>
      )}
      {action !== undefined && <div className="mt-2">{action}</div>}
    </div>
  );
}
