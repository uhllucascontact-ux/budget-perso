# État du projet — BudgetPerso

Mis à jour : 2026-12-11

## Objectif

WebApp de gestion de budget personnel (React/TS + Supabase + GitHub Pages), voir
`CAHIER-DES-CHARGES.md`.

## Tâches terminées

- Exploration de l'environnement (Node 26, npm 11, git 2.56 ; `gh` CLI absent ; aucune session
  GitHub active).
- Cahier des charges rédigé et validé par l'utilisateur (2026-12-11, choix Supabase).
- Révision architecture : données locales uniquement (IndexedDB + export/import), Supabase retiré
  (décision utilisateur après discussion confidentialité).
- Modèle financier : `specs/MODELE-FINANCIER.md` — validé, corrections §3.1 (>=) et §5.3/§8.7
  (M = 215,62 €, CRD₁ = 11 814,38 €).
- Charte UI/UX : `design/SPEC-UI.md` — validée. Adaptation : pas d'écrans connexion/inscription
  → premier lancement avec saisie du solde initial.
- Socle technique TERMINÉ : moteur de calcul complet, base IndexedDB + repositories, 88 tests
  Vitest 88/88 verts, `tsc --noEmit` 0 erreur.
- UI A TERMINÉE : design system (19 composants), layout Sidebar/BottomNav, thème clair/sombre,
  premier lancement, tableau de bord réel (KPI §3, échéances, courbe prévisions, donut),
  paramètres (export JSON/CSV, import avec confirmation), 7 routes placeholder. Build vert ;
  rendus 360/1280px vérifiés par captures dans les deux thèmes. Bug bascule de thème corrigé et
  vérifié par l'Orchestrator.

## Tâches en cours

- UI C3 (senior-developer) : écran **Calendrier financier** (/calendrier §4.7) — vue mensuelle
  des échéances (salaires, prélèvements, crédits, dépenses prévues), jours à fortes charges
  (§4.3), liste des prochaines échéances — et écran **Statistiques** (/stats §4.8) — comparaison
  revenus/dépenses prévu/payé, répartition par catégorie, évolution solde et épargne, comparaison
  inter-mensuelle, totaux annuels, prévisions.

## Tâches en attente

- Mission finale : PWA (manifest + service worker + icônes), README, polissage, rapport de tests.
- Publication GitHub Pages (intervention utilisateur requise pour l'authentification GitHub).
- Limitations connues : « dupliquer une charge » non implémentée (hors périmètre) ;
  `npm audit` dev-only (vitest 3 → 5 en montée dédiée) ; chunk Recharts > 500 kB (à optimiser).

## Prochaines étapes

1. Vérifier la mission A (build + tests + rendu), puis enchaîner missions B et C.
2. Tests de résponsive et parcours complets sur les deux tailles d'écran.
3. Publication GitHub Pages + recette finale sur PC et téléphone.

## Problèmes connus

- `gh` CLI non installé et aucune connexion GitHub enregistrée : la publication nécessitera une
  authentification utilisateur.
- Le précédent projet WebApp GitHub de l'utilisateur n'a pas été retrouvé localement : le processus
  de publication reproduit est le principe standard (GitHub Actions → GitHub Pages).
- npm audit : 5 vulnérabilités dev-only (tinypool/@vitest/mocker via vitest 3, react-router 6).
  react-router-dom passe en v7 lors de la mission UI ; vitest 5 dans une montée dédiée ultérieure.
- Si `node_modules` est réinstallé à zéro : rejouer `node node_modules\esbuild\install.js`
  (postinstall npm bloqué par la politique de scripts), sinon vite/vitest ne démarrent pas.
- Le build `npm run build` ne passe pas avant la création de `src/main.tsx` (mission UI A).
