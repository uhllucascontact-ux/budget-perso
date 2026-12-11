/**
 * Validation des formulaires d'opérations — messages français (SPEC-UI §2.2/§2.11).
 */
import type { DateISO } from '../types';

export interface ErreursSaisie {
  libelle?: string;
  montant?: string;
  date?: string;
  datePaiement?: string;
  dateFin?: string;
  categorie?: string;
  taux?: string;
  duree?: string;
  mensualite?: string;
  dejaEconomise?: string;
}

export const REGEX_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function estDateValide(d: string): d is DateISO {
  return REGEX_DATE.test(d);
}

export function valideSaisie(saisie: {
  libelle: string;
  montant: number | null;
  date: string;
  categorieId: string;
}): ErreursSaisie {
  const e: ErreursSaisie = {};
  if (saisie.libelle.trim() === '') {
    e.libelle = 'Indiquez un libellé.';
  }
  if (saisie.montant === null || Number.isNaN(saisie.montant)) {
    e.montant = 'Indiquez un montant (exemple : 12,50).';
  } else if (saisie.montant <= 0) {
    e.montant = 'Le montant doit être supérieur à 0.';
  }
  if (!estDateValide(saisie.date)) {
    e.date = 'Indiquez une date valide.';
  }
  if (saisie.categorieId === '') {
    e.categorie = 'Choisissez une catégorie.';
  }
  return e;
}

export function aDesErreurs(erreurs: ErreursSaisie): boolean {
  return Object.keys(erreurs).length > 0;
}
