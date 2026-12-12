# Journal — BudgetPerso

## 2026-12-11

- Création du projet `BudgetPerso/` (neuf, sans héritage d'ancien projet).
- Exploration environnement : Node 26.13, npm 11.20, Python 3.13, git 2.56 ; `gh` CLI absent ;
  pas de dépôt Git local ni de credentials GitHub trouvés sur la machine.
- Cahier des charges rédigé et validé (persistance Supabase).
- Lancement en parallèle : modèle financier (game-designer) et charte UI/UX (ui-ux-designer).
- Livraison des deux specs : `specs/MODELE-FINANCIER.md` (11 entités, algorithme de récurrence,
  9 formules du tableau de bord avec exemple chiffré, 11 cas limites, 10 critères de test) et
  `design/SPEC-UI.md` (charte clair/sombre, ~15 composants, 10 écrans, responsive 360→1920).
  Vérifiées et validées par l'Orchestrator.
- Discussion confidentialité : l'utilisateur choisit le mode « données locales uniquement ».
  Supabase retiré de l'architecture ; persistance en IndexedDB + export/import manuel.
  Cahier des charges et décisions mis à jour.
- Lancement du senior-developer sur le socle : scaffold, couche de données locale, moteur de
  calcul avec tests.
- Socle : le moteur de calcul complet est écrit (dates, récurrence, dashboard, crédits, prévisions,
  intégrité, export/import) + scaffold. Arrêt sur limite d'étapes avant tests/IndexedDB/UI.
- Corrections de spec tranchées par l'Orchestrator : règle du solde `>=` (§3.1), mensualité crédit
  215,62 € / CRD₁ 11 814,38 € (§5.3, §8.7 — valeur exacte 215,624287…), §8.9 N/A. Choix techniques
  validés.
- Socle suite : IndexedDB + repositories + 88 tests Vitest écrits ; typecheck vert ; 81/88 tests
  verts (§8.5, §8.6, §8.10 vérifiés). Relance pour les 7 correctifs de tests et le build final.
- **Socle terminé : 88/88 tests verts, typecheck 0 erreur.** Build bloqué uniquement par l'absence
  de `src/main.tsx` (UI exclue de la mission, bootstrap décidé en tête de la mission UI).
  npm audit : 5 vulnérabilités dev-only documentées ; react-router-dom → v7 autorisé ; vitest 5
  différé en montée dédiée.
- Lancement de la mission UI A : bootstrap, design system, layout, thème, premier lancement,
  tableau de bord réel, paramètres export/import.
- UI A (mi-parcours) : design system complet écrit (17 composants, thème clair/sombre, contexte de
  données), react-router-dom 7 installée. Arrêt sur limite d'étapes avant layout/pages/bootstrap.
  Décisions UI confirmées par l'Orchestrator (« Reste à payer » = charges + crédits restants,
  bloc « Données locales », bouton d'ajout provisoire). Relance pour finir l'assemblage.
- **UI A TERMINÉE et vérifiée** : build vert, 88/88 tests, rendus 360/1280px contrôlés par
  captures (thèmes sombre et clair), valeurs dashboard conformes aux formules §3. Bug de la
  bascule de thème corrigé et vérifié par l'Orchestrator (theme.tsx : `basculeTheme` se base
  désormais sur le thème effectivement affiché, pas sur le mode stocké). Serveur de test arrêté.
- Lancement UI B : écrans Revenus et Dépenses (CRUD, formulaires, CategorySelect, filtres).
- UI B (code-complet) : CategorySelect complet, formulaires Revenu/Dépense branchés aux
  repositories, écrans listes avec recherche/filtres/tris/groupement, feuille « + Ajouter »
  opérationnelle, restaurations pour l'annulation de suppression, bug MontantInput corrigé.
  98/98 tests, build vert. Vérification de parcours CDP restante (bug du script de test, pas de
  l'app). Décisions Orchestrateur : description facultative ajoutée au schéma Revenu (demandée
  par le CDC), feuille « + Ajouter » limitée à Revenu/Dépense jusqu'à la mission C.
- **UI B TERMINÉE et vérifiée** : champ `note` ajouté aux revenus (migration schema v2,
  rétrocompatibilité d'import testée), 101/101 tests, build vert. Parcours CDP **13/13** :
  création → persistance → modification → statut → suppression confirmée → Annuler/restauration
  → revenu récurrent (13 échéances matérialisées) → dashboard cohérent. Faux négatif du contrôle
  de suppression diagnostiqué et corrigé par l'Orchestrator (le toast contient le libellé ; la
  suppression est prouvée par le comptage de la table `depenses` = 0). Rendus 360/1280 relus et
  validés. Serveur de test arrêté.
- Lancement UI C1 : écrans Charges fixes & abonnements et Crédits (omission détectée dans le plan
  de missions et corrigée : l'écran Charges n'était planifié nulle part).
- **UI C1 TERMINÉE et vérifiée** : formulaires Charge/Crédit (fréquences, moyen de paiement, date
  de fin, §7.8/§6.3/§7.3 respectées), écrans /charges et /credits, feuille « + Ajouter » à 4
  entrées. Parcours CDP **16/16** dont preuves en base : échéances matérialisées (13 charge,
  48 crédit), `depenses=0` après marquage payé (zéro double comptage), snapshot figé à l'édition,
  `crd_apres` correct. 109/109 tests (vérifiés par l'Orchestrator), build vert, rendus validés.
  « Duplication d'une charge » non implémentée (hors périmètre, retenue en limitation connue).
- Décision Orchestrateur : corriger `importeJSON` pour restituer `moyen_paiement` et `note` des
  charges (perte de données à la restauration) + test de rétrocompatibilité — intégré à la
  mission UI C2.
- Lancement UI C2 : écran Épargne & objectifs + correction export/import.
- **UI C2 TERMINÉE et vérifiée** : correction `importeJSON` (symétrie vérifiée sur les 11 tables,
  rétrocompatibilité testée), écran /epargne complet (objectifs, ProgressBar, versements/retraits,
  historique, invariant D2 testé), feuille « + Ajouter » à 5 entrées. Parcours CDP **14/14**
  vérifié par l'Orchestrator (dont D2 : S inchangé, E et D impactés ; aller-retour de sauvegarde
  avec moyen de paiement/note restitués). 115/115 tests (vérifiés), build vert.
- Faux contrôles de test corrigés par l'Orchestrator (collision « 50,00 » ⊂ « 250,00 ») :
  contrôles de suppression/restauration désormais prouvés par comptage en base.
- Lancement UI C3 : calendrier financier + statistiques (derniers écrans).
- **UI C3 TERMINÉE et vérifiée** : /calendrier (grille multi-types, jours à forte charge §4.3,
  détail du jour, prochaines échéances) et /stats (barres prévu/payé, donut annuel, courbes solde
  et épargne, totaux annuels, variations mensuelles). 128/128 tests (13 nouveaux unitaires),
  build vert. Parcours CDP **17/17** avec semis de 12 mois de données, totaux annuels exacts.
  Captures relues par l'Orchestrator : rendus conformes en 360/1280 px. Observation cosmétique
  reportée au polissage : titre « Statistiques » tronqué en mobile (largeur sélecteur d'année).
- Lancement de la mission finale : PWA, icônes (générées par l'Orchestrator), README, polissage.
- **MISSION FINALE TERMINÉE et vérifiée** : PWA (manifest FR, service worker maison sans
  dépendance avec page hors ligne, enregistrement en production uniquement), icônes (4 PNG
  générés par `tools/gen-icons.ps1` — service d'images IA indisponible, fallback script
  System.Drawing validé visuellement), README complet en français, titre /stats non tronqué
  (8/8 titres vérifiés à 360 px). 128/128 tests, build vert, `dist/` complet (manifest, SW,
  icônes). Hors ligne : app shell pré-caché, assets hashés mis en cache à la volée (documenté).
- Reste : publication GitHub Pages (workflow + dépôt + intervention utilisateur pour
  l'authentification), recette finale sur appareil réel, rapport de tests final.
- Prépa publication : workflow `.github/workflows/deploy.yml` (build + tests + Pages),
  `.gitignore`, métadonnées, README section Publication, validation du build de production
  (`npm run preview`, 8/8 titres OK).
- **PUBLICATION RÉUSSIE** : GitHub CLI v2.106.1 installé, authentification utilisateur
  (`uhllucascontact-ux`), dépôt public `budget-perso` créé, commit initial (102 fichiers),
  push `main`, Pages activé (`build_type: workflow`), workflow exécuté avec succès (build 21 s +
  deploy 11 s, tests exécutés sur CI). URL vérifiée en HTTP réel :
  https://uhllucascontact-ux.github.io/budget-perso/ — **projet terminé**.
- **ÉVOLUTION DEMANDÉE PAR L'UTILISATEUR** (après usage réel) : onglet « Journal » listant toutes
  les opérations confondues (chronologique, filtres) avec actions de gestion : modifier, supprimer,
  et **annuler un paiement** (échéance charge/crédit → retour à « à payer », CRD et soldes
  recalculés). Motif : le paiement d'une mensualité de crédit est aujourd'hui irréversible depuis
  l'UI. Conception ui-ux-designer puis implémentation senior-developer, publication auto.
  **Extension demandée la même journée** : section « Supprimé » du Journal — toute opération
  supprimée (y compris un crédit) reste restaurable (Restaurer / Supprimer définitivement),
  avec l'historique des suppressions. Décision : corbeille par instantanés (snapshots), la
  restauration est l'inverse exact des règles §6.3, vérifiée par tests.
- **JOURNAL + CORBEILLE LIVRÉS ET VÉRIFIÉS** : écran `/journal` (onglets Opérations/Supprimé,
  filtres, matrice d'actions, annulation de paiement avec « Rétablir », restauration depuis la
  corbeille, suppression définitive), corbeille persistée (`suppressions`, snapshots §6.3),
  export/import incluant la corbeille, badges de statut corrigés, 6 formulaires sur le chemin
  snapshot. 153/153 tests (25 nouveaux). Parcours CDP **24/24** dont le cas utilisateur exact
  (payer une mensualité → Annuler le paiement → CRD recalculé en base → Rétablir) et les flux
  corbeille (aucun doublon prouvé). Captures relues par l'Orchestrator : conformes.
  Régression finale vérifiée par l'Orchestrator (tsc 0, build OK, 153/153).
- Publication du Journal + corbeille effectuée (push → CI → Pages, déploiement vérifié).
- Correctif service worker (retour utilisateur « l'app ne se met pas à jour ») : navigation en
  réseau d'abord + purge du cache (v2) — déploiement vérifié. Explication : l'app installée
  servait toujours sa copie locale ; les futures mises à jour s'appliquent dès l'ouverture.
- **NOUVEAU RETOUR UTILISATEUR — ergonomie du statut payé/à payer** : marquer « payé » déduit le
  solde (règle juste) mais surprend l'utilisateur en cas d'erreur. Décisions : (1) confirmation
  avant tout changement de statut avec impact chiffré sur le solde (« passera de X à Y € ») ;
  (2) toast « Rétablir » après ; (3) garde-fou anti double paiement (idempotence) + tests ;
  (4) vérifier qu'aucune échéance déjà payée n'est affichée « à payer » (rapport utilisateur à
  investiguer). Mission senior-developer en cours, puis publication auto.
- Retour visuel utilisateur (capture) : Journal fonctionnel sur mobile ; confusion possible entre
  échéances futures (dates 2027, projection 12 mois) et opérations effectuées — piste d'amélioration
  « regrouper prévu / effectué » à proposer si gênant.
- **SÉCURISATION STATUT LIVRÉE** : `appliqueStatutEcheance` idempotent (double paiement
  impossible — prouvé par tests), `impactStatut.ts` (simulation par le vrai moteur),
  `ConfirmImpact` « Votre solde passera de X € à Y € » branché sur /credits, /charges, Journal et
  les 4 formulaires, toast « Rétablir » partout (date d'origine conservée §6.2). Cas utilisateur
  §3.1 garanti et testé : un paiement antérieur à la date de référence n'est jamais re-déduit.
  160/160 tests, build vert. Publication + vérification CDP de fumée en parallèle.
- **Sécurisation validée en conditions réelles (CDP 8/8)** : ConfirmImpact affiché avant toute
  écriture (crédit, charges, dépense), annonce « après » strictement égale au KPI solde, double-clic
  = une seule déduction, « Rétablir » restaure intégralement. Publication effectuée. Aucun défaut
  applicatif (artefacts de script corrigés côté test).
- **NOUVEAU RETOUR UTILISATEUR — double déduction par datage** : enregistrer une charge déjà payée
  (datée la veille du setup) la faisait re-déduire alors que le solde saisi l'incluait déjà.
  Décision : règle §3.1 révisée en `>` strict (les opérations ≤ date de référence sont déjà dans
  `solde_initial`), exemple §3.10 re-daté au 31/12/2025 (valeurs inchangées), transparence UI
  (« déjà incluse dans votre solde »), date de paiement par défaut = date réelle de l'échéance.
  Mission senior-developer, puis publication auto.
- **RÈGLE DE DATAGE LIVRÉE** : `>` strict appliqué (moteur + courbe prévisions), fixture re-daté
  (valeurs du modèle inchangées : S=4365/A=4110/D=3960), ConfirmImpact affiche « Déjà incluse dans
  votre solde de référence » quand l'impact est nul pour raison de date, date de paiement par
  défaut = date d'échéance (plus jamais « aujourd'hui »), premier lancement clarifié. 162/162 tests
  (dont veille + jour même jamais re-déduits — le cas utilisateur exact), build vert. Publication
  + vérification CDP de fumée en parallèle.
- **Fumée CDP : défaut résiduel trouvé et corrigé** — les formulaires dépense/revenu initialisaient
  la date de paiement à « aujourd'hui » au lieu de la date de l'opération (faux « Déjà incluse »
  sur opération future). Fix : `src/formulaires/datation.ts` (défaut = date de l'opération,
  resynchronisation, saisie explicite prioritaire §3.1) + 5 tests. **Fumée 8/8** : « Déjà incluse »
  (charge/dépense ≤ date_reference, solde strictement inchangé), « passera de X à Y » cohérent
  KPI pour opération postérieure, `date_paiement` en base = date d'échéance. 167/167 tests, build
  vert. Publication finale.
- **REPRISE DE SESSION INTERROMPUE — mission « bouton de mise à jour »** : la session précédente
  avait buggué en laissant `src/miseAJour.ts`, `src/version.ts` et `verifieMiseAJour()` écrits
  mais non branchés (aucun bouton, aucun test, rien de commité). Équipe lancée en parallèle :
  spec UI (`design/SPEC-MAJ-UI.md`), analyse fonctionnelle (`specs/ANALYSE-MAJ.md` : 12 cas
  limites, 12 scénarios, preuve d'absence de perte de données au rechargement), implémentation.
  Décisions Orchestrator : le clic EST la demande de rechargement (pas de second clic) ;
  source unique de vérité pour la version (ligne « 0.1.0 » en dur retirée de « À propos ») ;
  correction du message d'échec en ligne (« indisponible » réservé à l'absence de service
  worker). Correctifs techniques imposés au SW : écouteur `controllerchange` armé AVANT
  `registration.update()` (rechargement déterministe), détection par `updatefound` (jamais
  `registration.waiting`, toujours nul avec `skipWaiting()`). Section « Application » dans
  Paramètres conforme à la spec (bouton secondaire + RefreshCw, aria-busy, pleine largeur
  < 640 px). **198/198 tests** (31 nouveaux), typecheck 0, build vert — vérifiés par
  l'Orchestrator (diff relu, tests et build exécutés de façon indépendante).
- **FIX REVENUS RÉCURRENTS INVISIBLES** (retour utilisateur : « Salaire pas forcément affiché
  et non modifiable » dans /revenus) : cause racine — la liste Revenus filtrait sur
  `date_debut` avec période par défaut « Ce mois » ; un revenu récurrent créé dans un mois
  passé était hors du mois affiché (invisible et donc inatteignable), alors que le dashboard
  et le Journal lisaient ses échéances. Fix validé par l'utilisateur (« visible chaque mois
  actif ») : visibilité par couverture de la période (`recurrenceCouvrePeriode`), datation de
  la ligne par l'échéance réelle de la période (préférence au mois affiché, fallback
  `date_debut` documenté), total et groupement par jour cohérents, clic → formulaire du
  revenu parent pré-rempli (modification s'appliquant à toutes les échéances). Dépenses non
  concernées (modèle sans récurrence). +8 tests (206/206), typecheck 0, build vert —
  vérifiés par l'Orchestrator. Aucun changement du moteur financier.
- **CHAMP « 1RE MENSUALITÉ » DES CRÉDITS** (retour utilisateur : « le premier paiement du crédit
  est toujours fait à la date même et souvent la valeur diffère des prochaines échéances ») :
  date déjà gérée (`date_debut` = 1re mensualité, jour ancre) mais le moteur appliquait une
  mensualité constante à toutes les échéances → CRD divergent du contrat réel. Décision
  utilisateur : champ optionnel « Montant de la 1re mensualité (si différent) ». Règles
  tranchées par l'Orchestrator : dernière échéance = solde du CRD à 0 (prioritaire, y compris
  durée 1 où le montant est ignoré avec avertissement non bloquant — interprétation validée) ;
  null = modèle canonique strictement inchangé ; rétrocompatibilité export/import (absent →
  null), migration schéma v4. Implémentation en deux temps (limite d'étapes du premier passage,
  relance ciblée). 216/216 tests (10 nouveaux : amortissement avec 1re mensualité différente
  CRD₁ = 11 780 €, durée 1, cas canonique, symétrie export/import, validation ≤ 0), typecheck 0,
  build vert — vérifiés par l'Orchestrator. Limite connue documentée (1er montant > capital dû).
- **VERSION INCRÉMENTÉE + DATE DE BUILD** (retour utilisateur : « le numéro 0.1.0 ne change pas
  quand on fait les mises à jour ») : cause — la version affichée lit `package.json`, jamais
  incrémenté à chaque publication. Décision validée : date de build automatique + discipline
  d'incrémentation de version. Implémentation : `define: { __DATE_BUILD__ }` dans vite.config.ts
  (constante figée au build, vérifiée dans le bundle — aucune horloge à l'exécution, donc date
  stable entre deux rechargements d'une version installée), `formateDateBuild()` en français
  (UTC figé, repli vide si indisponible), affichage « Version installée : 0.2.0 · construite le
  12/12/2026 » dans la section Application de Paramètres. `package.json` → 0.2.0 (marque le lot
  de fonctionnalités 0.1.x → 0.2.0). 222/222 tests (6 nouveaux), typecheck 0, build vert —
  vérifiés par l'Orchestrator. Comportement connu : en `npm run dev`, la date est celle du
  démarrage du serveur de dev (sans impact production).
- **FIX DÉTECTION DE MISE À JOUR (0.2.1)** (retour utilisateur : « Vérifier la mise à jour dit
  déjà à jour et ça ne change rien ») : cause racine — la vérification ne portait que sur le
  fichier `sw.js` (identique à chaque publication) et non sur le contenu de l'app ; faux
  « Vous êtes à jour » garanti dès lors que `sw.js` ne changeait pas. Décision validée :
  comparer la version publiée à la version installée. Implémentation : plugin Vite émettant
  `dist/version.json` ({version, date_build}) à chaque build ; `verifieMiseAJour()` réécrit
  (fetch `./version.json?t=<ts>` + `cache:'no-store'` — jamais servi par le cache SW ni le
  CDN, exclusion explicite dans `sw.js` préservant la navigation réseau d'abord) ;
  comparaison → différent : toast « application au frais… » puis rechargement réel ; identique :
  « Vous êtes à jour. » (message enfin vrai). Toute la logique SW de détection supprimée.
  230/230 tests (8 nouveaux, `miseAJour.test.ts` réécrit : comparaison, parsing, matrice
  18 combinaisons, fetch mocké), typecheck 0, build vert — vérifiés par l'Orchestrator
  (version.json et exclusion contrôlés dans `dist/`). Recette réelle à faire par l'utilisateur
  (0.2.0 → 0.2.1). Dérive de specs signalée (`design/SPEC-MAJ-UI.md`, `specs/ANALYSE-MAJ.md`
  décrivent l'ancien flux SW) : correction demandée à leurs auteurs.
