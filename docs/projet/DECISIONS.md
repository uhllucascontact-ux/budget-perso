# Décisions — BudgetPerso

## 2026-12-12 — règle de datage du solde (retour utilisateur)

- **Règle §3.1 révisée : `date_paiement > date_reference`** (strictement postérieur). Les opérations
  datées jusqu'à la date de référence (jour inclus) sont déjà incluses dans `solde_initial`
  (« solde affiché par la banque à cette date »). Motif : usage réel — l'utilisateur saisit son
  solde courant qui inclut déjà les paiements récents ; l'ancienne règle `>=` re-déduisait les
  opérations des jours ≤ date_reference enregistrées après coup (rapport utilisateur du 12/12).
  Conséquences : exemple §3.10 re-daté en `date_reference = 2025-12-31` (valeurs S/A/D inchangées),
  fixture `jeu310` à re-dater, tests du `>=` à inverser.
- **Transparence UI** : quand un changement de statut ne bouge pas le solde (opération ≤ date de
  référence), le ConfirmImpact l'annonce explicitement (« déjà incluse dans votre solde »).
- **Date de paiement par défaut** = date de l'échéance/l'opération réelle (jamais « aujourd'hui »
  par défaut) quand on marque payé.

## 2026-12-11 — évolution « Journal » (post-lancement)

- **Journal des opérations + corbeille** : écran `/journal` listant toutes les opérations
  (annulation de paiement, marquage à payer, suppression) avec section « Supprimé » restaurable
  (conservation illimitée). Conception : `design/SPEC-JOURNAL.md`.
- **Corbeille = table `suppressions`** (instantanés), incluse dans l'export JSON §6.4
  (rétrocompatible) ; restauration = inverse exact de §6.3 (échéances et paiements compris).
- **Arbitrages** : action « Ignorer » abandonnée (pas de demi-fonctionnalité) ; aucun
  « Supprimer » sur échéance payée (§6.3 : l'historique payé est conservé) ; correctif du
  badge de statut (`ignore`/`realise`) inclus ; prop `libelleAnnuler` sur ConfirmDialog validée.

## 2026-12-11 — corrections de spec et choix techniques

- **Solde réel §3.1 : règle `date_paiement >= date_reference`** (et non `>`). Un mouvement payé le
  jour même de la date de référence compte dans le solde ; `solde_initial` = solde à la veille.
  Motif : l'exemple chiffré §3.10 (S = 4 365 €) inclut le salaire du 01-01 ; la règle stricte `>`
  contredisait l'exemple.
- **Mensualité de crédit §5.3/§8.7 : valeurs corrigées** à M = 215,62 € et CRD₁ = 11 814,38 €
  (vérifié en arithmétique entière : 30/(1 − 1,0025⁻⁶⁰) = 215,624287… ; les valeurs 215,42/11 814,58
  de la spec initiale et 215,63/11 814,37 d'une première correction manuelle étaient fausses).
  La formule §5.1 fait foi.
- **§8.9 (isolation RLS) : N/A** en architecture locale sans compte, documenté dans la spec.
- **Choix techniques validés** (proposés par le senior-developer) : Tailwind 3.4 (config TS selon
  SPEC-UI §1.9), Recharts 3, HashRouter (compatible GitHub Pages sans 404 personnalisée), `idb`
  pour IndexedDB, Inter auto-hébergée via `@fontsource` (aucune dépendance réseau à l'exécution).

## 2026-12-11 — révision après discussion confidentialité

- **Persistance : stockage local navigateur uniquement (IndexedDB)**, Supabase abandonné.
  Décision de l'utilisateur après discussion sur les risques de données financières en ligne.
  Motif : aucune donnée ne quitte l'appareil ; synchronisation entre appareils par export/import
  manuel ; perte de la synchro automatique acceptée. Conséquences : pas d'authentification, pas
  de serveur ; le modèle financier (§1 de `specs/MODELE-FINANCIER.md`) est implémenté comme schéma
  IndexedDB versionné au lieu de SQL, la logique de calcul reste inchangée.

## 2026-12-11

- **Persistance : Supabase** (PostgreSQL hébergé + auth) — validé le matin du 2026-12-11 puis
  remplacé par le stockage local (voir révision ci-dessus, même date).
- **Publication : GitHub Pages via GitHub Actions**, dépôt dédié `budget-perso`. Motif : reproduire
  le principe de publication demandé (mise à jour par simple push), adresse web permanente,
  gratuit. Le précédent projet GitHub de l'utilisateur n'étant pas retrouvable localement, c'est le
  flux standard qui est appliqué.
- **Frontend : React + TypeScript + Vite + Tailwind CSS + Recharts**, PWA. Motif : écosystème
  mature, rendu soigné et responsive, maintenabilité.
- **Projet indépendant** : dossier `BudgetPerso/` isolé, mémoire dans `BudgetPerso/docs/projet/`,
  aucun fichier hérité d'un ancien projet.
- **Ordre de production** : modèle financier (game-designer) ∥ charte UI/UX (ui-ux-designer), puis
  implémentation (senior-developer). Écriture de `specs/` et `design/` par les spécialistes ; le
  code n'est écrit qu'après validation des specs par l'Orchestrator.
- **2026-12-12 — Détection de mise à jour : comparaison par égalité de version, la version
  publiée est la source de vérité.** Le bouton « Vérifier les mises à jour » compare
  `version.json` publié à la version installée ; TOUTE différence (y compris une version
  publiée plus ancienne en cas de rollback) déclenche le rechargement vers la version en
  production. Pas d'ordre sémantique : un rollback doit bien ramener les utilisateurs en
  arrière, et un ordre de version complexifie inutilement (0.10.0 vs 0.9.0). L'état
  `indisponible` de `miseAJour.ts` est conservé mais mort (aucun chemin ne le retourne) —
  gardé pour compatibilité des messages.
- **2026-12-12 — Vérifications post-modification : périmètre logique uniquement, pas de tests UI.**
  Arbitrage utilisateur après audit : les vérifications obligatoires sont les tests unitaires
  ciblés sur la modification (vraies fonctions de production), la suite complète de non-régression,
  le typecheck et le build. Aucun harnais de test d'interface (jsdom/testing-library/Playwright) ni
  script de fumette versionné ne sera ajouté pour l'instant ; la vérification de l'écran repose sur
  la recette manuelle de l'utilisateur après publication. Motif assumé : légèreté du projet et coût
  de maintenance jugé supérieur au bénéfice. Conséquence connue : un bug purement visuel (câblage
  d'un bouton, affichage) peut passer tous les checks — c'est le cas du bug « Salaire invisible »
  (198 tests verts pendant l'existence du bug). À réexaminer si les bugs d'interface se multiplient.
