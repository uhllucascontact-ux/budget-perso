# SPEC-JOURNAL — BudgetPerso

Conception de l'écran **« Journal des opérations »** (`/journal`) : consultation de toutes
les opérations confondues, correction des erreurs (annulation de paiement) et récupération
des opérations supprimées (section « Supprimé »).

**Références obligatoires** (non modifiées par ce document) :
- `design/SPEC-UI.md` — design system, composants, navigation, accessibilité (jetons §1,
  composants §2, micro-interactions §7, checklist §8).
- `specs/MODELE-FINANCIER.md` — règles financières, dont **§6.3 comportement des
  suppressions** et §6.2 (solde et statistiques toujours recalculés, D4).

Validé le 2026-12-11. Interface intégralement en français.
Tous les composants, jetons et libellés cités ici **existent déjà** dans la SPEC-UI et le
code — aucune réinvention ; les seuls ajouts sont explicités en §9 (notes d'implémentation).

---

## 0. Objectif et principes

Besoin utilisateur post-lancement : « quand je fais une erreur — par exemple j'ai appuyé
sur payer une mensualité de crédit — je ne peux pas retourner en arrière. Je veux un
onglet où je vois chaque opération faite (toutes confondues) et pouvoir annuler/gérer. »
Étendu à : « je veux récupérer une opération supprimée par erreur, même longtemps après. »

Principes appliqués (SPEC-UI §0) :
1. **Aération avant densité** : liste groupée par jour, jamais de tableau.
2. **Prévu ≠ Payé** : badge + texte sur chaque ligne, jamais la couleur seule.
3. **Réversibilité** : toute action financière du Journal est annulable ou réversible
   (annulation de paiement, suppression → section « Supprimé », restauration).
4. **Vocabulaire stable** : voir §6 (glossaire) — aucun terme synonyme introduit.
5. **Réutilisation** : `PageHeader`, `Card`, `ListRow`, `Badge`, `Modal`/`ConfirmDialog`,
   `Toasts`, `EmptyState`, `Skeleton`, `Button`/`IconButton`, `TextInput`/`SelectInput`
   tels que définis en SPEC-UI §2.

---

## 1. Positionnement et navigation

| Élément | Décision |
| --- | --- |
| Route | `/journal` (HashRouter, comme les autres écrans) |
| Titre d'écran (`h1`) | **Journal des opérations** |
| Libellé de navigation | **Journal** (court, identique sidebar et feuille « Plus ») |
| Icône | **`History`** (Lucide, trait 1.75–2 px) — cohérent avec `CalendarDays`, `Receipt`, `CreditCard` déjà utilisés ; taille `size-5` (20 px) en sidebar, `size-6` en BottomNav si jamais promu. |

### 1.1 Desktop (≥ 1024 px) — Sidebar

- Entrée ajoutée à `ENTREES_NAVIGATION` (`src/layout/navigation.ts`) **après « Calendrier »
  et avant « Statistiques »** (groupe « consultation/historique ») :
  `Tableau de bord · Revenus · Dépenses · Charges · Crédits · Calendrier · **Journal** ·
  Statistiques · Épargne · Paramètres`.
- Rendu identique aux autres entrées (SPEC-UI §5.1) : icône 20 px + `text-sm`, hauteur
  40 px, `rounded-lg` ; actif = bg `primary-50`, texte `primary-700`, icône `primary-500`,
  barre latérale 3 px `primary-500` ; focus `shadow-focus` ; `aria-current="page"`.
- La Sidebar est itérée sur `ENTREES_NAVIGATION` : **une seule ligne ajoutée** suffit.

### 1.2 Mobile (< 1024 px) — feuille « Plus »

- **Aucune 6e entrée dans le BottomNav** (toujours 5 : Accueil · Dépenses · [+ Ajouter] ·
  Calendrier · Plus, SPEC-UI §5.2).
- « Journal » apparaît dans la **feuille « Plus »** : `CHEMINS_PLUS` étant dérivé de
  `ENTREES_NAVIGATION` (exclusion de `/`, `/depenses`, `/calendrier`), l'entrée y est
  automatique après ajout au tableau. Ligne : icône `History` `size-5`
  `text-neutral-500`, libellé `text-base`, chevron `ChevronRight`, cible `min-h-14`.
- Onglet mobile : `PageHeader` titre centré « Journal des opérations », `sousTitre` =
  période courante (« Décembre 2026 »), bouton retour si ouvert depuis la feuille « Plus »
  (`retour`, `history.back()`, SPEC-UI §5.3).

---

## 2. Composition de l'écran

Ordre des blocs = ordre d'arrivée visuelle. **M** = mobile, **D** = desktop.
Conteneur : `<main className="mx-auto max-w-[1120px] space-y-4 px-4 pb-24
lg:space-y-6 lg:px-8 lg:pb-8">` (identique aux autres écrans).

```
┌ PageHeader « Journal des opérations » ────────────────────────────┐
│ [Segmented]  Opérations (42)  |  Supprimé (3)                      │
├ Card synthèse ────────────────────────────────────────────────────┤
│ Total affiché (ce mois) : 1 240,00 €   ·  12 opérations           │
│ dont payées : 980,00 €                                            │
├ Recherche + filtres ──────────────────────────────────────────────┤
│ [Rechercher une opération________]                                │
│ [Type][Statut][Période][Tri]     · Réinitialiser les filtres      │
├ Liste chronologique groupée par jour ─────────────────────────────┤
│ AUJOURD’HUI                                                       │
│  ⬤ Loyer                          −800,00 €   Charge  [Payé]  [⋯] │
│     Charge · 05/12/2026                                            │
│ HIER …                                                             │
│ [Charger plus (22 restants)]                                       │
└───────────────────────────────────────────────────────────────────┘
```

### 2.1 Bascule interne « Opérations » / « Supprimé »

- **Choix** : onglet interne (segmented), pas un filtre de la barre — la section
  « Supprimé » est un autre jeu de données (snapshots), avec ses propres actions.
- Composant : `SegmentedControl` (SPEC-UI §2.2) sous le `PageHeader`, premier bloc de
  `<main>`, pleine largeur en M (`w-full`), largeur auto en D.
- Libellés : **« Opérations »** et **« Supprimé »** ; le compte des supprimées est
  intégré au libellé quand > 0 : `Supprimé (3)` (jamais de pastille couleur seule).
- Accessibilité : `role="radiogroup"` + `aria-label="Section du journal"`, chaque bouton
  `role="radio"` `aria-checked`, cible ≥ 44 px, focus `shadow-focus`. L'onglet actif
  applique le style segmented de la charte (actif = bg `primary-500` texte blanc).
- Le contenu de chaque section est un panneau unique qui remplace la synthèse, la barre de
  filtres et la liste (§3 pour « Supprimé »).

### 2.2 Synthèse (section « Opérations »)

`Card as="section"` identique à `/depenses` (SPEC-UI §4.4) :
- **Total affiché** (période courante du filtre) en `text-lg font-bold tabular-nums`.
- **Nombre d'opérations affichées** (toutes natures confondues) — le besoin premier
  (« je vois chaque opération faite »).
- **Dont payées** (montant) — rappelle Prévu ≠ Payé.
- Bandeau `aria-live="polite"` discret pour le nombre (§8).

### 2.3 Recherche et filtres (section « Opérations »)

Même bloc que `/depenses` (SPEC-UI §4.4) : `<section aria-label="Recherche et filtres"
className="space-y-3">`.

| Contrôle | Composant | Options / valeurs |
| --- | --- | --- |
| Recherche | `TextInput type="search"` + icône `Search` + bouton d'effacement `X` | libellé « Rechercher une opération », placeholder « Nom de l'opération… » ; filtre sur le libellé (insensible à la casse) |
| **Type** | `SelectInput` | `Tous` · `Revenu` · `Dépense` · `Charge` · `Crédit` · `Épargne` (natures de `TypeMouvementJour`) |
| **Statut** | `SelectInput` | `Tous` · `Payé` · `À payer` · `Ignoré` (normalisation : `payé`/`reçu`/`réalisé` → `Payé` ; `à payer`/`à recevoir`/`prévu` → `À payer` ; `ignore` → `Ignoré`) |
| **Période** | `SelectInput` | réutilise `LIBELLES_PERIODES` : `Ce mois` · `3 derniers mois` · `Cette année` · `Tout` |
| **Tri** | `SelectInput` | `Date (récent)` · `Date (ancien)` · `Montant (décroissant)` · `Montant (croissant)` |

- Grille : `grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4`.
- **Valeur par défaut** : `{ …FILTRES_VIDES, periode: 'tout' }` — le Journal est un
  écran de consultation/réparation : l'utilisateur y vient chercher une opération ancienne
  ou récente ; la pagination (§2.5) maîtrise le volume.
- Bouton ghost « Réinitialiser les filtres » dès qu'un filtre diffère du défaut
  (logique `filtresModifies` adaptée).
- États : vide avec filtres actifs → `EmptyState` « Aucune opération ne correspond » +
  action secondaire « Réinitialiser les filtres » (mot à mot le pattern `/depenses`).

### 2.4 Liste chronologique groupée par jour

- Réutilise `groupeParJour` et le libellé de groupe de `/depenses` :
  **« Aujourd'hui » · « Hier » · `formatDateAffichee(date)`** ; titre de groupe
  `text-xs font-semibold uppercase tracking-wide text-text-muted`.
- Conteneur : `<ul className="divide-y divide-neutral-100 dark:divide-white/5">` par
  groupe, chaque `<li>` = une `ListRow`.
- Ordre : date décroissante par défaut (récent d'abord) ; si tri par montant, les groupes
  suivent l'ordre des lignes (comportement existant de `groupeParJour`).
- **Pagination** : 20 lignes affichées, bouton ghost pleine largeur
  « Charger plus (N restants) » (SPEC-UI §2.4) — pas de scroll infini sur une liste
  éditable.

### 2.5 Ligne d'opération (`ListRow`)

```
[pastille 36 px icône type] Libellé                    −800,00 €
                            Charge · 05/12/2026          [Payé]   [⋯]
```

| Prop `ListRow` | Valeur |
| --- | --- |
| `pastille` | `Pastille` avec **icône + ton du type**, identiques au Calendrier : revenu `TrendingUp`/`positif`, dépense `TrendingDown`/`negatif`, charge `Receipt`/`warning`, crédit `CreditCard`/`prevu`, épargne `PiggyBank`/`info` (constantes `ICONE_TYPE`/`TON_TYPE` de `EcranCalendrier`, jetons SPEC-UI §1.1 — cf. §9 partage). |
| `titre` | libellé de l'opération (pour une échéance : libellé du template parent, ex. « Loyer »). |
| `meta` | `Type · date` au format `jj/mm/aaaa` (ex. `Charge · 05/12/2026`) ; + `· Catégorie` pour revenus/dépenses si `categorie_id` disponible ; + `· Récurrent` si template récurrent ; + `· Note` si présente. |
| `montant` | **signé** : `sens="positif"` (`+`) pour les entrées, `sens="negatif"` (`−`) pour les sorties, `sens="neutre"` (sans signe) pour l'épargne — un versement d'épargne ne bouge pas le solde (D2) ; le sens est porté par le texte du meta (`Versement`/`Retrait`), jamais par la couleur seule. `tabular-nums` (SPEC-UI §1.4). |
| `badge` | statut via extension de `badgeStatut` (Calendrier) : `payé` → **Payé** (`positif`) ; revenu `à payer` → **À recevoir** (`prevu`) ; épargne `prévu` → **Prévu** (`info`) ; autres `à payer` → **À payer** (`warning`) ; `ignore` → **Ignoré** (`neutre`) — correction à prévoir : `badgeStatut` actuel renvoie « À payer » pour `ignore`. |
| `onClick` | ouvre le **formulaire d'édition** existant (cf. §5) — même comportement que `/depenses`. |
| `actions` | bouton **`IconButton` icône `Ellipsis`, label `Actions de « {libellé} »`, 44 px** → menu (D) / feuille d'actions (M). **Toujours présent** (SPEC-UI §2.4 : jamais la seule voie d'accès au swipe). |

### 2.6 États

| État | Composition |
| --- | --- |
| **Vide (aucune opération)** | `EmptyState` icône `History` 48 px `neutral-300` → titre « Aucune opération pour l'instant » → description « Vos revenus, dépenses, charges et crédits apparaîtront ici au fil de vos saisies. » → action secondaire « Tableau de bord ». |
| **Vide (filtres)** | `EmptyState` + « Aucune opération ne correspond » + bouton « Réinitialiser les filtres » (§2.3). |
| **Chargement** | Données locales en contexte : rendu immédiat. Si premier rendu > 300 ms : `Skeleton` 3 lignes de liste (SPEC-UI §2.10), `animate-pulse` désactivé sous `prefers-reduced-motion`. |
| **Erreur** | Gérée en amont par `ErrorState` global (SPEC-UI §2.11, `App.tsx`) — aucun écran de secours spécifique. |

---

## 3. Section « Supprimé » (récupération d'opérations)

### 3.1 Vocabulaire et icône

- **Terme retenu : « Supprimé »** (et non « corbeille ») : l'app est descriptive et
  100 % française sans jargon d'interface ; « corbeille » est un anglicisme d'usage
  métaphorique absent du reste de l'app. Conjugaison : section « Supprimé », badge
  « Supprimé », état vide « Aucune opération supprimée », action « Restaurer ».
- **Icône : `Trash2`** (Lucide) — utilisée pour l'onglet, l'état vide et les actions
  « Supprimer »/« Supprimer définitivement ». Alternance avec `History` pour l'onglet
  « Opérations » si icône souhaitée (optionnel : segmented sans icône par défaut).
- Glossaire complet en §6.

### 3.2 Source des données (dépendance — cf. §9)

Chaque suppression (toute l'app) dépose un **snapshot durable** : l'objet + ses enfants
supprimés (payload exactement identique à celui déjà capturé pour le « Annuler » du toast,
`src/db/restaurations.ts`). La section « Supprimé » liste ces snapshots : **conservation
illimitée** (besoin explicite : « même longtemps après »), aucune purge automatique,
purge uniquement manuelle via « Supprimer définitivement ».

### 3.3 Barre de recherche et filtres

- La **recherche** et le **filtre Type** sont communs aux deux onglets (même état).
- Masqués dans « Supprimé » : `Statut` (tout est supprimé) et `Période` (hors sujet).
- **Tri** : `Date de suppression (récent)` (défaut) · `Date de suppression (ancien)` ·
  `Montant (décroissant)` · `Montant (croissant)`.
- Synthèse : « X opération(s) supprimée(s) » + date de la suppression la plus ancienne
  (`text-sm text-text-muted`, chiffres `tabular`).

### 3.4 Ligne supprimée (`ListRow`)

```
[pastille icône type] Prêt auto                     −215,62 €
                      Crédit · supprimé le 03/12/2026 · 12 mensualités liées
                                                        [Supprimé]  [⋯]
```

| Prop | Valeur |
| --- | --- |
| `pastille` | même pastille de type que §2.5 (teinte du type, jamais de couleur seule : le libellé de type est dans le meta). |
| `titre` | libellé de l'opération supprimée. |
| `meta` | `{Type} · supprimé le {jj/mm/aaaa}` + ` · {N} échéances liées` **uniquement si N > 0** (enfants inclus dans le snapshot : échéances de revenu/charge, mensualités de crédit, mouvements d'objectif ; les échéances payées conservées par §6.3 ne sont pas comptées — elles sont toujours en base). |
| `montant` | même règle de signe que §2.5. |
| `badge` | `{ texte: 'Supprimé', ton: 'neutre' }` (SPEC-UI §2.5). |
| `onClick` | **aucun** (pas d'édition d'une opération supprimée) — ligne non cliquable, seul le menu agit. |
| `actions` | `IconButton` `Ellipsis` « Actions de « {libellé} » supprimé » → menu / feuille d'actions (§3.6). |

### 3.5 État vide rassurant

`EmptyState` icône `Trash2` 48 px `neutral-300` →
**titre** : « Aucune opération supprimée » →
**description** : « Les opérations que vous supprimez apparaîtront ici et pourront être
restaurées à tout moment. » → **aucune action** (état terminal, pas de CTA artificiel).
Idem si la recherche ne retourne rien : « Aucune opération supprimée ne correspond » +
« Effacer la recherche ».

### 3.6 Actions de la section « Supprimé »

Menu (D) / feuille d'actions (M) — deux entrées seulement, dans cet ordre :

| Action | Icône | Variante | Effet |
| --- | --- | --- | --- |
| **Restaurer** | `Undo2` | primaire (ligne du menu, texte `text-text-main`) | ConfirmDialog (§4.2) puis restauration complète |
| **Supprimer définitivement** | `Trash2` | **destructif en texte** `text-negative-500`, hover `bg-negative-100` (SPEC-UI §2.1) | ConfirmDialog (§4.3) puis purge du snapshot |

### 3.7 Restauration — retour visuel (micro-interaction)

1. Confirmation → l'entrée **quitte immédiatement** la liste « Supprimé » (optimiste après
   succès de l'écriture, sinon toast erreur `role="alert"`), le compteur de l'onglet
   décroît (`Supprimé (2)`).
2. Toast **succès** `CheckCircle2` : « « Prêt auto » restauré. » + **action « Voir »**
   (durée 8 s, SPEC-UI §2.8).
3. Action « Voir » → bascule sur l'onglet **Opérations**, force `Période = Tout`,
   pré-remplit la **recherche** avec le libellé restauré, et **centre la ligne restaurée**
   dans le champ de vision avec un anneau `shadow-focus` `primary-500` pendant 2 s
   (transition 150 ms, supprimée sous `prefers-reduced-motion` : la ligne est simplement
   visible et le focus clavier y est positionné).
4. La ligne réapparaît à sa place chronologique avec son badge de statut normal
   (« Payé », « À payer »…) ; soldes et statistiques sont recalculés (D4, §6.2 du modèle).
5. Échec de restauration (collision d'identifiant, base verrouillée) : toast **erreur**
   « Restauration impossible. » `role="alert"` 6 s ; l'entrée reste dans « Supprimé ».

### 3.8 Lien avec le « Annuler » du toast de suppression

Convention SPEC-UI §2.8 conservée : après une suppression, toast
« {Type} « {libellé} » supprimée. » + action **« Annuler »** (8 s).
Cette action exécute **exactement le même chemin que « Restaurer »** (restauration
complète **et retrait de la section Supprimé**) : si l'utilisateur clique « Annuler »
dans les 8 s, aucune entrée ne subsiste dans « Supprimé » (pas de doublon). Passé ce délai,
la récupération se fait depuis la section « Supprimé » — d'où l'importance de la
conservation illimitée (§3.2).

---

## 4. Confirmations et micro-interactions

### 4.1 Suppression d'une opération (existant, rappel de règles)

- `ConfirmDialog` `dangereux` : titre « Supprimer cette {opération} ? », description
  incluant l'effet financier, `libelleConfirmer="Supprimer"` (mot à mot des formulaires
  existants), puis toast + action « Annuler » (§3.8).
- **§6.3 appliqué strictement** : une **échéance payée n'est jamais supprimée** — le menu
  de telles lignes **ne contient pas « Supprimer »** (voir matrice §5.2).

### 4.2 Annulation de paiement — `ConfirmDialog` dédié

Texte **exact** (rassurant, explique le retour en arrière et le recalcul) :

- **Titre** : `Annuler ce paiement ?`
- **Description** : `L'opération repassera en à payer, vos soldes et statistiques seront
  recalculés.`
- **Corps (`children`)** : résumé de la ligne dans une `Card` compacte — pastille de type,
  libellé, montant `tabular`, puis deux lignes `text-sm` :
  `Payé le 05/12/2026` → `Après : à payer (échéance du 05/12/2026)`.
- **Pied** : ghost **« Retour »** + primaire **« Annuler le paiement »**.
  ⚠ Le `ConfirmDialog` existant étiquette son bouton ghost « Annuler » : ajout d'une
  **prop optionnelle `libelleAnnuler`** (défaut « Annuler ») pour éviter
  « Annuler / Annuler le paiement » côte à côte (cf. §9).
- **Vocabulaire** : le bouton ghost s'appelle ici « Retour » ; « Annuler » seul reste
  réservé à la fermeture/renoncement (§6).

### 4.3 Suppression définitive (section « Supprimé »)

- `ConfirmDialog` `dangereux` :
  - Titre : `Supprimer définitivement ?`
  - Description : `« Prêt auto » et ses échéances liées seront effacées définitivement.
    Cette action est irréversible.`
  - Boutons : ghost « Retour » (même prop) + **`negatif` « Supprimer définitivement »**
    (texte blanc sur `negative-500` ≥ 18 px semibold, sinon `negative-600` — SPEC-UI §8).
- Toast succès : « Opération supprimée définitivement. » (sans action « Annuler » —
  il n'y a plus rien à annuler).

### 4.4 Retour visuel d'une annulation de paiement

1. Après confirmation : `annulePaiement(nature, id)` puis `rafraichit()`.
2. **Badge** : la ligne passe de **Payé** (`positif`) à **À payer** (`warning`) avec la
   transition « Toggle » de la charte (SPEC-UI §7, 150 ms) ; le montant change de teinte
   en 200 ms si nécessaire. Le changement est aussi annoncé par le toast.
3. **Synthèse** : total « dont payées » et compteurs se mettent à jour (tout est recalculé,
   D4 — aucun solde stocké).
4. **Toast** `info` : `« Loyer » repassé en à payer.` + action **« Rétablir »** (8 s) qui
   ré-applique le paiement **à sa date d'origine** (`date_paiement` précédente, jamais
   « aujourd'hui » — §6.2 : un paiement tardif compte au jour réel).
   Libellé « Rétablir » et non « Annuler » : ici l'action du toast *annule l'annulation* —
   « Annuler » serait ambigu (§6).
5. Échec : toast erreur `role="alert"` « Modification du statut impossible. » 6 s
   (mot à mot de l'existant).

### 4.5 Règles transverses

- Animations : uniquement celles de SPEC-UI §7 (bascule badge 150 ms, toast slide-in
  200 ms, feuille slide-up 200 ms, fade écran 150 ms). Aucune animation décorative ;
  `prefers-reduced-motion` neutralise tout.
- Chaque action financière passe par : **confirmation (si destructrice/retour arrière) →
  écriture → `rafraichit()` → toast**. Jamais de toast comme seule confirmation d'une
  suppression (SPEC-UI §2.8).

---

## 5. Actions contextuelles par ligne

### 5.1 Menu desktop (≥ 768 px) et feuille mobile (< 768 px)

**Desktop — menu déroulant** (composant `MenuActions`, cf. §9) :
- Déclencheur : `IconButton` `Ellipsis` 44 px, `aria-haspopup="menu"`,
  `aria-expanded`, `aria-label="Actions de « {libellé} »"`.
- Panneau : `bg-surface`, `rounded-lg`, `shadow-md`, `p-1`, `min-w-48`, ancré sous le
  bouton (décalé de 4 px, aligné à droite), `z-40`.
- Items : `role="menuitem"`, hauteur 44 px, `px-3 gap-2`, `rounded-lg`, icône `size-4`
  `text-neutral-500`, texte `text-sm text-text-main`, hover `bg-neutral-100`.
  Destructif : icône + texte `negative-500`, hover `bg-negative-100`.
- Interaction : ouverture au clic (et `Enter`/`Espace`), **Échap ferme** et **rend le
  focus au déclencheur**, clic extérieur ferme, tabulation limitée aux items visibles,
  fermeture après activation. Ombre remplacée par bordure `dark-border` + `shadow-none`
  en thème sombre (SPEC-UI §1.7).

**Mobile — feuille d'actions** : réutilise `Modal` (bottom sheet existant, SPEC-UI §2.7)
- `titre` = libellé de l'opération, `description` = `{Type} · {date}`.
- Liste de boutons pleine largeur `min-h-14` (≥ 44 px), `gap-2`, icône `size-5` à gauche,
  `text-base` (16 px min) — motif identique à la feuille « Plus » du `BottomNav`.
- Dernier item : destruction en `text-negative-500` (jamais de bouton rouge plein seul).
- Cibles ≥ 44 px, espacement ≥ 8 px entre items (SPEC-UI §6.3).

### 5.2 Matrice des actions (par ligne de la section « Opérations »)

`M` = menu mobile et desktop ; « Modifier » ouvre le formulaire existant (§5.3).

| Nature / statut | Modifier | Supprimer | Annuler le paiement | Marquer payé/reçu | Marquer à payer |
| --- | --- | --- | --- | --- | --- |
| Revenu ponctuel (prév. ou payé) | ✅ | ✅ | — | ✅ si `à payer` | ✅ si `payé` |
| Revenu récurrent (template) | ✅ | ✅ (§6.3 : échéances payées conservées) | — | — | — |
| Échéance de revenu **payée** | ✅ (template) | ❌ **interdit §6.3** | ✅ | — | — |
| Échéance de revenu **à payer** | ✅ (template) | ❌ (utiliser « Ignorer »/template, hors périmètre) | — | ✅ « Marquer reçu » | — |
| Dépense (prév. ou payée) | ✅ | ✅ | — | ✅ si `à payer` | ✅ si `payé` |
| Échéance de charge **payée** | ✅ (template) | ❌ **interdit §6.3** | ✅ | — | — |
| Échéance de charge **à payer** | ✅ (template) | ❌ | — | ✅ | — |
| Mensualité de crédit **payée** | ✅ (template) | ❌ **interdit §6.3** | ✅ | — | — |
| Mensualité de crédit **à payer** | ✅ (template) | ❌ | — | ✅ | — |
| Mouvement d'épargne | ✅ (`ouvreMouvement`) | ✅ | — | ✅ si `réalisé`→`à faire` | ✅ |

- **Ordre des items** : `Modifier` → (`Marquer payé` / `Marquer à payer`) →
  `Annuler le paiement` → `Supprimer` (toujours dernier, en négatif).
- **« Annuler le paiement »** n'apparaît **que** pour une échéance de charge ou une
  mensualité de crédit (et échéance de revenu) **au statut `payé`** — c'est le besoin
  d'origine (« j'ai appuyé sur payer une mensualité de crédit »).
- **« Marquer à payer »** : dépense (et revenu) `payé` → annule la date de paiement
  (`statut='prevu'`, `date_paiement=null`), toast info
  `« {libellé} » remise à payer.` (mot à mot de l'existant).
- **« Supprimer »** : uniquement là où le modèle l'autorise (§6.3) — sinon l'item est
  absent du menu, jamais désactivé (pas d'action fantôme).
- Hors périmètre P1 (signalé, non implémenté ici) : action « Ignorer » sur échéance à
  payer (`ignoreEcheance` existe côté données mais n'a aucun écran).

### 5.3 Cible de « Modifier » (réutilisation des formulaires existants)

| Ligne | Appel |
| --- | --- |
| Revenu ponctuel / template | `ouvreRevenu(revenu)` |
| Échéance de revenu | `ouvreRevenu(parent)` — préciser dans le formulaire que la modification du template n'affecte que les échéances **futures** (§6.2) |
| Dépense | `ouvreDepense(depense)` |
| Échéance de charge | `ouvreCharge(parent)` |
| Mensualité de crédit | `ouvreCredit(parent)` |
| Mouvement d'épargne | `ouvreMouvement(...)` |

Feuille modale en M / modale centrée en D (comportement global des formulaires).

---

## 6. Vocabulaire (glossaire du Journal)

| Terme | Sens | Jamais |
| --- | --- | --- |
| **Annuler** (seul) | Fermer une modale, renoncer à une action | pour désigner une opération financière |
| **Annuler le paiement** | Repasser une échéance payée en « à payer » (§6.3) | « Dé-payer », « Supprimer le paiement » |
| **Rétablir** | Action du toast : ré-appliquer un paiement annulé (à sa date d'origine) | « Annuler » (ambigu) |
| **Marquer payé / reçu** | Enregistrer un mouvement comme effectué | « Valider » |
| **Marquer à payer** | Annuler la date de paiement d'une dépense/revenu | « Dé-marquer » |
| **Supprimer** | Retirer du journal **vers la section Supprimé** (réversible) | « Corbeiller », « Archiver » |
| **Supprimer définitivement** | Purger un snapshot de la section Supprimé (irréversible) | « Vider la corbeille » (P1) |
| **Restaurer** | Ramener une opération de « Supprimé » dans le journal, avec ses échéances | « Récupérer », « Restituer » |
| **Supprimé** (section/badge) | État d'une opération présente en snapshot | « Corbeille » |
| Badges statut | Payé · À payer · À recevoir · Prévu · Ignoré · Supprimé (toujours un texte) | pastille colorée seule |

---

## 7. Mobile (360 px)

- Aucun scroll horizontal ; `px-4`, gouttières et grilles de la SPEC-UI §6.1 respectées.
- `PageHeader` 56 px collant (`sticky`, `backdrop-blur`), titre tronqué si long.
- Bascule « Opérations / Supprimé » pleine largeur, 2 items de 44 px min.
- Filtres : `grid-cols-2` (4 contrôles = 2 rangs), libellés visibles, `text-base`.
- Lignes 64 px (2 lignes de meta) ; montants `tabular-nums` alignés à droite.
- **Actions au tap** : jamais de menu dense — **feuille d'actions** (§5.1) ouverte par le
  bouton `⋯` ; « Modifier » aussi atteignable en tap sur la ligne.
- Toasts : bas de l'écran (`bottom-20`), centrés, max 380 px — au-dessus du BottomNav.
- Feuilles et ConfirmDialog = bottom sheet (`rounded-t-2xl`, poignée, `max-h-85vh`).
- BottomNav : inchangée (5 entrées) ; « Journal » dans la feuille « Plus ».

---

## 8. Accessibilité — checklist courte

- [ ] **Cibles ≥ 44 px** : items de menu, déclencheur `⋯`, boutons de la feuille
      d'actions, segmented, bouton retour — espacement ≥ 8 px entre cibles adjacentes.
- [ ] **Focus visible** `shadow-focus` partout ; focus du menu piégé puis **rendu au
      déclencheur** à la fermeture (Échap inclus) ; modales/feuilles : focus trap + Échap
      (comportement `Modal` existant).
- [ ] **ARIA** : `aria-label` sur le déclencheur `⋯` (`Actions de « … »`),
      `aria-haspopup="menu"` + `aria-expanded`, `role="menu"`/`menuitem`,
      `role="radiogroup"` + `aria-checked` pour la bascule, `aria-current="page"` sur la
      navigation, `h1` unique (PageHeader), `h2` par groupe de jour.
- [ ] **`aria-live="polite"`** sur le compteur de résultats et les toasts succès/info ;
      `role="alert"` sur les toasts d'erreur.
- [ ] **Jamais la couleur seule** : badge toujours textué (Payé/À payer/Supprimé…),
      montants signés `+`/`−`, type toujours libellé dans le meta.
- [ ] **Contrastes AA** : `neutral-500` sur blanc 4,76:1, `primary-500` 5,4:1 ; texte
      blanc sur `positive-500`/`negative-500` uniquement ≥ 18 px semibold (sinon variantes
      `*-600`) — vérifié pour les boutons de confirmation.
- [ ] **Clavier** : tabulation dans l'ordre visuel, `Enter`/`Espace` sur menu et items,
      flèches dans le segmented, aucune action accessible uniquement au survol.
- [ ] **Zoom 200 %** et largeur 320 px sans perte ; `prefers-reduced-motion` respecté
      (anneau de restitution, transitions de badge, squelettes).

---

## 9. Notes d'implémentation (Senior Developer)

### 9.1 Fichiers à créer

| Fichier | Rôle |
| --- | --- |
| `src/pages/EcranJournal.tsx` | Écran (composition §2, menu §5.1, onglets §2.1) |
| `src/pages/logiqueJournal.ts` | Logique **pure** : agrégation de toutes natures en `LigneJournal`, filtres/type/statut/période/tri, groupement par jour, matrice d'actions §5.2 (déterministe, testable) |
| `tests/journal.test.ts` | Tests de `logiqueJournal` (matrice d'actions, filtres, mapping de statuts, comptes de la section Supprimé) |
| `src/components/MenuActions.tsx` | Menu déroulant desktop (§5.1) — maison, aucune dépendance (règle SPEC-UI §10) |

### 9.2 Fichiers à modifier (coordination : un seul écrivain par fichier)

| Fichier | Modification |
| --- | --- |
| `src/layout/navigation.ts` | +1 entrée `{ chemin: '/journal', libelle: 'Journal', icone: History }` après Calendrier → sidebar **et** feuille « Plus » automatiques (`CHEMINS_PLUS` est dérivé) |
| `src/App.tsx` | +1 `<Route path="/journal" element={<EcranJournal />} />` |
| `src/components/Modal.tsx` | `ConfirmDialog` : prop optionnelle `libelleAnnuler?: string` (défaut `'Annuler'`) — §4.2/§4.3 |
| `src/pages/EcranCalendrier.tsx` | Extraire `ICONE_TYPE`, `TON_TYPE`, `LIBELLE_TYPE`/`LIBELLE_TYPE_COURT` et `badgeStatut` vers un module partagé (nouveau fichier, ex. `src/pages/typesMouvement.ts`), puis importer. **Étendre `badgeStatut`** : `ignore` → « Ignoré » (`neutre`), épargne `paye` → « Réalisé » (`positif`) — §2.5 |
| `src/pages/EcranOperations.tsx` | Aucun (inchangé) |

### 9.3 Agrégation des lignes

`logiqueJournal` s'appuie sur la logique d'agrégation existante (`mouvementsDuJour` /
`logiqueCalendrier.ts`) qui fait déjà foi pour « toutes natures confondues, sans double
comptage » (templates remplacés par leurs échéances). Ajouts nécessaires à la ligne
`LigneJournal` (champs présentation uniquement, **aucune règle financière touchée**) :

- `nature` + `idSource` (les ids agrégés sont déjà préfixés : `ech-charge-{id}`, …) ;
- `categorie_id?`, `note?` (revenus/dépenses) ;
- `sousType?` pour l'épargne (`versement`/`retrait`, meta §2.5) ;
- `date_paiement?` (résumé du ConfirmDialog §4.2) ;
- `statutNormalise` : `realise` → `paye` (présentation ; à valider — voir §10).

### 9.4 Section « Supprimé » — dépendance données (point critique)

L'état actuel : suppressions **durcies** (`delete` IndexedDB) + restauration éphémère
en mémoire pour le « Annuler » du toast (`src/db/restaurations.ts`). Pour la section
« Supprimé » (conservation illimitée) :

1. **Nouveau store IndexedDB** (version de base suivante, cf. `src/db/db.ts` « futures
   versions ») type `suppressions`, clé `id`, index `par-date` :
   `{ id, nature: 'revenu'|'depense'|'charge'|'credit'|'objectif'|'mouvement_epargne',
      date_suppression, libelle, montant, sens, payload: { objet, enfants } }` —
   `payload` = capture **identique** à celle déjà faite avant suppression dans les
   formulaires (template + échéances supprimées selon §6.3).
2. **Écriture du snapshot** à chaque `supprime*` (`repositories.ts`) — y compris les
   suppressions initiées depuis le Journal.
3. **Restaurer** = appeler les `restaure*` existants (transaction unique, aucun
   régénération — §6.3 : « l'annuler restaure tout ») **puis** retirer l'entrée du store.
   **« Annuler » du toast** (§3.8) : même chemin.
4. **Supprimer définitivement** = retirer l'entrée du store (les données principales le
   sont déjà) — aucune écriture ailleurs.
5. **Export JSON (§6.4)** : impact à trancher — recommandation : **exclure** `suppressions`
   de l'export (sauvegarde autoritaire = état courant des données) ; si inclus, ajouter la
   clé au schéma export/import et aux tests d'import rétro.
6. La `payload` doit rester valide après changements de schéma : numéroter le snapshot
   (`version_schema` minimal) pour refuser proprement une restauration incompatible.

### 9.5 Comportements à ne pas réinventer

- Formatage : `formatMontant`, `formatDateAffichee`, classe `tabular` (SPEC-UI §10).
- Toasts : `useToast().afficheToast({ type, message, action })` — durée 4 s / 6 s erreur /
  8 s avec action.
- Rafraîchissement : `await rafraichit()` du contexte `useDonnees()` après **chaque**
  écriture (D4 : soldes/stats recalculés).
- Formulaires : `useFormulaires()` (§5.3).

---

## 10. Points à valider (Orchestrator / modèle financier)

1. **Schéma « Supprimé »** : le store `suppressions` (§9.4) n'existe pas dans
   `MODELE-FINANCIER.md` — validation du besoin et de l'impact sur l'export §6.4.
2. **Statuts d'épargne** : `realise` est normalisé en `ignore` par `statutNormalise`
   existant (cas hors usage au Calendrier) ; le Journal l'affiche « Réalisé » (`paye`).
   Présentation uniquement, mais à confirmer.
3. **Action « Ignorer »** sur échéance à payer : modélisée (§2.5 du modèle) mais sans
   écran — hors périmètre P1 du Journal, à arbitrer.
4. **Tri par montant** sur liste groupée par jour : les groupes suivent l'ordre des lignes
   (regroupement non chronologique) — comportement assumé, identique à `/depenses`.

---

## 11. Critères d'acceptation

### Journal et annulation (§1–§5)

1. `/journal` est accessible depuis la sidebar desktop (entrée « Journal » icône
   `History`, après Calendrier) et depuis la feuille « Plus » mobile ; le BottomNav reste
   strictement à 5 entrées ; `aria-current="page"` sur l'entrée active.
2. La liste affiche **toutes natures confondues** (revenu, dépense, charge, crédit,
   épargne), groupées par jour (« Aujourd'hui »/« Hier »/`jj/mm/aaaa`), chaque ligne
   présentant pastille de type, libellé, **montant signé**, **date** et **badge de
   statut** textué.
3. Recherche + 4 filtres (Type, Statut, Période, Tri) fonctionnent, « Réinitialiser les
   filtres » restaure la vue, et les états vide (aucune opération / sans résultat) sont
   ceux de §2.6.
4. Le menu d'actions est un dropdown `⋯` 44 px sur desktop (Échap ferme, focus rendu au
   déclencheur) et une **feuille d'actions** ≥ 44 px par item sur mobile (360 px).
5. Chaque ligne propose **Modifier** (ouvre le bon formulaire existant, §5.3) et
   **Supprimer** (ConfirmDialog + toast avec action « Annuler ») — sauf échéance payée.
6. Sur une **échéance de charge payée** ou une **mensualité de crédit payée**, le menu
   contient **« Annuler le paiement »** ; le ConfirmDialog affiche exactement
   « L'opération repassera en à payer, vos soldes et statistiques seront recalculés. » ;
   après confirmation le badge bascule en « À payer », la synthèse se met à jour et le
   toast propose « Rétablir » (ré-applique à la date d'origine).
7. Sur une **dépense payée**, le menu contient **« Marquer à payer »** qui annule la date
   de paiement et affiche le toast d'information existant.
8. **Aucune échéance payée** n'expose « Supprimer » (§6.3 du modèle) ; le menu propose
   uniquement Modifier + Annuler le paiement.
9. Après toute action, soldes et statistiques sont recalculés automatiquement (D4) —
   aucun écran de « solde à corriger à la main ».
10. Libellés 100 % français, dates `jj/mm/aaaa`, montants `€` `tabular-nums`, aucun
    scroll horizontal à 360 px.

### Section « Supprimé » et restauration (§3)

11. L'onglet « Supprimé » liste chaque opération supprimée avec type, libellé, montant,
    **date de suppression** et **nombre d'échéances liées** (quand > 0), badge
    « Supprimé », et l'état vide rassurant « Aucune opération supprimée » (sans action)
    s'il n'y en a aucune.
12. **Restaurer** exige une confirmation, retire l'entrée de « Supprimé » (compteur de
    l'onglet décrémenté), fait réapparaître l'opération **avec toutes ses échéances
    liées** dans la liste chronologique, recalcule les soldes, puis affiche un toast
    succès dont l'action **« Voir »** bascule vers la liste (période « Tout », recherche
    pré-remplie, ligne mise en évidence).
13. **Supprimer définitivement** exige une confirmation avertissant « Cette action est
    irréversible » ; l'entrée disparaît et ne peut plus être restaurée (aucune trace
    résiduelle dans les listes ni dans les totaux).
14. Le « Annuler » du toast de suppression restaure l'opération **et** la retire de la
    section « Supprimé » (aucun doublon) ; après expiration du toast, la seule voie de
    récupération est la section « Supprimé » — une opération supprimée hier ou il y a
    six mois y est toujours restaurable.
