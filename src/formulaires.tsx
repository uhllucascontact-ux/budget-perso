/**
 * Formulaires d'opérations — contexte d'ouverture partagé.
 * Les feuilles « + Ajouter » (BottomNav) et les écrans Revenus/Dépenses
 * ouvrent les mêmes modales (SPEC-UI §2.7 : bottom-sheet mobile, modale
 * centrée desktop). Les formulaires sont rendus ici, au-dessus de l'app.
 */
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { Charge, Credit, Depense, MouvementEpargne, ObjectifEpargne, Revenu } from './types';
import { FormulaireRevenu } from './formulaires/FormulaireRevenu';
import { FormulaireDepense } from './formulaires/FormulaireDepense';
import { FormulaireCharge } from './formulaires/FormulaireCharge';
import { FormulaireCredit } from './formulaires/FormulaireCredit';
import { FormulaireObjectif } from './formulaires/FormulaireObjectif';
import { FormulaireMouvementEpargne } from './formulaires/FormulaireMouvementEpargne';

export type NatureOperation = 'revenu' | 'depense';

export type FormulaireOuvert =
  | { nature: 'revenu'; edition: Revenu | null }
  | { nature: 'depense'; edition: Depense | null }
  | { nature: 'charge'; edition: Charge | null }
  | { nature: 'credit'; edition: Credit | null }
  | { nature: 'objectif'; edition: ObjectifEpargne | null }
  | {
      nature: 'mouvement';
      edition: MouvementEpargne | null;
      objectifInitial: string | null;
      typeInitial: 'versement' | 'retrait';
    }
  | null;

interface ContexteFormulaires {
  ouvreRevenu: (edition?: Revenu | null) => void;
  ouvreDepense: (edition?: Depense | null) => void;
  ouvreCharge: (edition?: Charge | null) => void;
  ouvreCredit: (edition?: Credit | null) => void;
  ouvreObjectif: (edition?: ObjectifEpargne | null) => void;
  ouvreMouvement: (
    edition?: MouvementEpargne | null,
    objectifInitial?: string | null,
    typeInitial?: 'versement' | 'retrait',
  ) => void;
  fermeFormulaire: () => void;
}

const FormulairesContexte = createContext<ContexteFormulaires | null>(null);

export function FormulairesProvider({ children }: { children: ReactNode }) {
  const [formulaire, setFormulaire] = useState<FormulaireOuvert>(null);

  const ouvreRevenu = useCallback((edition: Revenu | null = null) => {
    setFormulaire({ nature: 'revenu', edition });
  }, []);
  const ouvreDepense = useCallback((edition: Depense | null = null) => {
    setFormulaire({ nature: 'depense', edition });
  }, []);
  const ouvreCharge = useCallback((edition: Charge | null = null) => {
    setFormulaire({ nature: 'charge', edition });
  }, []);
  const ouvreCredit = useCallback((edition: Credit | null = null) => {
    setFormulaire({ nature: 'credit', edition });
  }, []);
  const ouvreObjectif = useCallback((edition: ObjectifEpargne | null = null) => {
    setFormulaire({ nature: 'objectif', edition });
  }, []);
  const ouvreMouvement = useCallback(
    (
      edition: MouvementEpargne | null = null,
      objectifInitial: string | null = null,
      typeInitial: 'versement' | 'retrait' = 'versement',
    ) => {
      setFormulaire({ nature: 'mouvement', edition, objectifInitial, typeInitial });
    },
    [],
  );
  const fermeFormulaire = useCallback(() => setFormulaire(null), []);

  const valeur = useMemo<ContexteFormulaires>(
    () => ({ ouvreRevenu, ouvreDepense, ouvreCharge, ouvreCredit, ouvreObjectif, ouvreMouvement, fermeFormulaire }),
    [ouvreRevenu, ouvreDepense, ouvreCharge, ouvreCredit, ouvreObjectif, ouvreMouvement, fermeFormulaire],
  );

  return (
    <FormulairesContexte.Provider value={valeur}>
      {children}
      {formulaire !== null && formulaire.nature === 'revenu' && (
        <FormulaireRevenu
          ouvert
          edition={formulaire.edition}
          onFermer={fermeFormulaire}
        />
      )}
      {formulaire !== null && formulaire.nature === 'depense' && (
        <FormulaireDepense
          ouvert
          edition={formulaire.edition}
          onFermer={fermeFormulaire}
        />
      )}
      {formulaire !== null && formulaire.nature === 'charge' && (
        <FormulaireCharge
          ouvert
          edition={formulaire.edition}
          onFermer={fermeFormulaire}
        />
      )}
      {formulaire !== null && formulaire.nature === 'credit' && (
        <FormulaireCredit
          ouvert
          edition={formulaire.edition}
          onFermer={fermeFormulaire}
        />
      )}
      {formulaire !== null && formulaire.nature === 'objectif' && (
        <FormulaireObjectif
          ouvert
          edition={formulaire.edition}
          onFermer={fermeFormulaire}
        />
      )}
      {formulaire !== null && formulaire.nature === 'mouvement' && (
        <FormulaireMouvementEpargne
          ouvert
          edition={formulaire.edition}
          objectifInitial={formulaire.objectifInitial}
          typeInitial={formulaire.typeInitial}
          onFermer={fermeFormulaire}
        />
      )}
    </FormulairesContexte.Provider>
  );
}

export function useFormulaires(): ContexteFormulaires {
  const ctx = useContext(FormulairesContexte);
  if (ctx === null) {
    throw new Error('useFormulaires doit être utilisé dans un FormulairesProvider.');
  }
  return ctx;
}
