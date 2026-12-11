/**
 * Carte et carte KPI (SPEC-UI §2.3).
 * Hiérarchie : pastille + libellé → montant → variation / étiquette d'état.
 */
import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { formatMontantNombre } from '../format';
import { Badge, type Ton } from './Badge';

const CLASSES_PASTILLE: Record<Ton, string> = {
  positif: 'bg-positive-100 text-[var(--ton-positif)]',
  negatif: 'bg-negative-100 text-[var(--ton-negatif)]',
  warning: 'bg-warning-100 text-[var(--ton-avertissement)]',
  info: 'bg-info-100 text-[var(--ton-info)]',
  prevu: 'bg-primary-100 text-primary-600',
  neutre: 'bg-neutral-100 text-neutral-500',
};

export function Pastille({
  icone: Icone,
  ton = 'neutre',
  taille = 'md',
}: {
  icone: LucideIcon;
  ton?: Ton;
  taille?: 'md' | 'lg';
}) {
  return (
    <span
      className={[
        'inline-flex shrink-0 items-center justify-center rounded-lg',
        taille === 'lg' ? 'size-9 rounded-xl' : 'size-8',
        CLASSES_PASTILLE[ton],
      ].join(' ')}
    >
      <Icone className={taille === 'lg' ? 'size-5' : 'size-4'} aria-hidden="true" />
    </span>
  );
}

export function Card({
  children,
  className = '',
  as: Element = 'section',
}: {
  children: ReactNode;
  className?: string;
  as?: 'section' | 'div' | 'article';
}) {
  return (
    <Element
      className={[
        'rounded-xl border border-border bg-surface shadow-sm dark:shadow-none',
        'p-4 lg:p-6',
        className,
      ].join(' ')}
    >
      {children}
    </Element>
  );
}

export interface KpiCardProps {
  icone: LucideIcon;
  libelle: string;
  /** `null` = aucune donnée : on affiche « — » (état vide §2.3). */
  montant: number | null;
  ton?: Ton;
  /** Variation (« +4,2 % vs mois dernier ») — signe + texte, jamais la flèche seule. */
  variation?: { texte: string; ton: Ton };
  badge?: { texte: string; ton: Ton };
  /** Précision courte sous le montant (« dont 250,00 € payés »). */
  meta?: string;
  action?: { texte: string; onClick: () => void };
  /** Carte héros : pleine largeur sur mobile (§2.3). */
  grand?: boolean;
  className?: string;
}

export function KpiCard({
  icone,
  libelle,
  montant,
  ton = 'neutre',
  variation,
  badge,
  meta,
  action,
  grand = false,
  className = '',
}: KpiCardProps) {
  return (
    <Card
      as="article"
      className={[
        'flex flex-col gap-2',
        grand ? 'col-span-2 lg:col-span-2' : '',
        className,
      ].join(' ')}
    >
      <div className="flex items-center gap-2">
        <Pastille icone={icone} ton={ton} />
        <h3 className="text-sm font-medium text-text-muted">{libelle}</h3>
      </div>

      {montant === null ? (
        <p className="text-2xl font-bold text-neutral-400 tabular lg:text-3xl" aria-label="aucune donnée">
          —
        </p>
      ) : (
        <p className="flex items-baseline gap-1">
          <span
            className={[
              'tabular font-bold leading-tight',
              grand ? 'text-3xl lg:text-4xl' : 'text-2xl lg:text-3xl',
              montant < 0 ? 'text-[var(--ton-negatif)]' : ton === 'positif' ? 'text-[var(--ton-positif)]' : 'text-text-main',
            ].join(' ')}
          >
            {formatMontantNombre(montant)}
          </span>
          <span className="text-sm text-text-muted">€</span>
        </p>
      )}

      {(variation !== undefined || badge !== undefined) && (
        <p className="flex flex-wrap items-center gap-2">
          {variation !== undefined && (
            <span
              className={[
                'text-xs font-medium',
                variation.ton === 'positif'
                  ? 'text-[var(--ton-positif)]'
                  : variation.ton === 'negatif'
                    ? 'text-[var(--ton-negatif)]'
                    : 'text-text-muted',
              ].join(' ')}
            >
              {variation.texte}
            </span>
          )}
          {badge !== undefined && <Badge ton={badge.ton}>{badge.texte}</Badge>}
        </p>
      )}

      {meta !== undefined && <p className="text-xs text-text-muted">{meta}</p>}

      {action !== undefined && (
        <button
          type="button"
          onClick={action.onClick}
          className="mt-1 self-start rounded-lg text-sm font-medium text-primary-500 hover:underline focus-visible:shadow-focus focus-visible:outline-none"
        >
          {action.texte}
        </button>
      )}
    </Card>
  );
}
