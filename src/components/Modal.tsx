/**
 * Modale (desktop ≥ 768 px) et feuille modale basse (mobile) — SPEC-UI §2.7.
 * Focus piégé, restitution du focus, fermeture par Échap et clic sur l'overlay.
 */
import { useCallback, useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { Button, IconButton } from './Button';

const SELECTEUR_FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export interface ModalProps {
  ouvert: boolean;
  onFermer: () => void;
  titre: string;
  description?: string;
  /** Pied de modale : « Annuler » à gauche, action principale à droite. */
  pied?: ReactNode;
  children?: ReactNode;
  taille?: 'md' | 'lg';
}

export function Modal({ ouvert, onFermer, titre, description, pied, children, taille = 'md' }: ModalProps) {
  const id = useId();
  const panneauRef = useRef<HTMLDivElement | null>(null);
  const declencheurRef = useRef<Element | null>(null);

  const surClavier = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onFermer();
        return;
      }
      if (e.key !== 'Tab') return;
      const panneau = panneauRef.current;
      if (panneau === null) return;
      const focusables = Array.from(panneau.querySelectorAll<HTMLElement>(SELECTEUR_FOCUSABLE));
      if (focusables.length === 0) {
        e.preventDefault();
        return;
      }
      const premier = focusables[0];
      const dernier = focusables[focusables.length - 1];
      const actif = document.activeElement;
      if (e.shiftKey && (actif === premier || actif === panneau)) {
        e.preventDefault();
        dernier.focus();
      } else if (!e.shiftKey && actif === dernier) {
        e.preventDefault();
        premier.focus();
      }
    },
    [onFermer],
  );

  useEffect(() => {
    if (!ouvert) return;
    declencheurRef.current = document.activeElement;
    const panneau = panneauRef.current;
    panneau?.focus();
    document.addEventListener('keydown', surClavier);
    const scrollPrecedent = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', surClavier);
      document.body.style.overflow = scrollPrecedent;
      const declencheur = declencheurRef.current;
      if (declencheur instanceof HTMLElement) declencheur.focus();
    };
  }, [ouvert, surClavier]);

  if (!ouvert || typeof document === 'undefined') return null;

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center md:items-center">
      <div
        className="absolute inset-0 animate-fond bg-neutral-900/45 dark:bg-neutral-900/65"
        onClick={onFermer}
        aria-hidden="true"
      />
      <div
        ref={panneauRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-titre`}
        aria-describedby={description === undefined ? undefined : `${id}-description`}
        tabIndex={-1}
        className={[
          'relative flex w-full flex-col bg-surface outline-none',
          'animate-feuille max-h-[85vh] rounded-t-2xl px-5 pb-5 pt-4',
          'md:animate-modale md:max-h-[85vh] md:rounded-xl md:p-6',
          taille === 'lg' ? 'md:max-w-lg' : 'md:max-w-md',
        ].join(' ')}
      >
        {/* Poignée visuelle mobile */}
        <div className="mx-auto mb-3 h-1 w-9 rounded-full bg-neutral-300 md:hidden" aria-hidden="true" />
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id={`${id}-titre`} className="text-xl font-semibold text-text-main">
              {titre}
            </h2>
            {description !== undefined && (
              <p id={`${id}-description`} className="mt-1 text-sm text-text-muted">
                {description}
              </p>
            )}
          </div>
          <IconButton icone={X} label="Fermer" onClick={onFermer} className="-mr-2 -mt-1" />
        </div>
        {children !== undefined && <div className="mt-4 flex-1 overflow-y-auto">{children}</div>}
        {pied !== undefined && (
          <div className="mt-5 flex flex-col-reverse gap-2 border-t border-border pt-4 md:flex-row md:justify-end">
            {pied}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

export interface ConfirmDialogProps {
  ouvert: boolean;
  onFermer: () => void;
  titre: string;
  description: string;
  libelleConfirmer: string;
  onConfirmer: () => void;
  /** Action destructive : bouton négatif (§2.1). */
  dangereux?: boolean;
  /** Libellé du bouton ghost (« Retour » dans le Journal, §4.2 SPEC-JOURNAL). */
  libelleAnnuler?: string;
  children?: ReactNode;
}

export function ConfirmDialog({
  ouvert,
  onFermer,
  titre,
  description,
  libelleConfirmer,
  onConfirmer,
  dangereux = false,
  libelleAnnuler = 'Annuler',
  children,
}: ConfirmDialogProps) {
  return (
    <Modal
      ouvert={ouvert}
      onFermer={onFermer}
      titre={titre}
      description={description}
      pied={
        <>
          <Button variante="ghost" onClick={onFermer}>
            {libelleAnnuler}
          </Button>
          <Button
            variante={dangereux ? 'negatif' : 'primaire'}
            onClick={() => {
              onConfirmer();
              onFermer();
            }}
          >
            {libelleConfirmer}
          </Button>
        </>
      }
    >
      {children}
    </Modal>
  );
}
