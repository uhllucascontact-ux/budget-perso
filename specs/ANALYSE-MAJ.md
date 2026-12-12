# Analyse fonctionnelle — Bouton « Vérifier les mises à jour »

Version : 1.1 — 2026-12-12 — mise à jour ciblée suite à la refonte du flux (livré en v0.2.1).
Document d'analyse (aucune modification de code).

Périmètre : flux de mise à jour de l'application, tel qu'implémenté dans
`src/miseAJour.ts` (lecture et comparaison de version), `src/pages/Parametres.tsx`
(`verifieMiseAJour()`), `src/version.ts` (version + date de build), `vite.config.ts`
(génération de `version.json`) et `public/sw.js` (exclusion de `version.json` du cache).

Références lues (non modifiées) : `CAHIER-DES-CHARGES.md`, `specs/MODELE-FINANCIER.md`.

> **Note de relecture** : la v1.0 de ce document décrivait l'ancien mécanisme (détection par
> service worker, `registration.update()`/`waiting`, délai 300 ms). Ce mécanisme a été **supprimé** ;
> la présente version décrit le flux par comparaison de `version.json`.

---

## 1. Rappel du comportement prévu et mécanisme actuel

> Si une nouvelle version est détectée, elle s'applique au rechargement de la page ;
> **le rechargement n'a lieu QUE sur demande de l'utilisateur.**

Le modèle financier (`MODELE-FINANCIER.md`) n'est **pas** concerné : la mise à jour ne touche ni
aux soldes, ni aux opérations, ni aux règles de calcul. Elle ne modifie que les **fichiers de
l'application** servis par le réseau.

### 1.1 Mécanisme (v0.2.1)

- À chaque build, le plugin Vite `fichierVersion()` émet `dist/version.json` :
  `{ "version": "<pkg.version>", "date_build": "<ISO UTC>" }`.
- Le bouton **« Vérifier les mises à jour »** fetch `./version.json?t=<timestamp>` avec
  `cache: 'no-store'` ; `sw.js` exclut `version.json` (et toute requête `no-store`) du cache
  runtime → la lecture interroge toujours le réseau.
- La version publiée est **comparée** à `VERSION_APPLI` (version du bundle installé, lue dans
  `package.json`) : c'est une **comparaison d'égalité de chaîne**, pas une comparaison d'ordre.
- Résultat :
  - identique → « Vous êtes à jour. » ;
  - différent → « Mise à jour trouvée — application au frais… » puis `window.location.reload()`
    après ~800 ms (la navigation « réseau d'abord » du SW ramène le nouveau shell) ;
  - lecture en échec → « hors ligne » (si `navigator.onLine === false`) ou « échec » (sinon).

### 1.2 Chaîne d'état (`src/miseAJour.ts`)

| État | Déclencheur | Message rendu | Accessible ? |
| --- | --- | --- | --- |
| `a-jour` | versions identiques | « Vous êtes à jour. » (info) | oui |
| `nouvelle-version` | versions **différentes** (valides) | « Mise à jour trouvée — application au frais… » (succès) + rechargement | oui |
| `hors-ligne` | lecture impossible **et** hors ligne | « … vous êtes hors ligne … » (erreur) | oui |
| `echec` | lecture impossible **et** en ligne (réseau, HTTP, JSON, champ absent/invalide) | « Impossible de vérifier les mises à jour pour le moment… » (erreur) | oui |
| `indisponible` | — | « Mise à jour automatique indisponible dans ce navigateur… » (erreur) | **non** (aucun chemin ne le retourne — état mort conservé) |

---

## 2. Cas limites

| # | Cas limite | Comportement constaté (lecture du code) | Gravité |
| --- | --- | --- | --- |
| C1 | **Hors ligne** | `fetch` de `version.json` rejette → `echec=true` ; `navigator.onLine=false` → `hors-ligne`. Aucun rechargement. | Faible |
| C2 | **Contexte non sécurisé (http:// non-localhost)** | La vérification **fonctionne quand même** : le fetch de `version.json` ne dépend pas du service worker. Seul le mode hors-ligne de l'app (SW) manque. `indisponible` n'est plus déclenché. | Aucun problème |
| C3 | **Navigateur sans service worker / app non installée** | Idem C2 : la comparaison de version n'utilise plus le SW. La vérification est désormais indépendante de l'installation PWA. | Aucun problème |
| C4 | **Onglets multiples** | Chaque onglet est indépendant : `version.json` étant exclu du cache et le SW inchangé entre versions, un rechargement n'affecte **que l'onglet qui a cliqué** (plus de `claim()` déclenché par une mise à jour). Données partagées (IndexedDB) intactes. | Aucun problème |
| C5 | **`version.json` absent** (404, déploiement partiel) | `reponse.ok === false` → `echec=true` → `echec` (en ligne) / `hors-ligne`. Aucun rechargement. | Faible |
| C6 | **`version.json` illisible ou incomplet** (JSON invalide, champ `version` absent/vide, format non conforme) | `parseVersionPubliee` → `null` ou `compareVersion` → `absent`/`invalide` → `echec` (en ligne) / `hors-ligne`. Aucun rechargement. | Faible |
| C7 | **CDN/proxy en retard** (sert un `version.json` ancien malgré `no-store` + `?t=`) | Version publiée = version installée → faux « à jour » (**faux négatif**). L'utilisateur reste sur l'ancienne version sans le savoir. | Moyenne |
| C8 | **Version publiée inférieure (rollback)** | `compareVersion` ne fait **pas** de comparaison d'ordre : « différent » → `nouvelle-version` → toast « application au frais » + rechargement vers la version **antérieure**. | Moyenne |
| C9 | **Déploiement désynchronisé** (`index.html` et `version.json` publiés à des instants proches) | Fenêtre où `version.json` ne correspond pas encore au nouveau shell → faux « à jour » ou rechargement prématuré. Transitoire. | Faible |
| C10 | **Double clic / clics répétés** | Gardé : le bouton est `disabled` pendant `verifEnCours` (`chargement`). Un seul appel à la fois. | Aucun problème |
| C11 | **Rechargement pendant une saisie en cours** | `reload()` après 800 ms perd les saisies **non enregistrées** d'un formulaire ouvert. Aucune donnée persistée perdue. | Faible (UX) |
| C12 | **`navigator.onLine` peu fiable** | `onLine` reflète l'interface réseau, pas la portée réelle : un échec réseau en « ligne » est classé `echec`, un échec en « hors ligne » peut être classé `hors-ligne` à tort. | Faible |

---

## 3. Cohérence des données — aucun risque de perte

**Conclusion : la mise à jour ne peut pas altérer les données locales (soldes, opérations,
échéances, épargne, corbeille).** Preuves :

1. **IndexedDB est disjoint du flux de version.** La comparaison ne lit que `version.json` ; elle
   n'écrit nulle part. L'`activate` du SW ne supprime que des entrées **CacheStorage**.
2. **`window.location.reload()` est un rechargement de page standard.** IndexedDB (via `idb`) et
   `localStorage` survivent ; ils ne sont vidés que par une action explicite de l'utilisateur.
3. **Aucun chemin du flux n'écrit dans la base.** `verifieMiseAJour()` ne manipule que `fetch` et
   l'état React ; aucune fonction de `db/` n'est appelée.
4. **Les soldes sont calculés, jamais stockés en dur** (décision D4 du modèle financier). Un
   rechargement recalcule tout à l'identique.
5. La seule « perte » possible est **l'état non enregistré d'un formulaire en cours** (C11), qui
   n'est pas une donnée persistée.

---

## 4. Idempotence et réversibilité du point de vue utilisateur

- **Idempotence** : chaque clic refait un `fetch` indépendant de `version.json`. À version
  identique, rien ne change → « Vous êtes à jour. » Répéter l'action ne corrompt rien.
- **Réversibilité** : la mise à jour n'écrit jamais dans les données. Le pire scénario est « rien
  ne se passe » ou « la page recharge », jamais « les données ont bougé ». Si la vérification
  échoue, l'utilisateur peut réessayer ; l'état précédent est intégralement conservé.
- **« Et si ça ne marche pas ? »** :
  - Échec de lecture → message `echec`/`hors-ligne` et un **réessai** est possible immédiatement.
  - Rechargement manuel (F5) : la navigation « réseau d'abord » du SW sert la dernière version.
  - Le paramètre anti-cache `?t=` garantit qu'un réessai interroge bien le réseau (hors cache CDN).

---

## 5. Risques identifiés (avec gravité)

Risques de la v1.0 — statut après refonte :

| Ancien risque | Statut | Explication |
| --- | --- | --- |
| R1 — course `controllerchange` → rechargement non déterministe | **Résolu** | La détection n'utilise plus le SW ; le rechargement est explicite (`setTimeout(800)`). |
| R2 — `skipWaiting()` incompatible avec « rechargement sur demande » | **Résolu** | Le SW est identique entre versions ; la détection n'en dépend plus. (`skipWaiting` demeure dans `sw.js`, sans effet sur ce flux.) |
| R3 — conflation hors-ligne / indisponible / serveur injoignable | **Amélioré** | État `echec` distinct pour l'échec en ligne. Mais `indisponible` est devenu **mort** et la distinction `echec`/`hors-ligne` repose toujours sur `navigator.onLine` (R8). |
| R4 — déclencheur non gardé contre le double clic | **Résolu** | Bouton `disabled` pendant `verifEnCours`. |
| R5 — fonctionnalité non câblée | **Résolu** | Bouton présent dans la carte « Application ». |
| R6 — version non affichée | **Résolu** | « Version installée : {VERSION_APPLI} · construite le {date} ». |
| R7 — première installation signalée de façon ambiguë | **Obsolète** | Plus de détection par SW. |
| R8 — `navigator.onLine` peu fiable | **Toujours valable** | C12. |

Nouveaux risques introduits par le flux `version.json` :

| # | Risque | Gravité | Explication |
| --- | --- | --- | --- |
| R9 | **Comparaison non directionnelle** | Moyenne | `different` ⇒ « nouvelle-version » même si la version publiée est **plus ancienne** (rollback, C8). Message « application au frais » trompeur et rechargement vers une version antérieure. |
| R10 | **CDN/proxy en retard** | Moyenne | `no-store` + `?t=` contournent le cache navigateur/SW mais pas forcément un cache CDN : faux « à jour » (C7). |
| R11 | **Fenêtre de déploiement** | Faible | `index.html` et `version.json` publiés à des instants proches → faux « à jour » ou rechargement prématuré (C9). Transitoire. |
| R12 | **Rechargement pendant une saisie en cours** | Faible | `reload()` après 800 ms perd les saisies non enregistrées (C11). Pas de perte de données persistées. |

---

## 6. Scénarios de test fonctionnels

Chaque scénario : **Donnée** / **Action** / **Résultat attendu**.
Couverture : `a-jour` (S1), `nouvelle-version` (S2, S7), `hors-ligne` (S3, S5, S6),
`echec` (S4, S5, S6). `indisponible` n'est **plus retourné** par aucun chemin : aucun scénario
exécutable ne le déclenche (état mort — voir note §1.2).

| # | Donnée | Action | Résultat attendu |
| --- | --- | --- | --- |
| S1 | App installée (v0.2.1), `version.json` publié à **0.2.1** (identique). État `a-jour`. | Cliquer « Vérifier les mises à jour ». | Toast info « Vous êtes à jour. ». **Aucun** rechargement. Données inchangées. |
| S2 | **Ancienne version installée** (v0.2.0), `version.json` publié à **0.2.1**. État `nouvelle-version` (cas utilisateur réel). | Cliquer « Vérifier les mises à jour ». | Toast « Mise à jour trouvée — application au frais… », puis **rechargement après ~800 ms** ; le nouveau shell s'affiche. **Après rechargement : mêmes soldes et opérations.** |
| S3 | En ligne coupée (`navigator.onLine=false`) ; `fetch` de `version.json` échoue. État `hors-ligne`. | Cliquer « Vérifier les mises à jour ». | Toast erreur « … vous êtes hors ligne … ». Pas de rechargement. Données intactes. |
| S4 | En ligne, mais `fetch` de `version.json` échoue (serveur injoignable). État `echec`. | Cliquer « Vérifier les mises à jour ». | Toast erreur « Impossible de vérifier les mises à jour pour le moment… ». Pas de rechargement. Données intactes. |
| S5 | `version.json` **absent** (404 — déploiement partiel). | Cliquer « Vérifier les mises à jour ». | En ligne : `echec` ; hors ligne : `hors-ligne`. Pas de rechargement. |
| S6 | `version.json` **illisible/incomplet** (JSON invalide, ou champ `version` absent, ou format non conforme ex. `"abc"`). | Cliquer « Vérifier les mises à jour ». | En ligne : `echec` ; hors ligne : `hors-ligne`. Pas de rechargement. |
| S7 | **Rollback** : installée v0.2.1, `version.json` publié à **0.2.0**. État `nouvelle-version` (comparaison non directionnelle). | Cliquer « Vérifier les mises à jour ». | Toast « Mise à jour trouvée » + rechargement vers la version **antérieure** 0.2.0. (Comportement à questionner — R9.) |
| S8 | **CDN en retard** : `version.json` servi par le CDN encore à 0.2.0 alors que la version installée est 0.2.1 (et que 0.2.2 vient d'être publiée). | Cliquer « Vérifier les mises à jour ». | Toast « Vous êtes à jour. » (faux négatif). Aucun rechargement. Un réessai après purge CDN détecterait 0.2.2. |
| S9 | État `a-jour`, réseau normal. | **Double-cliquer** rapidement « Vérifier les mises à jour ». | **Un seul** appel (`chargement` désactive le bouton pendant `verifEnCours`) ; un seul toast ; aucun rechargement en double. |
| S10 | **Deux onglets ouverts** (même app). Nouvelle version publiée. | Cliquer « Vérifier » dans **un seul** onglet. | Seul cet onglet recharge sur la nouvelle version ; l'autre onglet reste sur l'ancienne UI jusqu'à sa propre action. Données partagées intactes. |
| S11 | Données réelles présentes (soldes, opérations, échéances, épargne). Nouvelle version publiée. | Déclencher la mise à jour **avec rechargement**. | **Après rechargement : IndexedDB inchangée** — mêmes soldes/opérations/échéances/épargne (vérifiable par export JSON avant/après identique). Seule la version change. |
| S12 | Échec réseau **ponctuel** (`fetch` rejette), puis rétablissement. État `echec`/`hors-ligne` puis `a-jour`/`nouvelle-version`. | Cliquer (échec → toast erreur), se reconnecter, **cliquer à nouveau**. | La seconde tentative aboutit correctement. Aucune donnée altérée entre les deux tentatives (réversibilité). |

---

## 7. Recommandations de garde-fous (priorisées)

1. **[R9 — Moyenne] Comparer l'ordre des versions** (comparaison sémantique majeure/mineure/patch)
   au lieu de la simple inégalité de chaîne, pour ne déclencher `nouvelle-version` que si la version
   publiée est **strictement supérieure** ; signaler un rollback différemment (ou « à jour »).
2. **[R10 — Moyenne] Durcir l'anti-cache côté CDN** : vérifier que la plateforme d'hébergement
   (GitHub Pages) ne met pas `version.json` en cache d'origine (en-têtes `Cache-Control: no-store`
   sur l'asset, ou `?t=`/empreinte déjà en place côté build).
3. **[R3/R8 — Faible] Fiabiliser hors-ligne vs échec** : ne pas se fier uniquement à
   `navigator.onLine` (tenter le fetch et classifier sur la nature de l'erreur) ; retirer l'état
   mort `indisponible` (ou le réserver à un vrai cas « navigateur sans fetch »).
4. **[Tests] Couvrir les fonctions pures** `compareVersion`, `parseVersionPubliee`,
   `resoutEtatMiseAJour`, `messageEtatMiseAJour` (déjà isolées) : cas identique / différent /
   absent / invalide / rollback, et `chargeVersionPubliee` avec un `fetcher` mocké (ok, 404, JSON
   invalide, rejet réseau).

---

## 8. Notes de validation

- Chaque état **accessible** de `src/miseAJour.ts` est couvert : `a-jour` (S1, S8, S9),
  `nouvelle-version` (S2, S7), `hors-ligne` (S3, S5, S6), `echec` (S4, S5, S6).
  `indisponible` n'est plus atteignable (aucun chemin) : signalé §1.2 et §6.
- Le cas « aucune perte de données au rechargement » est explicitement traité (§3 et S11).
- Les scénarios sont exécutables sans ambiguïté (donnée/action/résultat).
- Aucune règle du modèle financier n'est modifiée ni impactée.
