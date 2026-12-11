/**
 * Thème clair / sombre / système (SPEC-UI §1.2, §4.10).
 * - Classe `dark` sur <html> + variables CSS (cf. src/index.css).
 * - Choix persisté en localStorage ; « système » suit `prefers-color-scheme`.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

export type ModeTheme = 'clair' | 'sombre' | 'systeme';

const CLE_THEME = 'budgetperso-theme';
const REQUETE_SOMBRE = '(prefers-color-scheme: dark)';

function litModeTheme(): ModeTheme {
  try {
    const brut = localStorage.getItem(CLE_THEME);
    if (brut === 'clair' || brut === 'sombre' || brut === 'systeme') {
      return brut;
    }
  } catch {
    // localStorage indisponible (navigation privée stricte) : on garde « système ».
  }
  return 'systeme';
}

interface ContexteTheme {
  mode: ModeTheme;
  /** Thème effectivement appliqué après résolution de « système ». */
  themeEffectif: 'clair' | 'sombre';
  setMode: (mode: ModeTheme) => void;
  /** Bascule clair ↔ sombre (ignore « système » en le forçant). */
  basculeTheme: () => void;
}

const ThemeContexte = createContext<ContexteTheme | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<ModeTheme>(litModeTheme);
  const [systemeSombre, setSystemeSombre] = useState<boolean>(() => {
    return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia(REQUETE_SOMBRE).matches
      : false;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mq = window.matchMedia(REQUETE_SOMBRE);
    const surChangement = (e: MediaQueryListEvent): void => setSystemeSombre(e.matches);
    mq.addEventListener('change', surChangement);
    return () => mq.removeEventListener('change', surChangement);
  }, []);

  const themeEffectif: 'clair' | 'sombre' =
    mode === 'sombre' || (mode === 'systeme' && systemeSombre) ? 'sombre' : 'clair';

  useEffect(() => {
    document.documentElement.classList.toggle('dark', themeEffectif === 'sombre');
  }, [themeEffectif]);

  useEffect(() => {
    try {
      localStorage.setItem(CLE_THEME, mode);
    } catch {
      // Persistance impossible : le thème reste actif pour la session en cours.
    }
  }, [mode]);

  const basculeTheme = useCallback(() => {
    setMode(themeEffectif === 'sombre' ? 'clair' : 'sombre');
  }, [themeEffectif]);

  const valeur = useMemo<ContexteTheme>(
    () => ({ mode, themeEffectif, setMode, basculeTheme }),
    [mode, themeEffectif, basculeTheme],
  );

  return <ThemeContexte.Provider value={valeur}>{children}</ThemeContexte.Provider>;
}

export function useTheme(): ContexteTheme {
  const ctx = useContext(ThemeContexte);
  if (ctx === null) {
    throw new Error('useTheme doit être utilisé dans un ThemeProvider.');
  }
  return ctx;
}

/** Respect de `prefers-reduced-motion` pour les animations JS (graphiques §3.1). */
export function useReducedMotion(): boolean {
  const [reduit, setReduit] = useState<boolean>(() => {
    return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const surChangement = (e: MediaQueryListEvent): void => setReduit(e.matches);
    mq.addEventListener('change', surChangement);
    return () => mq.removeEventListener('change', surChangement);
  }, []);

  return reduit;
}
