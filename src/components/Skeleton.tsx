/**
 * Squelettes de chargement (SPEC-UI §2.10) — blocs pulsés, sans clignotement.
 * Le pulse est neutralisé par `prefers-reduced-motion` (src/index.css).
 */

export type FormeSquelette = 'ligne' | 'carte' | 'texte' | 'graphique';

export function Skeleton({
  forme = 'ligne',
  nombre = 3,
  className = '',
}: {
  forme?: FormeSquelette;
  nombre?: number;
  className?: string;
}) {
  const blocs = Array.from({ length: Math.max(1, nombre) }, (_, i) => i);
  return (
    <div className={['space-y-3', className].join(' ')} aria-hidden="true">
      {blocs.map((i) => {
        if (forme === 'carte') {
          return <div key={i} className="h-28 animate-pulse rounded-xl bg-neutral-100 dark:bg-white/5" />;
        }
        if (forme === 'graphique') {
          return <div key={i} className="h-48 animate-pulse rounded-xl bg-neutral-100 dark:bg-white/5" />;
        }
        if (forme === 'texte') {
          return <div key={i} className="h-4 w-2/3 animate-pulse rounded bg-neutral-100 dark:bg-white/5" />;
        }
        return (
          <div key={i} className="flex items-center gap-3">
            <div className="size-9 animate-pulse rounded-lg bg-neutral-100 dark:bg-white/5" />
            <div className="flex-1 space-y-2">
              <div className="h-4 w-1/2 animate-pulse rounded bg-neutral-100 dark:bg-white/5" />
              <div className="h-3 w-1/3 animate-pulse rounded bg-neutral-100 dark:bg-white/5" />
            </div>
            <div className="h-5 w-20 animate-pulse rounded bg-neutral-100 dark:bg-white/5" />
          </div>
        );
      })}
    </div>
  );
}

export function ChargementPage({ libelle = 'Chargement…' }: { libelle?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-16" role="status">
      <span className="size-6 animate-spin rounded-full border-2 border-neutral-300 border-t-primary-500" aria-hidden="true" />
      <p className="text-sm text-text-muted">{libelle}</p>
    </div>
  );
}
