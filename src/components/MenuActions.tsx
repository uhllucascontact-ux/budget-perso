/**
 * Menu d'actions contextuelles (SPEC-JOURNAL §5.1) :
 * — desktop (≥ 768 px) : dropdown `role="menu"`, Échap ferme et rend le focus
 *   au déclencheur, clic extérieur ferme, tabulation limitée aux items ;
 * — mobile (< 768 px) : feuille d'actions (bottom-sheet via `Modal`, items
 *   pleine largeur ≥ 44 px, destruction en texte négatif).
 * Aucune dépendance : maison, conforme SPEC-UI §10.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Ellipsis, type LucideIcon } from 'lucide-react';
import { IconButton } from './Button';
import { Modal } from './Modal';

export interface EntreeMenuAction {
  cle: string;
  libelle: string;
  icone: LucideIcon;
  dangereux?: boolean;
  onSelect: () => void;
}

export interface MenuActionsProps {
  /** Libellé accessible du déclencheur : « Actions de « … » ». */
  label: string;
  /** Titre de la feuille mobile (libellé de l'opération). */
  titreFeuille: string;
  /** Description de la feuille mobile (« Type · date »). */
  descriptionFeuille?: string;
  entrees: EntreeMenuAction[];
}

function estDesktop(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(min-width: 768px)').matches;
}

export function MenuActions({ label, titreFeuille, descriptionFeuille, entrees }: MenuActionsProps) {
  const [ouvert, setOuvert] = useState(false);
  const [desktop, setDesktop] = useState(estDesktop);
  const declencheurRef = useRef<HTMLButtonElement | null>(null);
  const panneauRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 768px)');
    const surChangement = (e: MediaQueryListEvent): void => setDesktop(e.matches);
    mq.addEventListener('change', surChangement);
    return () => mq.removeEventListener('change', surChangement);
  }, []);

  const ferme = useCallback(
    (rendreFocus: boolean) => {
      setOuvert(false);
      if (rendreFocus) declencheurRef.current?.focus();
    },
    [],
  );

  // Fermeture par Échap / clic extérieur (desktop) — le mobile utilise Modal.
  useEffect(() => {
    if (!ouvert || !desktop) return;
    const surSouris = (e: MouseEvent): void => {
      const cible = e.target as Node;
      if (panneauRef.current?.contains(cible) === true) return;
      if (declencheurRef.current?.contains(cible) === true) return;
      ferme(false);
    };
    const surClavier = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.preventDefault();
        ferme(true);
        return;
      }
      if (e.key !== 'Tab') return;
      // Tabulation limitée aux items du menu.
      const panneau = panneauRef.current;
      if (panneau === null) return;
      const items = Array.from(panneau.querySelectorAll<HTMLElement>('[role="menuitem"]'));
      if (items.length === 0) return;
      const premier = items[0];
      const dernier = items[items.length - 1];
      const actif = document.activeElement;
      if (e.shiftKey && (actif === premier || actif === panneau)) {
        e.preventDefault();
        dernier.focus();
      } else if (!e.shiftKey && actif === dernier) {
        e.preventDefault();
        premier.focus();
      }
    };
    document.addEventListener('mousedown', surSouris);
    document.addEventListener('keydown', surClavier);
    return () => {
      document.removeEventListener('mousedown', surSouris);
      document.removeEventListener('keydown', surClavier);
    };
  }, [ouvert, desktop, ferme]);

  // Focus du premier item à l'ouverture du dropdown.
  useEffect(() => {
    if (!ouvert || !desktop) return;
    panneauRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
  }, [ouvert, desktop]);

  if (!desktop) {
    return (
      <>
        <IconButton
          icone={Ellipsis}
          label={label}
          aria-haspopup="menu"
          aria-expanded={ouvert}
          onClick={(e) => {
            declencheurRef.current = e.currentTarget;
            setOuvert(true);
          }}
          taille="sm"
        />
        <Modal
          ouvert={ouvert}
          onFermer={() => ferme(false)}
          titre={titreFeuille}
          description={descriptionFeuille}
        >
          <ul className="space-y-2">
            {entrees.map((entree) => (
              <li key={entree.cle}>
                <button
                  type="button"
                  onClick={() => {
                    ferme(false);
                    entree.onSelect();
                  }}
                  className={[
                    'flex min-h-14 w-full items-center gap-3 rounded-lg border border-border px-4 text-left text-base transition-colors duration-150',
                    'focus-visible:shadow-focus focus-visible:outline-none',
                    entree.dangereux === true
                      ? 'text-negative-500 hover:bg-negative-100 dark:hover:bg-negative-500/15'
                      : 'text-text-main hover:bg-black/5 dark:hover:bg-white/5',
                  ].join(' ')}
                >
                  <entree.icone className="size-5" aria-hidden="true" />
                  {entree.libelle}
                </button>
              </li>
            ))}
          </ul>
        </Modal>
      </>
    );
  }

  return (
    <div className="relative">
      <IconButton
        icone={Ellipsis}
        label={label}
        aria-haspopup="menu"
        aria-expanded={ouvert}
        onClick={(e) => {
          declencheurRef.current = e.currentTarget;
          setOuvert((o) => !o);
        }}
        taille="sm"
      />
      {ouvert && (
        <div
          ref={panneauRef}
          role="menu"
          aria-label={titreFeuille}
          className="absolute right-0 top-full z-40 mt-1 min-w-48 rounded-lg border border-border bg-surface p-1 shadow-md dark:shadow-none"
        >
          {entrees.map((entree) => (
            <button
              key={entree.cle}
              type="button"
              role="menuitem"
              onClick={() => {
                ferme(false);
                entree.onSelect();
              }}
              className={[
                'flex h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-sm transition-colors duration-150',
                'focus-visible:shadow-focus focus-visible:outline-none',
                entree.dangereux === true
                  ? 'text-negative-500 hover:bg-negative-100 dark:hover:bg-negative-500/15'
                  : 'text-text-main hover:bg-black/5 dark:hover:bg-white/5',
              ].join(' ')}
            >
              <entree.icone className="size-4 text-neutral-500" aria-hidden="true" />
              {entree.libelle}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
