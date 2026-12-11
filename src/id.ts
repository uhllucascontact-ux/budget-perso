/** Génération d'identifiants (UUID v4 quand disponible). */
export function genererId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  // Repli (navigateurs anciens/tests) : identifiant aléatoire suffisamment rare.
  return `id-${Math.random().toString(36).slice(2)}-${Date.now().toString(36)}`;
}
