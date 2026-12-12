# Analyse fonctionnelle — Bouton « Vérifier les mises à jour »

Version : 1.0 — 2026-12-12 — document d'analyse (aucune modification de code).

Périmètre : flux de mise à jour de l'application installée, tel qu'implémenté dans
`src/miseAJour.ts` (résolution d'état), `src/pages/Parametres.tsx` (`verifieMiseAJour()`),
`src/main.tsx` (enregistrement du service worker) et `public/sw.js` (service worker).

Références lues (non modifiées) : `CAHIER-DES-CHARGES.md`, `specs/MODELE-FINANCIER.md`.

---

## 1. Rappel du comportement prévu

> Si une nouvelle version est détectée, elle s'applique au rechargement de la page ;
> **le rechargement n'a lieu QUE sur demande de l'utilisateur.**

Le modèle financier (`MODELE-FINANCIER.md`) n'est **pas** concerné par ce flux : la mise à jour
ne touche ni aux soldes, ni aux opérations, ni aux règles de calcul. Elle ne modifie que les
**fichiers de l'application** (HTML/JS/CSS/icônes) servis par le réseau et mis en cache.

### 1.1 Parcours utilisateur nominal

1. L'utilisateur ouvre l'application installée (ancienne version, contrôlée par un service worker).
2. Il va dans **Paramètres** et clique **« Vérifier les mises à jour »**.
3. L'application demande au service worker de vérifier (`registration.update()`).
4. Deux issues :
   - **Aucune nouvelle version** → message « Vous êtes à jour. »
   - **Nouvelle version trouvée** → message « Mise à jour trouvée », le nouveau service worker est
     installé, et la nouvelle version s'applique **au rechargement de la page** (jamais sans
     demande de l'utilisateur).

### 1.2 Chaîne d'état (`src/miseAJour.ts`)

| État | Déclencheur | Message rendu |
| --- | --- | --- |
| `a-jour` | SW disponible, pas de mise à jour | « Vous êtes à jour. » (info) |
| `nouvelle-version` | SW disponible + mise à jour détectée | « Mise à jour trouvée — application au frais… » (succès) |
| `hors-ligne` | échec de vérification **et** `navigator.onLine === false` | « Impossible de vérifier : vous êtes hors ligne… » (erreur) |
| `indisponible` | SW absent **ou** échec de vérification en ligne | « Mise à jour automatique indisponible dans ce navigateur… » (erreur) |

---

## 2. Cas limites

| # | Cas limite | Comportement constaté (lecture du code) | Gravité |
| --- | --- | --- | --- |
| C1 | **Hors ligne** | `registration.update()` rejette → `echec=true` ; `navigator.onLine=false` → état `hors-ligne`. Aucun rechargement. | Faible (comportement correct) |
| C2 | **Contexte non sécurisé (http:// non-localhost)** | `navigator.serviceWorker` est `undefined` → `getRegistration()` non appelé → état `indisponible`. Pas de crash. Message peu actionnable (« fermez puis rouvrez ») car la cause est structurelle. | Moyenne (message trompeur) |
| C3 | **Navigateur sans service worker** (vieux navigateur, mode privé Safari) | Identique C2 : `indisponible`. | Faible |
| C4 | **App non installée (simple onglet web HTTPS)** | Le service worker fonctionne aussi dans un onglet non installé : le flux se comporte comme en version installée (le SW n'exige pas l'installation PWA). Si contexte non sécurisé → C2. | Aucun problème |
| C5 | **Onglets multiples** | `skipWaiting()` + `clients.claim()` prennent le contrôle de **tous** les onglets. Seul l'onglet ayant cliqué pose un écouteur `controllerchange` → seul lui recharge. Les autres onglets gardent l'ancien JS jusqu'à leur prochaine navigation. Données partagées (IndexedDB) intactes. | Moyenne (cohérence inter-onglets implicite) |
| C6 | **Nouvelle version déjà en attente (`registration.waiting`)** | Branche prévue (`detectee = waiting !== null`) mais **inatteignable avec le `sw.js` actuel** : `skipWaiting()` fait sortir le worker de l'état `waiting` immédiatement. `waiting` est donc toujours `null`. | Haute (détection « waiting » morte) |
| C7 | **Échec de `registration.update()` en ligne** (serveur injoignable, DNS, portail captif) | `echec=true` + `enLigne=true` → état `indisponible`, avec le message « indisponible **dans ce navigateur** » : faux, la cause est réseau. | Moyenne (conflation des causes) |
| C8 | **Double clic / clics répétés** | `verifEnCours` est posé mais **jamais utilisé** pour désactiver le déclencheur. Deux appels concurrents → deux `updatefound`, deux `controllerchange` (once), deux toasts ; possible double rechargement. | Moyenne |
| C9 | **Rechargement alors qu'une saisie est en cours** | `controllerchange` → `window.location.reload()` perd les saisies **non enregistrées** d'un formulaire ouvert. Aucune donnée persistée perdue. | Faible (UX) |
| C10 | **Première installation (aucun contrôleur préexistant)** | La détection `statechange` exige `sw.controller !== null` ; à la première visite, `controller` est `null` → la nouvelle version n'est **pas** signalée (ou « à jour »). | Faible |
| C11 | **`navigator.onLine` peu fiable** | `onLine` reflète l'interface réseau, pas la portée réelle : un échec réseau en « ligne » est classé `indisponible` au lieu de `hors-ligne`. | Faible |
| C12 | **Bouton non câblé (défaut d'intégration)** | `verifieMiseAJour()` et `verifEnCours` existent mais **aucun bouton du JSX ne les appelle** ; `verifEnCours` est mort. `VERSION_APPLI` est importé mais non utilisé (le « À propos » affiche « version 0.1.0 » en dur). | Haute (fonctionnalité inaccessible) |

---

## 3. Cohérence des données — aucun risque de perte

**Conclusion : la mise à jour ne peut pas altérer les données locales (soldes, opérations,
échéances, épargne, corbeille).** Preuves :

1. **IndexedDB est disjoint du cache du service worker.** Le `activate` de `sw.js` ne supprime
   que des entrées **CacheStorage** (`caches.delete(cle)`). Il ne touche jamais à IndexedDB ni à
   `localStorage`.
2. **`window.location.reload()` est un rechargement de page standard.** IndexedDB (via `idb`) et
   `localStorage` survivent à un rechargement ; ils ne sont vidés que par une action explicite de
   l'utilisateur (nettoyage du navigateur) ou un effacement du site.
3. **Aucun chemin du flux n'écrit dans la base.** `verifieMiseAJour()` ne manipule que
   `navigator.serviceWorker` et `registration` ; il n'appelle aucune fonction de `db/`.
4. **Les soldes sont calculés, jamais stockés en dur** (décision D4 du modèle financier). Un
   rechargement recalcule tout à l'identique : aucune incohérence possible.
5. La seule « perte » possible est **l'état non enregistré d'un formulaire en cours de saisie**
   (C9), qui n'est pas une donnée persistée.

---

## 4. Idempotence et réversibilité du point de vue utilisateur

- **Idempotence** : chaque clic refait un `update()` indépendant. Sans changement sur le serveur,
  `update()` ne déclenche rien → « Vous êtes à jour. » Répéter l'action ne corrompt rien.
- **Réversibilité** : la mise à jour n'écrit jamais dans les données. Le pire scénario est « rien
  ne se passe » ou « la page recharge », jamais « les données ont bougé ». Si la vérification
  échoue, l'utilisateur peut réessayer plus tard ; l'état précédent est intégralement conservé.
- **« Et si ça ne marche pas ? »** : trois issues de repli existent déjà ou sont récupérables :
  - Rechargement manuel (F5) : avec la stratégie « réseau d'abord » du SW, un simple rechargement
    sert la dernière version, même si le rechargement automatique a échoué (course, cf. R1).
  - Le message `indisponible` invite à « fermer complètement puis rouvrir ».
  - Si le nouveau SW est déjà actif (grâce à `skipWaiting`), la prochaine navigation sert la
    nouvelle version sans action supplémentaire.

---

## 5. Risques identifiés (avec gravité)

| # | Risque | Gravité | Explication |
| --- | --- | --- | --- |
| R1 | **Course `controllerchange` → rechargement non déterministe** | **Haute** | `sw.js` fait `skipWaiting()` + `clients.claim()` : la nouvelle version s'active quasi immédiatement et `controllerchange` se déclenche **avant** que le code ne pose son écouteur (il est posé après `await update()` + `setTimeout(300)`). Résultat : le rechargement automatique est aléatoire ; l'utilisateur peut voir « Mise à jour trouvée » tout en restant sur l'ancienne UI. |
| R2 | **`skipWaiting()` incompatible avec « rechargement QUE sur demande »** | **Haute** | `skipWaiting()` force l'activation sans attendre l'utilisateur, et le navigateur vérifie aussi les mises à jour de lui-même (à chaque navigation / périodiquement). La mise à jour s'applique donc **aussi sans clic**, contredisant l'exigence. Il rend en outre `registration.waiting` mort (C6). |
| R3 | **Conflation « hors-ligne » / « indisponible » / « serveur injoignable »** | Moyenne | `echec` + `enLigne=true` → `indisponible` avec un message « indisponible dans ce navigateur », faux quand la cause est un serveur injoignable (C7). L'utilisateur est induit en erreur. |
| R4 | **Déclencheur non gardé contre le double clic** | Moyenne | `verifEnCours` inutilisé ; risque de listeners/toasts/rechargements dupliqués (C8). |
| R5 | **Fonctionnalité non câblée à l'interface** | **Haute** | Aucun bouton n'appelle `verifieMiseAJour()` ; la fonctionnalité n'est pas accessible dans l'état actuel du code (C12). |
| R6 | **Version non affichée** | Faible | L'utilisateur ne peut pas vérifier sa version courante ni la comparer à la nouvelle (C12). |
| R7 | **Première installation signalée de façon ambiguë** | Faible | La condition `sw.controller !== null` (C10) fait qu'une toute première installation n'est pas signalée comme « nouvelle version ». |
| R8 | **`navigator.onLine` peu fiable** | Faible | Classification hors-ligne/indisponible approximative (C11). |

---

## 6. Scénarios de test fonctionnels

Chaque scénario : **Donnée** (état initial) / **Action** / **Résultat attendu**.
Tous sont exécutables sans ambiguïté ; chaque état de `src/miseAJour.ts` est couvert.

| # | Donnée | Action | Résultat attendu |
| --- | --- | --- | --- |
| S1 | App installée, SW enregistré et contrôlant, **aucune** nouvelle version déployée. État `a-jour`. | Cliquer « Vérifier les mises à jour ». | Toast info « Vous êtes à jour. ». **Aucun** rechargement. Données (soldes, opérations) inchangées. |
| S2 | **Ancienne version installée** (SW contrôlant), **nouvelle version déployée** sur le serveur. État `nouvelle-version` (cas utilisateur réel). | Cliquer « Vérifier les mises à jour ». | Toast « Mise à jour trouvée ». Le nouveau SW est installé ; la nouvelle version s'applique **au rechargement** demandé/effectif. **Après rechargement : mêmes soldes et opérations** (aucune perte). |
| S3 | App installée, SW enregistré, **navigateur hors ligne** (`navigator.onLine=false`). État `hors-ligne`. | Cliquer « Vérifier les mises à jour ». | Toast erreur « … vous êtes hors ligne … ». Pas de rechargement. Données intactes. |
| S4 | App ouverte en **http:// non-localhost** (pas de `navigator.serviceWorker`). État `indisponible` (SW absent). | Cliquer « Vérifier les mises à jour ». | Toast erreur « Mise à jour automatique indisponible dans ce navigateur… ». Pas de rechargement ni d'erreur JS. Données intactes. |
| S5 | App installée, SW enregistré, **en ligne** mais `registration.update()` rejette (serveur injoignable). État `indisponible` (échec en ligne). | Cliquer « Vérifier les mises à jour ». | Toast erreur `indisponible` (message actuellement trompeur — cf. R3). Pas de rechargement. Données intactes. |
| S6 | Nouvelle version **déjà en attente** (`registration.waiting` non nul — cas théorique hors `skipWaiting`). État `nouvelle-version`. | Cliquer « Vérifier les mises à jour ». | Détection **immédiate** via `waiting !== null` → « Mise à jour trouvée » sans nouvel `update()`. (Avec le `sw.js` actuel, ce chemin est mort : `waiting` est toujours `null`, cf. C6.) |
| S7 | App installée, en ligne, aucune nouvelle version. État `a-jour`. | **Double-cliquer** rapidement « Vérifier les mises à jour ». | **Un seul** toast et **aucun** rechargement en double (idempotence). Nécessite la désactivation du bouton pendant `verifEnCours` (R4) ; sans garde-fou, deux toasts/listeners apparaissent. |
| S8 | **Deux onglets ouverts** sur la même app (ancienne version) ; nouvelle version déployée. | Cliquer « Vérifier » dans **un seul** onglet. | L'onglet actif peut recharger sur la nouvelle version ; l'autre onglet reste sur l'ancienne UI jusqu'à sa prochaine navigation. Données partagées (IndexedDB) intactes et cohérentes. |
| S9 | App **non installée** (simple onglet HTTPS), SW enregistré. État selon version. | Cliquer « Vérifier les mises à jour ». | Comportement **identique** au cas installé (le SW fonctionne sans installation PWA). Si contexte non sécurisé → S4 (`indisponible`). |
| S10 | Données réelles présentes (soldes, opérations, échéances, épargne). Nouvelle version déployée. | Déclencher la mise à jour **avec rechargement**. | **Après rechargement : IndexedDB inchangée** — mêmes soldes/opérations/échéances/épargne (vérifiable par export JSON avant/après identique). Seule la version de l'app change. (Garde l'exigence « aucune perte de données ».) |
| S11 | **Première visite**, SW en cours d'installation, `navigator.serviceWorker.controller === null`. | Cliquer « Vérifier les mises à jour ». | État `a-jour` (ou « à jour ») : la condition `controller !== null` empêche de signaler cette première installation comme « nouvelle version ». Aucun rechargement. |
| S12 | Échec réseau **ponctuel** (`update()` rejette), puis rétablissement. État `hors-ligne`/`indisponible` puis `a-jour`/`nouvelle-version`. | Cliquer (échec → toast erreur), se reconnecter, **cliquer à nouveau**. | La seconde tentative aboutit correctement. Aucune donnée altérée entre les deux tentatives (réversibilité). |

---

## 7. Recommandations de garde-fous (priorisées)

1. **[R1/R2 — Haute] Supprimer ou conditionner `skipWaiting()`.** Laisser le nouveau service
   worker atteindre `waiting`, puis ne l'activer que sur action explicite de l'utilisateur
   (`registration.waiting.postMessage({ type: 'SKIP_WAITING' })`), avant de recharger sur
   `controllerchange`. Ceci rend `registration.waiting` fiable (C6), empêche l'auto-activation
   silencieuse, et aligne le comportement sur « rechargement QUE sur demande ».
2. **[R1 — Haute] Poser l'écouteur `controllerchange` AVANT `update()`** (dès le clic), et
   supprimer le `setTimeout(300)` arbitraire au profit d'une détection `updatefound` →
   `statechange === 'installed'` + gestion de `waiting`.
3. **[R5 — Haute] Câbler le bouton** : rendre `verifieMiseAJour()` atteignable depuis Paramètres
   et utiliser `verifEnCours` pour désactiver le déclencheur pendant la vérification (R4).
4. **[R3 — Moyenne] Distinguer les causes d'échec** : introduire un état/message propre au
   « serveur injoignable en ligne » (ex. « Impossible de joindre le serveur de mise à jour ») à
   côté de `hors-ligne` (vraiment hors connexion) et `indisponible` (navigateur sans SW).
5. **[R6 — Faible] Afficher la version courante** (et idéalement la version cible) pour rassurer
   l'utilisateur ; remplacer la valeur « 0.1.0 » en dur par `VERSION_APPLI`.
6. **[Tests] Couvrir les fonctions pures** `resoutEtatMiseAJour` et `messageEtatMiseAJour` par des
   tests unitaires (elles sont déjà isolées du navigateur), et prévoir un harnais hors-navigateur
   (mock de `navigator.serviceWorker`) pour le pilote `verifieMiseAJour`.

---

## 8. Notes de validation

- Chaque état de `src/miseAJour.ts` est couvert : `a-jour` (S1, S7, S11), `nouvelle-version`
  (S2, S6), `hors-ligne` (S3, S12), `indisponible` (S4, S5).
- Le cas « aucune perte de données au rechargement » est explicitement traité (§3 et S10).
- Les scénarios sont exécutables sans ambiguïté (donnée/action/résultat).
- Aucune règle du modèle financier n'est modifiée ni impactée.
