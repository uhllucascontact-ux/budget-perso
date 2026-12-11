# BudgetPerso

Application de gestion de budget personnel, **100 % locale** : vos données ne
quittent jamais votre appareil. Pensée pour un usage quotidien rapide — savoir
en un coup d'œil ce qui reste à payer, ce qui est dépensable, et ce qui part à
l'épargne.

## Fonctionnalités

- **Tableau de bord** : solde bancaire réel, revenus, dépenses, charges fixes,
  reste à payer, disponible après charges (A), épargne (E), argent dépensable
  (D = A − E), prochaines échéances, courbe d'évolution du solde et prévisions
  sur 12 mois, répartition des dépenses par catégorie.
- **Revenus** : ponctuels ou récurrents (quotidien, hebdomadaire, mensuel…),
  description, statut reçu / à recevoir, recherche, filtres et tri.
- **Dépenses** : saisie rapide, catégories personnalisables, statut payée /
  à payer, marquage payé en un geste, historique complet.
- **Charges fixes et abonnements** : jour de prélèvement, fréquence, moyen de
  paiement, marquage payé du mois, aucun double comptage avec les dépenses.
- **Crédits** : mensualité calculée (modifiable avec votre mensualité bancaire
  réelle), capital restant dû, durée restante, progression du remboursement,
  part capital / intérêts.
- **Calendrier financier** : vue mensuelle alimentée par toutes les échéances
  (revenus, dépenses, charges, crédits, épargne), mise en évidence des journées
  à fortes charges, détail d'une journée en un tap.
- **Statistiques** : comparaison prévu / payé par mois, répartition par
  catégorie, évolution du solde et de l'épargne, totaux annuels, variations
  mois par mois.
- **Épargne** : objectifs avec progression, versements et retraits, historique.
  L'épargne ne déplace jamais d'argent du compte bancaire (elle est déduite de
  votre argent dépensable).
- **Sauvegarde** : export JSON (restaurable à l'identique), export CSV de
  consultation, import JSON avec aperçu et confirmation.
- **Confort** : thème clair / sombre / système, installation sur l'écran
  d'accueil (PWA), fonctionnement hors ligne après la première visite,
  interface entièrement en français.

## Lancer l'application

Prérequis : Node.js 20 ou supérieur.

```powershell
npm install        # installer les dépendances
npm run dev        # serveur de développement (http://localhost:5173)
npm run build      # build de production dans dist/
npm test           # suite de tests (Vitest)
npx tsc --noEmit   # vérification TypeScript stricte
```

Aperçu du build de production : `npm run preview`.

## Publication

Le dépôt est publié automatiquement sur **GitHub Pages** :

- chaque **push sur la branche `main`** déclenche le workflow GitHub Actions
  `.github/workflows/deploy.yml` ;
- le workflow installe les dépendances (`npm ci`), **exécute les tests** puis
  build l'application (`npm run build`) ;
- le dossier `dist/` est déployé sur GitHub Pages ;
- en cas d'échec des tests, rien n'est publié (la branche protégée n'avance
  pas) ;
- la configuration utilise des chemins relatifs (`base: './'`, HashRouter,
  manifest `./`) : le site fonctionne aussi bien à la racine du domaine que
  dans un sous-chemin (`https://<utilisateur>.github.io/<depot>/`) ;
- la publication peut aussi être lancée manuellement depuis l'onglet Actions
  (« workflow_dispatch »).

Dans les paramètres du dépôt GitHub, choisissez **Pages → Source → GitHub
Actions** pour activer la publication.

## Installer la PWA sur un téléphone

1. Ouvrez l'application dans le navigateur du téléphone (une fois connecté à
   votre serveur ou à la page publiée).
2. **iPhone / iPad (Safari)** : bouton **Partager** puis **Sur l'écran
   d'accueil**.
3. **Android (Chrome)** : menu ⋮ puis **Installer l'application** (ou **Ajouter
   à l'écran d'accueil**).
4. L'application s'ouvre alors en plein écran, sans barre de navigateur, et
   fonctionne hors ligne après une première visite en ligne.

## Gestion des données

- **Stockage local uniquement** : toutes les données vivent dans une base
  **IndexedDB** dans votre navigateur. Aucune requête réseau, aucun compte, aucune
  publicité, aucune statistique d'usage.
- **Sauvegardez régulièrement** : *Paramètres → Exporter en JSON* produit un
  fichier de sauvegarde complet. Rangez-le en lieu sûr (fichier joint à vous-
  même, disque externe…).
- **Restauration** : *Paramètres → Importer une sauvegarde JSON* remplace
  intégralement les données actuelles après un aperçu et une confirmation.
- **Attention** : vider les données du navigateur, réinstaller celui-ci ou
  changer d'appareil efface l'application locale — d'où l'export régulier. Les
  données ne sont pas synchronisées entre appareils : l'import/export manuel est
  le seul moyen de les déplacer.

## Architecture

- **Frontend** : React 18 + TypeScript (strict) + Vite, Tailwind CSS (jetons de
  design), Recharts pour les graphiques, React Router (HashRouter, compatible
  publication en sous-dossier).
- **`src/engine/`** : moteur de calcul pur (récurrences, soldes, prévisions,
  crédits, intégrité, export/import) — testé unitairement.
- **`src/db/`** : accès à IndexedDB (schéma versionné, repositories
  transactionnels, restaurations pour l'annulation de suppression).
- **`src/pages/`, `src/components/`, `src/formulaires/`** : écrans, design
  system et formulaires.
- **`public/`** : manifest PWA, service worker (`sw.js`, cache-first avec
  versionnage), icônes (générées par `tools/gen-icons.ps1`, PowerShell +
  System.Drawing, rejouable).
- **`specs/`** : modèle financier (règles de calcul) ; **`design/`** : charte
  d'interface (SPEC-UI). Ces deux dossiers sont la référence : le code les suit.

## Limitations connues

- **Pas de synchronisation automatique** entre appareils (choix d'architecture
  : aucune donnée ne quitte l'appareil). Reportez vos données par export/import.
- **Dupliquer une charge** (action « … » suggérée par la charte) n'est pas
  encore implémentée.
- **Taille du bundle** : le build émet un avertissement de chunk > 500 kB dû à
  Recharts (bibliothèque de graphiques). Fonctionnellement sans impact, un
  découpage du code pourrait l'atténuer.
- Les icônes PWA sont générées par script (style plat) : un remplacement par
  un visuel de marque se fera via `tools/gen-icons.ps1`.
