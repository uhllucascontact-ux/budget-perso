/**
 * Sidebar desktop ≥ 1024 px (SPEC-UI §5.1) — 240 px, entrées 40 px, état actif
 * avec barre latérale 3 px, pied « Données locales » (pas de compte, P0/P1).
 */
import { NavLink } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { ThemeToggle } from '../components/ThemeToggle';
import { ENTREES_NAVIGATION } from './navigation';

export function Sidebar() {
  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col border-r border-border bg-surface lg:flex">
      <div className="flex h-16 items-center justify-between px-4">
        <NavLink to="/" className="rounded-lg text-xl font-bold text-text-main focus-visible:shadow-focus focus-visible:outline-none">
          Budget<span className="text-primary-500">Perso</span>
        </NavLink>
        <ThemeToggle />
      </div>

      <nav aria-label="Navigation principale" className="flex-1 space-y-1 overflow-y-auto px-3 py-2">
        {ENTREES_NAVIGATION.map((entree) => (
          <NavLink
            key={entree.chemin}
            to={entree.chemin}
            end={entree.chemin === '/'}
            className={({ isActive }) =>
              [
                'relative flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium',
                'transition-colors duration-150 focus-visible:shadow-focus focus-visible:outline-none',
                isActive
                  ? 'bg-primary-50 text-primary-700 dark:bg-primary-500/20 dark:text-primary-300'
                  : 'text-neutral-600 hover:bg-black/5 dark:text-text-muted dark:hover:bg-white/5',
              ].join(' ')
            }
          >
            {({ isActive }) => (
              <>
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-full bg-primary-500"
                  />
                )}
                <entree.icone
                  className={`size-5 ${isActive ? 'text-primary-500 dark:text-primary-300' : ''}`}
                  aria-hidden="true"
                />
                {entree.libelle}
              </>
            )}
          </NavLink>
        ))}
      </nav>

      <div className="border-t border-border p-4">
        <p className="flex items-center gap-2 text-xs text-text-muted">
          <ShieldCheck className="size-4 shrink-0 text-[var(--ton-positif)]" aria-hidden="true" />
          Données locales : tout reste sur cet appareil, aucune requête réseau.
        </p>
      </div>
    </aside>
  );
}
