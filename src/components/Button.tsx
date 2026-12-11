/**
 * Boutons (SPEC-UI §2.1) — variantes, tailles, état chargement, focus visible,
 * cible ≥ 44 px (sauf `sm` réservé au desktop dense).
 */
import { Loader2, type LucideIcon } from 'lucide-react';
import type { ButtonHTMLAttributes, ReactNode } from 'react';

export type VarianteBouton = 'primaire' | 'secondaire' | 'positif' | 'negatif' | 'ghost' | 'destructif';
export type TailleBouton = 'sm' | 'md' | 'lg';

const CLASSES_VARIANTE: Record<VarianteBouton, string> = {
  primaire:
    'bg-primary-500 text-white hover:bg-primary-600 active:bg-primary-600 disabled:bg-primary-300',
  secondaire:
    'bg-surface text-text-main border border-border hover:bg-black/5 dark:hover:bg-white/10',
  positif: 'bg-positive-500 text-white hover:bg-positive-600 active:bg-positive-600',
  negatif: 'bg-negative-500 text-white hover:bg-negative-600 active:bg-negative-600',
  ghost: 'bg-transparent text-neutral-600 dark:text-text-muted hover:bg-black/5 dark:hover:bg-white/10',
  destructif: 'bg-transparent text-negative-500 hover:bg-negative-100 dark:hover:bg-negative-500/15',
};

const CLASSES_TAILLE: Record<TailleBouton, string> = {
  sm: 'h-9 px-3 text-sm gap-1.5 rounded-lg',
  md: 'h-11 px-4 text-base gap-2 rounded-lg',
  lg: 'h-12 px-5 text-base gap-2 rounded-lg',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variante?: VarianteBouton;
  taille?: TailleBouton;
  chargement?: boolean;
  iconeGauche?: LucideIcon;
  iconeDroite?: LucideIcon;
  pleineLargeur?: boolean;
  children?: ReactNode;
}

export function Button({
  variante = 'primaire',
  taille = 'md',
  chargement = false,
  iconeGauche: IconeGauche,
  iconeDroite: IconeDroite,
  pleineLargeur = false,
  className = '',
  disabled,
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      type="button"
      className={[
        'inline-flex items-center justify-center font-semibold transition-all duration-150 ease-out',
        'active:scale-[0.98] focus-visible:shadow-focus focus-visible:outline-none',
        'disabled:cursor-not-allowed disabled:opacity-60 disabled:active:scale-100',
        CLASSES_VARIANTE[variante],
        CLASSES_TAILLE[taille],
        pleineLargeur ? 'w-full' : '',
        className,
      ].join(' ')}
      disabled={disabled === true || chargement}
      aria-busy={chargement ? 'true' : undefined}
      {...props}
    >
      {chargement ? (
        <Loader2 className="size-5 animate-spin" aria-hidden="true" />
      ) : (
        IconeGauche !== undefined && <IconeGauche className="size-5" aria-hidden="true" />
      )}
      {children}
      {IconeDroite !== undefined && !chargement && <IconeDroite className="size-5" aria-hidden="true" />}
    </button>
  );
}

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icone: LucideIcon;
  /** Libellé accessible obligatoire : une icône seule n'est jamais muette. */
  label: string;
  taille?: TailleBouton;
}

export function IconButton({ icone: Icone, label, taille = 'md', className = '', ...props }: IconButtonProps) {
  const dimension = taille === 'sm' ? 'size-9' : 'size-11';
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={[
        'inline-flex items-center justify-center rounded-lg text-neutral-600 dark:text-text-muted',
        'transition-colors duration-150 hover:bg-black/5 dark:hover:bg-white/10',
        'focus-visible:shadow-focus focus-visible:outline-none active:scale-[0.98]',
        'disabled:cursor-not-allowed disabled:opacity-50',
        dimension,
        className,
      ].join(' ')}
      {...props}
    >
      <Icone className={taille === 'sm' ? 'size-4' : 'size-5'} aria-hidden="true" />
    </button>
  );
}
