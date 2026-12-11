/**
 * Lignes de liste (SPEC-UI §2.4) — jamais de tableau sur mobile.
 * Structure : pastille + (titre, meta) | montant + badge. Cible ≥ 56 px.
 */
import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Badge, type Ton } from './Badge';
import { Pastille } from './Card';
import { Montant } from './Montant';

export interface ListRowProps {
  icone?: LucideIcon;
  ton?: Ton;
  /** Pastille personnalisée (ex. : catégorie colorée) — remplace la pastille teintée. */
  pastille?: ReactNode;
  titre: string;
  meta?: ReactNode;
  montant?: number;
  /** Sens du montant : positif (+), negatif (−), neutre (sans signe). */
  sens?: Ton;
  badge?: { texte: string; ton: Ton };
  onClick?: () => void;
  actions?: ReactNode;
}

export function ListRow({
  icone,
  ton = 'neutre',
  pastille,
  titre,
  meta,
  montant,
  sens = 'neutre',
  badge,
  onClick,
  actions,
}: ListRowProps) {
  const contenu = (
    <>
      {pastille ?? (icone !== undefined && <Pastille icone={icone} ton={ton} />)}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-base font-medium text-text-main">{titre}</span>
        {meta !== undefined && <span className="block text-xs text-text-muted">{meta}</span>}
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1">
        {montant !== undefined && (
          <Montant
            valeur={montant}
            ton={sens}
            signe={sens === 'positif' || sens === 'negatif'}
            className="text-base lg:text-lg"
          />
        )}
        {badge !== undefined && <Badge ton={badge.ton}>{badge.texte}</Badge>}
      </span>
    </>
  );

  if (onClick !== undefined) {
    return (
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onClick}
          className="flex min-h-16 flex-1 items-center gap-3 rounded-lg px-1 py-2 text-left transition-colors duration-150 hover:bg-black/5 focus-visible:shadow-focus focus-visible:outline-none dark:hover:bg-white/5"
        >
          {contenu}
        </button>
        {actions}
      </div>
    );
  }

  return <div className="flex min-h-14 items-center gap-3 px-1 py-2">{contenu}{actions}</div>;
}
