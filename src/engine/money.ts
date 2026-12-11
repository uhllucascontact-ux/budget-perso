/**
 * Arithmétique monétaire (§0.3) : montants DECIMAL(12,2), arrondi au plus
 * proche moitié supérieure ROUND(x, 2). Les sommes sont effectuées en centimes
 * entiers pour éviter toute dérive de flottants.
 */

export function round2(x: number): number {
  if (!Number.isFinite(x)) {
    throw new Error(`Montant invalide : ${x}`);
  }
  // Le +1e-9 compense la représentation binaire (ex. 1.005*100 = 100.4999…)
  // afin de respecter l'arrondi « moitié supérieure » décimal.
  const scaled = x * 100;
  const ajuste = scaled >= 0 ? scaled + 1e-9 : scaled - 1e-9;
  return Math.round(ajuste) / 100;
}

export function versCentimes(x: number): number {
  return Math.round(x * 100);
}

export function depuisCentimes(c: number): number {
  return c / 100;
}

/** Somme de montants 2 décimales, exacte (calcul en centimes). */
export function sommeMontants(valeurs: number[]): number {
  let total = 0;
  for (const v of valeurs) {
    if (!Number.isFinite(v)) {
      throw new Error(`Montant invalide : ${v}`);
    }
    total += versCentimes(v);
  }
  return depuisCentimes(total);
}

/** Vrai si la valeur est un montant exploitable (fini, ≥ ou > 0 selon `strict`). */
export function estMontantPositif(v: unknown, strict = true): v is number {
  return typeof v === 'number' && Number.isFinite(v) && (strict ? v > 0 : v >= 0);
}
