# Cahier des charges — BudgetPerso

Validé le 2026-12-11.

## Objectif

WebApp responsive de gestion de budget personnel, utilisable au quotidien sur PC et smartphone
(installable en PWA), avec persistance locale (données jamais transmises sur Internet), publiée
sur une adresse web permanente via GitHub (dépôt dédié + GitHub Actions → GitHub Pages).

**Décision du 2026-12-11 (révision) :** l'utilisateur a choisi le mode « données locales
uniquement » après discussion sur la confidentialité. Supabase est retiré. Les données vivent
dans la base locale du navigateur (IndexedDB) de chaque appareil ; la synchronisation entre
appareils se fait par export/import manuel de fichier de sauvegarde.

## Fonctionnalités

- **P0 — cœur** : tableau de bord (solde, revenus, dépenses, charges fixes, reste à payer,
  disponible après charges, épargne, prochaines échéances) ; revenus (CRUD, catégories,
  récurrences) ; dépenses (CRUD, catégories personnalisables, recherche, filtres
  période/catégorie, historique) ; charges fixes & abonnements (CRUD, statut payé/à payer,
  fréquences hebdo / mensuelle / trimestrielle / semestrielle / annuelle / personnalisée, prise en
  compte automatique dans les prévisions sans double comptage) ; crédits (capital restant dû,
  mensualités, évolution) ; calendrier financier (vue mensuelle + prochaines échéances) ; calculs
  stricts prévu vs payé ; persistance locale sur chaque appareil ; export/import de sauvegarde
  (JSON/CSV) pour la synchronisation manuelle entre appareils.
- **P1 — analyse** : statistiques interactives (répartition par catégorie, évolution solde et
  épargne, comparaison inter-mensuelle, totaux annuels, prévisions) ; épargne et objectifs avec
  progression visuelle.
- **P2 — finition** : personnalisation du tableau de bord si valeur réelle, animations discrètes,
  mode hors ligne partiel.

## Technologies

- Frontend : React + TypeScript + Vite, Tailwind CSS, Recharts, PWA (manifest + service worker).
- Persistance : base locale navigateur (IndexedDB) — aucune donnée ne quitte l'appareil, sauf
  export manuel volontaire. Validation utilisateur : accord du 2026-12-11 (révision).
- Publication : dépôt GitHub dédié `budget-perso`, GitHub Actions → GitHub Pages, mise à jour par
  simple push.

## Contraintes

- Projet entièrement indépendant : aucun code ni structure repris d'un ancien projet.
- Interface en français, responsive mobile irréprochable, design moderne et professionnel.
- Jamais de confusion entre prévu et payé dans les soldes et statistiques.
- Export JSON/CSV pour sauvegarde et synchronisation manuelle. Aucune donnée transmise à un
  serveur ; l'application publiée ne contient que le code, jamais les données.
- Publication : ne jamais annoncer une mise en ligne sans déploiement réellement abouti.

## Risques

- Compte GitHub nécessitant une intervention utilisateur (guidée au moment opportun).
- Récurrences à fréquence personnalisée et double comptage : traités en priorité dans le modèle.
- Stockage local : risque de perte si le navigateur est vidé — mitigé par l'export de sauvegarde
  et un rappel régulier dans l'application ; pas de synchronisation automatique entre appareils.

## Répartition

1. Game-designer : modèle financier, règles de calcul, cohérence prévu/payé, récurrences.
2. UI/UX designer : charte, design system, écrans, responsive (en parallèle, périmètre disjoint).
3. Senior-developer : architecture, implémentation, tests, déploiement GitHub.
4. Orchestrator : coordination, intégration, vérifications, mémoire, communication.

## Critères de réussite

- Tous les boutons, formulaires, calculs, modifications/suppressions vérifiés.
- Calculs exacts et testés, notamment les récurrences et les soldes.
- Persistance prouvée sur deux appareils ; publication web fonctionnelle.
- App installable sur smartphone ; documentation minimale ; rapport de tests et limites connues.
