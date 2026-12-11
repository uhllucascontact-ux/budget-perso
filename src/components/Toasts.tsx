/**
 * Toasts (SPEC-UI §2.8) — bas de l'écran mobile, haut à droite sur desktop.
 * Empilement max 3, `role="status"` / `role="alert"`, action « Annuler » possible.
 */
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AlertCircle, CheckCircle2, Info } from 'lucide-react';

export type TypeToast = 'succes' | 'erreur' | 'info';

export interface NouveauToast {
  type: TypeToast;
  message: string;
  /** Action optionnelle (« Annuler » sur suppression, §2.8). */
  action?: { label: string; onClick: () => void };
}

interface Toast extends NouveauToast {
  id: number;
}

interface ContexteToasts {
  afficheToast: (toast: NouveauToast) => void;
}

const ToastContexte = createContext<ContexteToasts | null>(null);

const DUREE_PAR_TYPE: Record<TypeToast, number> = {
  succes: 4000,
  info: 4000,
  erreur: 6000,
};

const ICONE_PAR_TYPE = {
  succes: CheckCircle2,
  erreur: AlertCircle,
  info: Info,
} as const;

const TON_PAR_TYPE: Record<TypeToast, string> = {
  succes: 'text-positive-500 dark:text-[var(--ton-positif)]',
  erreur: 'text-negative-500 dark:text-[var(--ton-negatif)]',
  info: 'text-info-500 dark:text-[var(--ton-info)]',
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const compteur = useRef(0);
  const minuteurs = useRef(new Map<number, ReturnType<typeof setTimeout>>());

  const fermeToast = useCallback((id: number) => {
    const minuteur = minuteurs.current.get(id);
    if (minuteur !== undefined) {
      clearTimeout(minuteur);
      minuteurs.current.delete(id);
    }
    setToasts((liste) => liste.filter((t) => t.id !== id));
  }, []);

  const afficheToast = useCallback(
    (toast: NouveauToast) => {
      compteur.current += 1;
      const id = compteur.current;
      setToasts((liste) => [...liste, { ...toast, id }].slice(-3));
      const duree = toast.action !== undefined ? 8000 : DUREE_PAR_TYPE[toast.type];
      minuteurs.current.set(
        id,
        setTimeout(() => fermeToast(id), duree),
      );
    },
    [fermeToast],
  );

  const valeur = useMemo<ContexteToasts>(() => ({ afficheToast }), [afficheToast]);

  return (
    <ToastContexte.Provider value={valeur}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed bottom-20 left-1/2 z-50 flex w-[min(380px,calc(100vw-2rem))] -translate-x-1/2 flex-col gap-2 md:bottom-auto md:left-auto md:right-4 md:top-4 md:translate-x-0"
      >
        {toasts.map((t) => {
          const Icone = ICONE_PAR_TYPE[t.type];
          const duree = t.action !== undefined ? 8000 : DUREE_PAR_TYPE[t.type];
          return (
            <div
              key={t.id}
              role={t.type === 'erreur' ? 'alert' : 'status'}
              className="animate-toast pointer-events-auto overflow-hidden rounded-lg bg-neutral-900 px-4 py-3 text-sm text-white shadow-md dark:bg-[var(--surface-2)] dark:text-text-main dark:shadow-none dark:ring-1 dark:ring-border"
            >
              <div className="flex items-start gap-2.5">
                <Icone className={`mt-0.5 size-5 shrink-0 ${TON_PAR_TYPE[t.type]}`} aria-hidden="true" />
                <p className="flex-1">{t.message}</p>
                {t.action !== undefined && (
                  <button
                    type="button"
                    onClick={() => {
                      t.action?.onClick();
                      fermeToast(t.id);
                    }}
                    className="shrink-0 font-semibold text-white underline dark:text-primary-400"
                  >
                    {t.action.label}
                  </button>
                )}
              </div>
              <div
                className="mt-2 h-0.5 rounded-full bg-white/30 dark:bg-white/20"
                style={{ animation: `reduire-progression ${duree}ms linear forwards` }}
                aria-hidden="true"
              />
            </div>
          );
        })}
      </div>
    </ToastContexte.Provider>
  );
}

export function useToast(): ContexteToasts {
  const ctx = useContext(ToastContexte);
  if (ctx === null) {
    throw new Error('useToast doit être utilisé dans un ToastProvider.');
  }
  return ctx;
}
