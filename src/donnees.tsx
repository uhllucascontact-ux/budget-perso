/**
 * Contexte de données : charge la base IndexedDB réelle (src/db) et expose un
 * rafraîchissement explicite après chaque écriture. Aucun mock, aucune requête
 * réseau : `chargeDonnees()` est la seule source.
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
import { chargeDonnees } from './db/repositories';
import { donneesVides, type DonneesComplete } from './types';

interface ContexteDonnees {
  donnees: DonneesComplete;
  chargement: boolean;
  erreur: string | null;
  rafraichit: () => Promise<void>;
}

const DonneesContexte = createContext<ContexteDonnees | null>(null);

export function DonneesProvider({ children }: { children: ReactNode }) {
  const [donnees, setDonnees] = useState<DonneesComplete>(donneesVides);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState<string | null>(null);

  const rafraichit = useCallback(async () => {
    try {
      const chargees = await chargeDonnees();
      setDonnees(chargees);
      setErreur(null);
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Impossible de lire les données locales.');
    } finally {
      setChargement(false);
    }
  }, []);

  useEffect(() => {
    void rafraichit();
  }, [rafraichit]);

  const valeur = useMemo<ContexteDonnees>(
    () => ({ donnees, chargement, erreur, rafraichit }),
    [donnees, chargement, erreur, rafraichit],
  );

  return <DonneesContexte.Provider value={valeur}>{children}</DonneesContexte.Provider>;
}

export function useDonnees(): ContexteDonnees {
  const ctx = useContext(DonneesContexte);
  if (ctx === null) {
    throw new Error('useDonnees doit être utilisé dans un DonneesProvider.');
  }
  return ctx;
}
