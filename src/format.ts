/**
 * Formatage (SPEC-UI §1.4/§2.2) — tout en français : montants EUR,
 * dates jj/mm/aaaa, mois longs, pourcentages.
 */
import type { DateISO, MoisISO } from './types';
import { parseDate, parseMois } from './engine/dates';

const formateurMontant = new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'EUR',
});

const formateurNombre = new Intl.NumberFormat('fr-FR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatMontant(valeur: number): string {
  return formateurMontant.format(valeur);
}

/** Montant avec le symbole € séparé (utilisé dans les cartes KPI). */
export function formatMontantNombre(valeur: number): string {
  return formateurNombre.format(valeur);
}

/** Montant court pour les axes de graphiques (1,2 k€ / 12 k€). */
export function formatMontantCourt(valeur: number): string {
  const abs = Math.abs(valeur);
  if (abs >= 1_000_000) {
    return `${(valeur / 1_000_000).toFixed(1).replace('.', ',').replace(',0', '')} M€`;
  }
  if (abs >= 1_000) {
    return `${(valeur / 1_000).toFixed(1).replace('.', ',').replace(',0', '')} k€`;
  }
  return `${Math.round(valeur)} €`;
}

/** Date au format utilisateur jj/mm/aaaa. */
export function formatDateAffichee(d: DateISO): string {
  const { an, mois, jour } = parseDate(d);
  return `${String(jour).padStart(2, '0')}/${String(mois).padStart(2, '0')}/${an}`;
}

const nomsMois = [
  'janvier',
  'février',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'août',
  'septembre',
  'octobre',
  'novembre',
  'décembre',
];

/** « février 2026 » */
export function formatMois(mois: MoisISO): string {
  const { an, mois: m } = parseMois(mois);
  return `${nomsMois[m - 1]} ${an}`;
}

/** « févr. » (axes de graphiques, SPEC-UI §3.1). */
export function formatMoisCourt(mois: MoisISO): string {
  const { mois: m } = parseMois(mois);
  return `${nomsMois[m - 1].slice(0, 4)}.`;
}

export function formatPourcent(fraction: number, decimales = 0): string {
  return `${(fraction * 100).toFixed(decimales).replace('.', ',')} %`;
}

export function formatMontantSigne(valeur: number, ton: 'positif' | 'negatif' | 'neutre'): string {
  const signe = ton === 'positif' ? '+' : ton === 'negatif' ? '−' : '';
  return `${signe}${formatMontant(Math.abs(valeur))}`;
}
