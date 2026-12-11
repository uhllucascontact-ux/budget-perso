/**
 * En-tête de page (SPEC-UI §5.2) — 56 px mobile (titre centré, retour à gauche),
 * 64 px desktop (fil d'Ariane + titre + actions).
 */
import type { ReactNode } from 'react';
import { ChevronLeft } from 'lucide-react';
import { ThemeToggle } from './ThemeToggle';

export interface PageHeaderProps {
  titre: string;
  /** Sous-titre : période (« Décembre 2026 ») ou contexte. */
  sousTitre?: string;
  /** Fil d'Ariane desktop uniquement (§5.3). */
  filAriane?: string[];
  actions?: ReactNode;
  /** Flèche retour mobile (§5.3). */
  retour?: boolean;
}

export function PageHeader({ titre, sousTitre, filAriane, actions, retour = false }: PageHeaderProps) {
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-bg/95 backdrop-blur lg:static lg:border-0 lg:bg-transparent lg:backdrop-blur-none">
      {/* Mobile : titre centré, 56 px */}
      <div className="grid h-14 grid-cols-[44px_1fr_auto] items-center gap-2 px-4 lg:hidden">
        <div>
          {retour && (
            <button
              type="button"
              onClick={() => window.history.back()}
              aria-label="Retour"
              className="inline-flex size-11 items-center justify-center rounded-lg text-neutral-600 hover:bg-black/5 focus-visible:shadow-focus focus-visible:outline-none dark:text-text-muted dark:hover:bg-white/10"
            >
              <ChevronLeft className="size-5" aria-hidden="true" />
            </button>
          )}
        </div>
        <div className="min-w-0 text-center">
          <h1 className="truncate text-lg font-semibold text-text-main">{titre}</h1>
          {sousTitre !== undefined && <p className="truncate text-xs text-text-muted">{sousTitre}</p>}
        </div>
        <div className="flex items-center justify-end gap-1">
          {actions}
          <ThemeToggle />
        </div>
      </div>

      {/* Desktop : 64 px */}
      <div className="hidden lg:flex lg:h-16 lg:items-center lg:justify-between lg:gap-4 lg:px-8">
        <div className="min-w-0">
          {filAriane !== undefined && filAriane.length > 0 && (
            <p className="text-sm text-text-muted">
              {filAriane.map((partie, i) => (
                <span key={partie}>
                  {i > 0 && <span aria-hidden="true"> / </span>}
                  {partie}
                </span>
              ))}
            </p>
          )}
          <h1 className="truncate text-2xl font-bold text-text-main lg:text-3xl">{titre}</h1>
          {sousTitre !== undefined && <p className="text-sm text-text-muted">{sousTitre}</p>}
        </div>
        <div className="flex items-center gap-2">{actions}</div>
      </div>
    </header>
  );
}
