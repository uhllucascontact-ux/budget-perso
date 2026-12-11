/**
 * Dates civiles locales (§0.3) — format `AAAA-MM-JJ`.
 * Tout le calcul est en entiers (jours depuis une époque civile) : aucun objet
 * `Date` JavaScript ni fuseau horaire ne peut altérer une date.
 */
import type { DateISO, MoisISO } from '../types';

const MOTIF_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function estBissextile(an: number): boolean {
  return an % 4 === 0 && (an % 100 !== 0 || an % 400 === 0);
}

/** Dernier jour du mois (mois ∈ [1,12]) — §2.3 `dernier_jour`. */
export function dernierJourDuMois(mois: number, an: number): number {
  switch (mois) {
    case 1:
    case 3:
    case 5:
    case 7:
    case 8:
    case 10:
    case 12:
      return 31;
    case 4:
    case 6:
    case 9:
    case 11:
      return 30;
    case 2:
      return estBissextile(an) ? 29 : 28;
    default:
      throw new Error(`Mois invalide : ${mois}`);
  }
}

export function dateISO(an: number, mois: number, jour: number): DateISO {
  return `${String(an).padStart(4, '0')}-${String(mois).padStart(2, '0')}-${String(jour).padStart(2, '0')}`;
}

export function parseDate(d: DateISO): { an: number; mois: number; jour: number } {
  const m = MOTIF_DATE.exec(d);
  if (!m) {
    throw new Error(`Date invalide : ${d}`);
  }
  const an = Number(m[1]);
  const mois = Number(m[2]);
  const jour = Number(m[3]);
  if (mois < 1 || mois > 12 || jour < 1 || jour > dernierJourDuMois(mois, an)) {
    throw new Error(`Date invalide : ${d}`);
  }
  return { an, mois, jour };
}

export function estDateISO(d: unknown): d is DateISO {
  if (typeof d !== 'string') {
    return false;
  }
  try {
    parseDate(d);
    return true;
  } catch {
    return false;
  }
}

/** Jours depuis le 1970-01-01 (algorithme civil entier, sans Date). */
function joursDepuisEpoque(an: number, mois: number, jour: number): number {
  const a = mois <= 2 ? an - 1 : an;
  const ere = Math.floor(a / 400);
  const ane = a - ere * 400;
  const doy = Math.floor((153 * (mois + (mois > 2 ? -3 : 9)) + 2) / 5) + jour - 1;
  const doe = ane * 365 + Math.floor(ane / 4) - Math.floor(ane / 100) + doy;
  return ere * 146097 + doe - 719468;
}

function epoqueVersCivil(z: number): { an: number; mois: number; jour: number } {
  const z2 = z + 719468;
  const ere = Math.floor(z2 / 146097);
  const doe = z2 - ere * 146097;
  const ane = Math.floor(
    (doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365,
  );
  const an = ane + ere * 400;
  const doy = doe - (365 * ane + Math.floor(ane / 4) - Math.floor(ane / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const jour = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const mois = mp + (mp < 10 ? 3 : -9);
  return { an: mois <= 2 ? an + 1 : an, mois, jour };
}

export function nbJours(d: DateISO): number {
  const { an, mois, jour } = parseDate(d);
  return joursDepuisEpoque(an, mois, jour);
}

/** Addition calendaire exacte en jours (§2.3, unités `jours`/`semaines`). */
export function ajouteJours(d: DateISO, n: number): DateISO {
  const { an, mois, jour } = epoqueVersCivil(nbJours(d) + n);
  return dateISO(an, mois, jour);
}

export function diffJours(a: DateISO, b: DateISO): number {
  return nbJours(b) - nbJours(a);
}

/** §2.3 `ajouter_mois` : mois cible exact, sans comptage de jours. */
export function ajouterMois(
  an: number,
  mois: number,
  n: number,
): { an: number; mois: number } {
  const total = an * 12 + (mois - 1) + n;
  const an2 = Math.floor(total / 12);
  const mois2 = (((total % 12) + 12) % 12) + 1;
  return { an: an2, mois: mois2 };
}

export function compareDates(a: DateISO, b: DateISO): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

export function compareMois(a: MoisISO, b: MoisISO): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

export function moisDe(d: DateISO): MoisISO {
  return d.slice(0, 7);
}

export function estDansMois(d: DateISO, mois: MoisISO): boolean {
  return moisDe(d) === mois;
}

export function premierJourDuMois(mois: MoisISO): DateISO {
  const { an, mois: m } = parseMois(mois);
  return dateISO(an, m, 1);
}

export function dernierJourDuMoisISO(mois: MoisISO): DateISO {
  const { an, mois: m } = parseMois(mois);
  return dateISO(an, m, dernierJourDuMois(m, an));
}

export function parseMois(mois: MoisISO): { an: number; mois: number } {
  const m = /^(\d{4})-(\d{2})$/.exec(mois);
  if (!m) {
    throw new Error(`Mois invalide : ${mois}`);
  }
  const an = Number(m[1]);
  const moisNum = Number(m[2]);
  if (moisNum < 1 || moisNum > 12) {
    throw new Error(`Mois invalide : ${mois}`);
  }
  return { an, mois: moisNum };
}

export function ajouteMoisAuMois(mois: MoisISO, n: number): MoisISO {
  const { an, mois: m } = parseMois(mois);
  const { an: an2, mois: m2 } = ajouterMois(an, m, n);
  return `${String(an2).padStart(4, '0')}-${String(m2).padStart(2, '0')}`;
}

/** Date civile locale du jour (jamais d'UTC). */
export function aujourdhui(maintenant: Date = new Date()): DateISO {
  return dateISO(maintenant.getFullYear(), maintenant.getMonth() + 1, maintenant.getDate());
}
