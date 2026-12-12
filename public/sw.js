/**
 * Service worker BudgetPerso — écrit à la main, sans dépendance.
 * Stratégie :
 *  - install : pré-cache de l'app shell (page, manifest, icônes) ;
 *  - fetch (GET, même origine) : navigation en réseau d'abord (mises à jour
 *    immédiates, repli cache puis hors ligne) ; ressources statiques en
 *    cache-first avec mise en cache à la volée (fichiers hashés inclus) ;
 *    `version.json` (et requêtes « no-store ») JAMAIS mis en cache : la
 *    comparaison de version doit toujours interroger le réseau ;
 *  - navigation hors ligne non cachée : repli sur l'app shell, sinon message ;
 *  - activation : purge des anciens caches + reprise des clients.
 */

const VERSION = 'budgetperso-v2';
const CACHES_ANCIENS = []; // ex. : ['budgetperso-v0'] lors d'une prochaine version.

const APP_SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(VERSION)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((cles) =>
        Promise.all(
          cles
            .filter((cle) => cle !== VERSION && !CACHES_ANCIENS.includes(cle))
            .map((cle) => caches.delete(cle)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

/** Réponse de repli quand rien n'est en cache et que le réseau est absent. */
function reponseHorsLigne() {
  return new Response(
    '<!doctype html><html lang="fr"><head><meta charset="utf-8">' +
      '<meta name="viewport" content="width=device-width, initial-scale=1.0">' +
      '<title>BudgetPerso — hors ligne</title>' +
      '<style>body{margin:0;display:flex;min-height:100vh;align-items:center;' +
      'justify-content:center;background:#f8fafc;color:#0f172a;' +
      'font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;text-align:center}' +
      'main{padding:24px}h1{font-size:1.25rem}p{color:#64748b;font-size:0.95rem}</style>' +
      '</head><body><main><h1>Vous êtes hors ligne</h1>' +
      '<p>Cette page n’est pas encore en cache. Reconnectez-vous une première fois, ' +
      'puis BudgetPerso fonctionnera aussi hors ligne.</p></main></body></html>',
    { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
  );
}

self.addEventListener('fetch', (event) => {
  const requete = event.request;
  if (requete.method !== 'GET') return;

  const url = new URL(requete.url);
  if (url.origin !== self.location.origin) return; // aucune ressource tierce.

  // Navigation : réseau d'abord pour servir la dernière version sans délai,
  // repli sur l'app shell en cache (SPA HashRouter), puis page hors ligne.
  if (requete.mode === 'navigate') {
    event.respondWith(
      fetch(requete)
        .then((reponse) => {
          const copie = reponse.clone();
          caches.open(VERSION).then((c) => c.put('./index.html', copie));
          return reponse;
        })
        .catch(() =>
          caches.match('./index.html').then((cache) => {
            if (cache !== undefined) return cache;
            return reponseHorsLigne();
          }),
        ),
    );
    return;
  }

  // version.json (source de vérité des mises à jour) et requêtes « no-store » :
  // jamais mis en cache, toujours le réseau direct. Échec réseau laissé tel
  // quel : la page traduit l'échec du fetch en message « hors ligne »/« échec ».
  if (url.pathname.endsWith('/version.json') || requete.cache === 'no-store') {
    event.respondWith(fetch(requete));
    return;
  }

  // Ressources statiques : cache-first, complété à la volée.
  event.respondWith(
    caches.match(requete).then((cache) => {
      if (cache !== undefined) return cache;
      return fetch(requete)
        .then((reponse) => {
          if (reponse.ok && reponse.type === 'basic') {
            const copie = reponse.clone();
            caches.open(VERSION).then((c) => c.put(requete, copie));
          }
          return reponse;
        })
        .catch(() => reponseHorsLigne());
    }),
  );
});
