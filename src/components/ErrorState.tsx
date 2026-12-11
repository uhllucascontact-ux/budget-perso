/**
 * Erreur d'écran (SPEC-UI §2.11, niveau « page ») — détail repliable + actions.
 */
import { TriangleAlert } from 'lucide-react';
import { Button } from './Button';

export interface ErrorStateProps {
  titre?: string;
  /** Message technique, affiché dans un bloc repliable. */
  detail?: string;
  onReessayer?: () => void;
  actionSecondaire?: { texte: string; onClick: () => void };
}

export function ErrorState({
  titre = 'Une erreur est survenue',
  detail,
  onReessayer,
  actionSecondaire,
}: ErrorStateProps) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-3 rounded-xl border border-border bg-surface p-6 text-center shadow-sm dark:shadow-none">
      <span className="inline-flex size-12 items-center justify-center rounded-full bg-warning-100">
        <TriangleAlert className="size-6 text-[var(--ton-avertissement)]" aria-hidden="true" />
      </span>
      <h2 className="text-lg font-semibold text-text-main">{titre}</h2>
      {detail !== undefined && detail !== '' && (
        <details className="w-full rounded-lg bg-neutral-100 p-3 text-left dark:bg-white/5">
          <summary className="cursor-pointer text-xs text-text-muted">Voir le détail technique</summary>
          <p className="mt-2 break-words text-xs text-text-muted">{detail}</p>
        </details>
      )}
      <div className="mt-2 flex flex-wrap justify-center gap-2">
        {onReessayer !== undefined && (
          <Button variante="primaire" onClick={onReessayer}>
            Réessayer
          </Button>
        )}
        {actionSecondaire !== undefined && (
          <Button variante="ghost" onClick={actionSecondaire.onClick}>
            {actionSecondaire.texte}
          </Button>
        )}
      </div>
    </div>
  );
}

/** Bandeau d'erreur de formulaire (SPEC-UI §2.2, niveau « bloc »). */
export function BandeauErreur({ message }: { message: string }) {
  return (
    <div role="alert" className="flex items-start gap-2 rounded-lg bg-negative-100 p-3 text-sm text-negative-600">
      <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <p>{message}</p>
    </div>
  );
}
