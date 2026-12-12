# État du projet — BudgetPerso

Mis à jour : 2026-12-12 (fix détection de mise à jour — 0.2.1)

## Objectif

WebApp de gestion de budget personnel (React/TS + données locales + GitHub Pages), voir
`CAHIER-DES-CHARGES.md`. **LIVRÉE ET PUBLIÉE** : https://uhllucascontact-ux.github.io/budget-perso/
— dépôt : https://github.com/uhllucascontact-ux/budget-perso

## Tâches terminées

- Exploration environnement, cahier des charges validé, révision « données locales uniquement ».
- Modèle financier (`specs/MODELE-FINANCIER.md`) et charte UI (`design/SPEC-UI.md`) validés.
- Socle : moteur de calcul complet, base IndexedDB (11 stores), repositories, export/import
  symétrique (11 tables, rétrocompatible).
- UI A : design system, layout, thèmes, premier lancement, tableau de bord, paramètres.
- UI B : revenus et dépenses (CRUD, filtres, recherche, annulation de suppression).
- UI C1 : charges fixes/abonnements et crédits (règles §7.8/§6.3/§7.3, sans double comptage).
- UI C2 : épargne/objectifs (invariant D2), fix import `moyen_paiement`/`note`.
- UI C3 : calendrier financier (jours à forte charge §4.3) et statistiques.
- Mission finale : PWA (manifest + service worker + icônes `tools/gen-icons.ps1`), README,
  polissage responsive (8/8 titres non tronqués à 360 px).
- Publication : GitHub CLI installé, authentification utilisateur (compte `uhllucascontact-ux`),
  dépôt `budget-perso` public, workflow GitHub Actions (build + tests + déploiement Pages),
  Pages activé (`build_type: workflow`), **premier déploiement réussi et vérifié en HTTP réel**.

- **Mission « bouton de mise à jour »** (reprise d'une session interrompue) : section
  « Application » dans Paramètres (version installée via `VERSION_APPLI`, bouton
  « Vérifier les mises à jour »), logique `src/miseAJour.ts` (5 états dont `echec` distinct),
  rechargement fiable (écouteur `controllerchange` armé avant `update()`, détection sans
  `registration.waiting`), ligne version en dur de « À propos » retirée (source unique).
  Specs `design/SPEC-MAJ-UI.md` et `specs/ANALYSE-MAJ.md`. 198/198 tests, typecheck 0,
  build vert. En attente de publication (push).
- **Fix revenus récurrents invisibles** (retour utilisateur : « Salaire absent de /revenus,
  non modifiable ») : la liste Revenus filtrait sur `date_debut` — un revenu récurrent créé
  dans un mois passé était invisible (donc inatteignable), alors que ses échéances
  apparaissaient sur le dashboard/Journal. Correction : visibilité par couverture de période
  (`recurrenceCouvrePeriode`), datation par l'échéance réelle de la période
  (`dateEcheancePourPeriode`, fallback documenté `date_debut`), une ligne par revenu,
  modification ouvrant le formulaire du revenu parent. +8 tests (206/206), typecheck 0,
  build vert. Aucun changement du moteur financier. En attente de publication (push).
- **Champ « Montant de la 1re mensualité » des crédits** (retour utilisateur : le premier
  prélèvement a lieu le jour même et son montant diffère souvent des suivants) : champ
  optionnel `premiere_mensualite` (formulaire crédit + moteur `calculeAmortissement` +
  migration schéma v4 + export/import rétrocompatible). Règles tranchées : la dernière échéance
  solde toujours le CRD à 0 ; durée 1 → montant ignoré avec avertissement non bloquant ;
  null → modèle canonique strictement inchangé (215,62 € / CRD₁ 11 814,38 € testés). Date du
  1er prélèvement le jour même déjà gérée (`date_debut` = 1re mensualité). 216/216 tests
  (10 nouveaux), typecheck 0, build vert. En attente de publication (push).
- **Version incrémentée + date de build** (retour utilisateur : « le numéro 0.1.0 ne change
  jamais ») : `package.json` passé à **0.2.0** (décision : marque le lot bouton de mise à jour +
  fix revenus récurrents + 1re mensualité), date de build injectée par Vite à la compilation
  (`__DATE_BUILD__`, constante figée — jamais d'horloge à l'exécution) et affichée dans
  Paramètres (« Version installée : 0.2.0 · construite le 12/12/2026 »). 222/222 tests (6
  nouveaux sur le formatage), typecheck 0, build vert. En attente de publication (push).
- **Fix détection de mise à jour (0.2.1)** (retour utilisateur : « le bouton dit déjà à jour et
  rien ne change ») : cause — le bouton ne détectait que les changements de `sw.js` (identique
  à chaque publication) au lieu du contenu de l'app. Nouveau flux : `version.json` généré à
  chaque build (plugin Vite), fetch sans cache (`no-store` + `?t=` anti-CDN), comparaison à
  `VERSION_APPLI` → rechargement si différent, « Vous êtes à jour. » si identique. `sw.js` :
  `version.json` et requêtes `no-store` jamais mis en cache (navigation réseau d'abord
  préservée). 230/230 tests (8 nouveaux, `miseAJour.test.ts` réécrit), typecheck 0, build vert.
  En attente de publication (push).

## Tâches en cours

- Aucune.

## Tâches en attente (améliorations optionnelles)

- Afficher la date/heure de la dernière vérification de mise à jour dans Paramètres (idée issue
  du fix 0.2.1, non décidée).
- Recette sur appareil réel par l'utilisateur (installation PWA, usage quotidien).
- « Dupliquer une charge » (hors périmètre initial).
- Action « Ignorer » du Journal (abandonnée par arbitrage, pourrait revenir).
- Code-splitting Recharts (chunk > 500 kB, avertissement uniquement).
- Montée de version vitest 5 (vulnérabilités dev-only actuelles).
- Remplacer les icônes par une identité de marque si souhaité (régénérable via
  `tools/gen-icons.ps1`).

## Prochaines étapes

1. Recette utilisateur sur PC + téléphone, corrections si besoin.
2. Toute évolution : modifier, tester (`npm test`), pousser sur `main` — la publication est
   automatique (si les tests échouent, rien n'est publié).

## Problèmes connus

- Mises à jour : GitHub Pages peut mettre en cache les fichiers jusqu'à ~10 min ; l'anti-cache
  `?t=` contourne navigateur et CDN, mais un proxy qui ignorerait la query peut retarder la
  détection de quelques minutes après une publication (non testable en local).
- Crédit : un « Montant de la 1re mensualité » supérieur au capital restant dû rendrait le
  CRD négatif avant la dernière échéance (aucun garde-fou, validation `> 0` seulement) —
  non contraint par choix, à surveiller si l'utilisateur signale une saisie accidentelle.
- Récurrence non mensuelle (trimestrielle…) : la ligne reste visible dans chaque mois couvert
  par la récurrence, même les mois sans échéance (datée `date_debut` faute d'échéance
  matérialisée dans la période — comportement documenté dans `traitementListe.ts`).

- Pas de synchronisation automatique entre appareils (choix assumé : données locales) —
  synchronisation manuelle par export/import depuis Paramètres.
- Vulnérabilités npm dev-only (vitest 3 / tinypool) : sans impact sur l'application livrée.
- Service worker : app shell pré-caché, assets hashés mis en cache à la volée après première
  visite en ligne (documenté dans le README).
- Avertissement GitHub Actions « Node.js 20 deprecated » sur les actions v4 : sans impact,
  migration possible vers les actions v5.
