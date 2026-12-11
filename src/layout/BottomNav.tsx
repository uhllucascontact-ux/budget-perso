/**
 * Navigation basse mobile (< 1024 px) — SPEC-UI §5.2.
 * 5 entrées : Accueil · Dépenses · [+ Ajouter] · Calendrier · Plus.
 * « + Ajouter » ouvre la feuille de choix qui lance les vrais formulaires
 * Revenu / Dépense ; « Plus » ouvre le reste de la navigation.
 */
import { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  CalendarDays,
  ChevronRight,
  CreditCard,
  Ellipsis,
  House,
  Plus,
  Receipt,
  Target,
  TrendingDown,
  TrendingUp,
  type LucideIcon,
} from 'lucide-react';
import { Modal } from '../components/Modal';
import { useFormulaires } from '../formulaires';
import { ENTREES_NAVIGATION } from './navigation';

const CHEMINS_PLUS = ENTREES_NAVIGATION.filter(
  (e) => e.chemin !== '/' && e.chemin !== '/depenses' && e.chemin !== '/calendrier',
);

function ItemNav({ to, icone: Icone, label }: { to: string; icone: LucideIcon; label: string }) {
  return (
    <NavLink
      to={to}
      end={to === '/'}
      className="flex min-h-16 flex-1 flex-col items-center justify-center gap-0.5 rounded-lg focus-visible:shadow-focus focus-visible:outline-none"
    >
      {({ isActive }) => (
        <>
          <Icone
            className={`size-6 ${isActive ? 'text-primary-500' : 'text-neutral-500 dark:text-text-muted'}`}
            aria-hidden="true"
          />
          <span
            className={`text-[11px] ${isActive ? 'font-semibold text-primary-500' : 'text-neutral-500 dark:text-text-muted'}`}
          >
            {label}
          </span>
          <span
            aria-hidden="true"
            className={`size-1 rounded-full ${isActive ? 'bg-primary-500' : 'bg-transparent'}`}
          />
        </>
      )}
    </NavLink>
  );
}

function BoutonCentral({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Ajouter une opération"
      className="flex min-h-16 w-16 -translate-y-3 flex-col items-center justify-center focus-visible:outline-none"
    >
      <span className="flex size-14 items-center justify-center rounded-full bg-primary-500 text-white shadow-md transition-transform duration-150 active:scale-[0.98] focus-visible:shadow-focus">
        <Plus className="size-7" aria-hidden="true" />
      </span>
      <span className="mt-0.5 text-[11px] font-semibold text-primary-500">Ajouter</span>
    </button>
  );
}

function BoutonPlus({ onClick, actif }: { onClick: () => void; actif: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-16 flex-1 flex-col items-center justify-center gap-0.5 rounded-lg focus-visible:shadow-focus focus-visible:outline-none"
    >
      <Ellipsis
        className={`size-6 ${actif ? 'text-primary-500' : 'text-neutral-500 dark:text-text-muted'}`}
        aria-hidden="true"
      />
      <span
        className={`text-[11px] ${actif ? 'font-semibold text-primary-500' : 'text-neutral-500 dark:text-text-muted'}`}
      >
        Plus
      </span>
      <span aria-hidden="true" className={`size-1 rounded-full ${actif ? 'bg-primary-500' : 'bg-transparent'}`} />
    </button>
  );
}

export function BottomNav() {
  const [feuille, setFeuille] = useState<'ajout' | 'plus' | null>(null);
  const { ouvreRevenu, ouvreDepense, ouvreCharge, ouvreCredit, ouvreObjectif } = useFormulaires();
  const navigate = useNavigate();

  return (
    <>
      <nav
        aria-label="Navigation principale"
        className="fixed inset-x-0 bottom-0 z-50 border-t border-border bg-surface lg:hidden"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div className="mx-auto flex h-16 max-w-[560px] items-center justify-between gap-1 px-2">
          <ItemNav to="/" icone={House} label="Accueil" />
          <ItemNav to="/depenses" icone={TrendingDown} label="Dépenses" />
          <BoutonCentral onClick={() => setFeuille('ajout')} />
          <ItemNav to="/calendrier" icone={CalendarDays} label="Calendrier" />
          <BoutonPlus onClick={() => setFeuille('plus')} actif={false} />
        </div>
      </nav>

      {/* Feuille de choix « + Ajouter » (§5.2) — vrais formulaires */}
      <Modal ouvert={feuille === 'ajout'} onFermer={() => setFeuille(null)} titre="Ajouter">
        <ul className="space-y-2">
          {(
            [
              { label: 'Revenu', icone: TrendingUp, ton: 'text-[var(--ton-positif)]', action: ouvreRevenu },
              { label: 'Dépense', icone: TrendingDown, ton: 'text-[var(--ton-negatif)]', action: ouvreDepense },
              { label: 'Charge', icone: Receipt, ton: 'text-[var(--ton-avertissement)]', action: ouvreCharge },
              { label: 'Crédit', icone: CreditCard, ton: 'text-primary-500', action: ouvreCredit },
              { label: 'Objectif d’épargne', icone: Target, ton: 'text-[var(--ton-positif)]', action: ouvreObjectif },
            ] as Array<{ label: string; icone: LucideIcon; ton: string; action: () => void }>
          ).map((choix) => (
            <li key={choix.label}>
              <button
                type="button"
                onClick={() => {
                  setFeuille(null);
                  choix.action();
                }}
                className="flex min-h-14 w-full items-center gap-3 rounded-lg border border-border bg-surface px-4 text-left text-base font-medium text-text-main transition-colors duration-150 hover:bg-black/5 focus-visible:shadow-focus focus-visible:outline-none dark:hover:bg-white/5"
              >
                <choix.icone className={`size-5 ${choix.ton}`} aria-hidden="true" />
                {choix.label}
              </button>
            </li>
          ))}
        </ul>
      </Modal>

      {/* Feuille « Plus » (§5.2) */}
      <Modal ouvert={feuille === 'plus'} onFermer={() => setFeuille(null)} titre="Plus">
        <ul className="space-y-1">
          {CHEMINS_PLUS.map((entree) => (
            <li key={entree.chemin}>
              <button
                type="button"
                onClick={() => {
                  setFeuille(null);
                  navigate(entree.chemin);
                }}
                className="flex min-h-14 w-full items-center gap-3 rounded-lg px-3 text-left text-base text-text-main transition-colors duration-150 hover:bg-black/5 focus-visible:shadow-focus focus-visible:outline-none dark:hover:bg-white/5"
              >
                <entree.icone className="size-5 text-neutral-500 dark:text-text-muted" aria-hidden="true" />
                <span className="flex-1">{entree.libelle}</span>
                <ChevronRight className="size-4 text-neutral-400" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      </Modal>
    </>
  );
}
