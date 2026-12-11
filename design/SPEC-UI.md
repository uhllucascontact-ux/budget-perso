# SPEC-UI — BudgetPerso

Charte et design system de l'application **BudgetPerso**.
Référence unique pour l'implémentation frontend (React + TypeScript + Vite, Tailwind CSS, Recharts).

Validé le 2026-12-11. Interface intégralement en français.

---

## 0. Principes directeurs

1. **Mobile-first** : chaque écran se conçoit d'abord à 360 px, puis s'enrichit vers le desktop.
2. **Aération avant densité** : jamais de tableau long ; listes empilées, cartes, regroupements par période.
3. **Hiérarchie en 3 niveaux** : titre d'écran → bloc principal (1 seule carte « héros ») → blocs secondaires.
4. **Prévu ≠ Payé** : toute information financière distingue visuellement les deux états (étiquette + style, jamais la couleur seule).
5. **Accessibilité réelle** : contrastes AA, cibles ≥ 44 px, focus visible, navigation clavier complète, `prefers-reduced-motion` respecté.
6. **Sobriété** : animation uniquement si elle apporte un feedback (confirmation, changement d'état). Jamais décorative.

---

## 1. Identité visuelle

### 1.1 Palette — thème clair (par défaut)

| Rôle | Jeton | Hex | Usage |
| --- | --- | --- | --- |
| Primaire | `primary-50` | `#EEF4FF` | fonds de badges, survol léger |
| Primaire | `primary-100` | `#DCE7FF` | fonds secondaires |
| Primaire | `primary-200` | `#BCD0FF` | bordures douces |
| Primaire | `primary-300` | `#8FAEFF` | graphiques, états survolés |
| Primaire | `primary-400` | `#5B85F7` | boutons secondaires |
| Primaire | `primary-500` | `#3B63E0` | **couleur principale** (boutons, liens, active) |
| Primaire | `primary-600` | `#2E4FC7` | hover/pressed du principal |
| Primaire | `primary-700` | `#253FA3` | texte sur fond primaire-50 |
| Primaire | `primary-800` | `#1F3482` | variante foncée |
| Accent positif | `positive-500` | `#16A34A` | revenus, soldes positifs, progression |
| Accent positif | `positive-600` | `#15803D` | hover du positif |
| Accent négatif | `negative-500` | `#DC2626` | dépenses, soldes négatifs, erreurs |
| Accent négatif | `negative-600` | `#B91C1C` | hover du négatif |
| Accent attention | `warning-500` | `#D97706` | « à payer », échéance proche |
| Accent attention | `warning-100` | `#FEF3C7` | fond des badges « à payer » |
| Accent info | `info-500` | `#0891B2` | informations, prévisions |
| Neutre | `neutral-0` | `#FFFFFF` | surfaces, cartes |
| Neutre | `neutral-50` | `#F8FAFC` | fond d'application |
| Neutre | `neutral-100` | `#F1F5F9` | séparateurs, fonds d'icônes |
| Neutre | `neutral-200` | `#E2E8F0` | bordures de carte |
| Neutre | `neutral-300` | `#CBD5E1` | bordures fortes, contours d'entrée |
| Neutre | `neutral-400` | `#94A3B8` | icônes désactivées, placeholders |
| Neutre | `neutral-500` | `#64748B` | texte secondaire |
| Neutre | `neutral-600` | `#475569` | texte tertiaire renforcé |
| Neutre | `neutral-700` | `#334155` | texte secondaire fort |
| Neutre | `neutral-800` | `#1E293B` | texte principal |
| Neutre | `neutral-900` | `#0F172A` | titres, texte fort |

**Fonds et surfaces (clair)** : fond d'app `neutral-50` `#F8FAFC` · surface (cartes) `neutral-0` `#FFFFFF` · surface surélevée (modales) `#FFFFFF` · overlay modale `rgba(15, 23, 42, 0.45)`.

### 1.2 Palette — thème sombre (recommandé, basculable)

| Rôle | Jeton | Hex |
| --- | --- | --- |
| Fond d'app | `dark-bg` | `#0B1220` |
| Surface | `dark-surface` | `#111A2E` |
| Surface surélevée | `dark-surface-2` | `#17213A` |
| Bordure | `dark-border` | `#243049` |
| Texte principal | `dark-text` | `#E2E8F0` |
| Texte secondaire | `dark-text-muted` | `#94A3B8` |
| Primaire (assombri) | `primary-400` | `#7EA0FF` (texte/icônes), `primary-500` `#3B63E0` (boutons) |
| Positif | `positive-500` | `#22C55E` |
| Négatif | `negative-500` | `#F87171` |
| Attention | `warning-500` | `#FBBF24` |
| Info | `info-500` | `#22D3EE` |

Overlay modale sombre : `rgba(2, 6, 23, 0.65)`.

**Règle** : en thème sombre, les libellés de montants positifs/négatifs utilisent `positive-500` / `negative-500` clairs (jamais les variantes foncées, contraste insuffisant).

### 1.3 Thèmes de catégories (série de graphiques)

8 teintes de départ, dans l'ordre d'usage sur un graphique ; les catégories suivantes bouclent sur la série avec décalage de teinte :

| # | Jeton | Hex |
| --- | --- | --- |
| 1 | `cat-1` | `#3B63E0` |
| 2 | `cat-2` | `#16A34A` |
| 3 | `cat-3` | `#D97706` |
| 4 | `cat-4` | `#7C3AED` |
| 5 | `cat-5` | `#0891B2` |
| 6 | `cat-6` | `#DB2777` |
| 7 | `cat-7` | `#65A30D` |
| 8 | `cat-8` | `#EA580C` |

Chaque catégorie personnalisée reçoit à la création le premier jeton `cat-*` libre ; l'utilisateur peut en changer dans les paramètres. **Ne jamais différencier deux catégories uniquement par la couleur** : le libellé est toujours présent (légende, tooltip, libellé de ligne).

### 1.4 Typographie

- **Texte UI** : `Inter` (Google Fonts, fallback `system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`).
- **Chiffres / montants** : `font-variant-numeric: tabular-nums` sur **tous** les montants, dates et KPI (alignement des colonnes de chiffres). Fallback : `Inter` suffit.
- Chargement : `preconnect` vers `fonts.googleapis.com`, poids 400/500/600/700 uniquement, `display=swap`.

**Échelle (Tailwind)** :

| Jeton Tailwind | Taille / interligne | Usage |
| --- | --- | --- |
| `text-xs` | 12 px / 16 px | libellés de meta, badges, unités |
| `text-sm` | 14 px / 20 px | texte courant dense (listes, aides) |
| `text-base` | 16 px / 24 px | texte par défaut, **libellés de champs mobiles (min. 16 px pour éviter le zoom iOS)** |
| `text-lg` | 18 px / 28 px | sous-titres, montants de ligne |
| `text-xl` | 20 px / 28 px | titres de carte, titres de section mobile |
| `text-2xl` | 24 px / 32 px | titres d'écran mobile, montants KPI mobile |
| `text-3xl` | 30 px / 36 px | montants KPI desktop, titre d'écran desktop |
| `text-4xl` | 36 px / 40 px | montant héros du tableau de bord (desktop) |

Poids : 400 regular, 500 medium (labels), 600 semibold (titres, boutons), 700 bold (montants, titres d'écran). Pas d'autre graisse.

### 1.5 Espacements

Échelle Tailwind standard (base 4 px) : `0.5 → 2 px`, `1 → 4 px`, `1.5 → 6 px`, `2 → 8 px`, `3 → 12 px`, `4 → 16 px`, `5 → 20 px`, `6 → 24 px`, `8 → 32 px`, `10 → 40 px`, `12 → 48 px`, `16 → 64 px`.

Règles d'usage :
- Padding intérieur des cartes : `p-4` mobile, `p-5`/`p-6` desktop.
- Écart entre blocs d'un écran : `space-y-4` mobile, `space-y-6` desktop.
- Écart entre éléments d'une carte : `space-y-3`.
- Marge de page (gouttières) : `px-4` mobile, `px-6`/`px-8` desktop.
- Hauteur des barres d'app : en-tête mobile 56 px, barre de navigation basse 64 px + safe-area, sidebar desktop 240 px.

### 1.6 Rayons

| Jeton | Valeur | Usage |
| --- | --- | --- |
| `rounded-sm` | 4 px | petites étiquettes |
| `rounded` / `rounded-md` | 6 px | boutons compacts, badges |
| `rounded-lg` | 8 px | **boutons, champs, éléments de liste** |
| `rounded-xl` | 12 px | **cartes, panneaux, modales** |
| `rounded-2xl` | 16 px | feuilles modales mobiles (haut), grandes cartes héros |
| `rounded-full` | 9999 px | pastilles d'icônes, avatars, chips, switches |

### 1.7 Ombres

| Jeton | Valeur | Usage |
| --- | --- | --- |
| `shadow-xs` | `0 1px 2px 0 rgb(0 0 0 / 0.05)` | champs au repos, éléments plats |
| `shadow-sm` | `0 1px 3px 0 rgb(0 0 0 / 0.1), 0 1px 2px -1px rgb(0 0 0 / 0.1)` | cartes |
| `shadow-md` | `0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1)` | dropdowns, toasts |
| `shadow-lg` | `0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1)` | modales |
| `shadow-focus` | `0 0 0 3px rgba(59, 99, 224, 0.35)` | anneau de focus (focus-visible) |

En thème sombre : remplacer les ombres par une bordure `dark-border` + `shadow-none` (les ombres noires sont invisibles).

### 1.8 Icônes

- **Bibliothèque recommandée** : **Lucide React** (`lucide-react`), style trait 1.75–2 px, tailles standardisées `16 / 20 / 24 px` (classe `size-4 | size-5 | size-6`).
- Règles : icône seule = toujours accompagnée d'un `aria-label` ou d'un `title` ; icône décorative = `aria-hidden="true"`.
- Palette d'icônes : `neutral-500` par défaut, `primary-500` pour l'élément actif, `positive-500`/`negative-500` pour les montants.
- Jamais d'emoji comme icône fonctionnelle.

### 1.9 Configuration Tailwind (référence d'implémentation)

Mapping direct des jetons ci-dessus :

```ts
// tailwind.config.ts (extraits clés — le Senior Developer complète)
theme: {
  extend: {
    colors: {
      primary: { 50:'#EEF4FF',100:'#DCE7FF',200:'#BCD0FF',300:'#8FAEFF',400:'#5B85F7',500:'#3B63E0',600:'#2E4FC7',700:'#253FA3',800:'#1F3482' },
      positive: { 100:'#DCFCE7',500:'#16A34A',600:'#15803D' },
      negative: { 100:'#FEE2E2',500:'#DC2626',600:'#B91C1C' },
      warning:  { 100:'#FEF3C7',500:'#D97706' },
      info:     { 100:'#CFFAFE',500:'#0891B2' },
      neutral:  { 0:'#FFFFFF',50:'#F8FAFC',100:'#F1F5F9',200:'#E2E8F0',300:'#CBD5E1',400:'#94A3B8',500:'#64748B',600:'#475569',700:'#334155',800:'#1E293B',900:'#0F172A' },
      cat: { 1:'#3B63E0',2:'#16A34A',3:'#D97706',4:'#7C3AED',5:'#0891B2',6:'#DB2777',7:'#65A30D',8:'#EA580C' },
      surface: 'var(--surface)', bg: 'var(--bg)', border: 'var(--border)', 'text-main': 'var(--text-main)', 'text-muted': 'var(--text-muted)',
    },
    boxShadow: { focus: '0 0 0 3px rgba(59,99,224,0.35)' },
    borderRadius: { xl: '12px', '2xl': '16px' },
    fontFamily: { sans: ['Inter', 'system-ui', '-apple-system', '"Segoe UI"', 'Roboto', 'sans-serif'] },
    screens: { xs: '400px', sm: '640px', md: '768px', lg: '1024px', xl: '1280px', '2xl': '1536px' },
  },
}
```

Thème sombre via variables CSS sur `:root` / `.dark` (`--surface`, `--bg`, `--border`, `--text-main`, `--text-muted`) + `darkMode: 'class'`.

---

## 2. Composants

Tous les composants : états **défaut / survol / focus-visible / actif / désactivé / chargement / erreur** le cas échéant.

### 2.1 Boutons

| Variante | Style | Usage |
| --- | --- | --- |
| **Primaire** | bg `primary-500`, texte blanc, `rounded-lg`, hover `primary-600`, press scale 0.98 | action principale d'un écran (1 max par zone) |
| **Secondaire** | bg blanc (clair) / `dark-surface` (sombre), bordure `neutral-300`, texte `neutral-800`, hover bg `neutral-50` | actions secondaires |
| **Tonique positif/négatif** | bg `positive-500` / `negative-500`, texte blanc | confirmer une suppression, valider un encaissement |
| **Ghost** | transparent, texte `neutral-600`, hover bg `neutral-100` | actions discrètes (annuler, voir plus) |
| **Icône seule** | 44×44 px, `rounded-lg`, hover bg `neutral-100` | recherche, paramètres, retour, fermer |
| **Destructif en texte** | texte `negative-500`, hover bg `negative-100` | « Supprimer » dans une carte, avant confirmation |

Tailles : `sm` 36 px (desktop dense) · `md` **44 px (défaut)** · `lg` 48 px (CTA mobile pleine largeur).
Largeur : pleine largeur (`w-full`) sur mobile pour toute action primaire d'un formulaire.
Chargement : le libellé reste, un `Loader2` (spin) remplace l'icône, `aria-busy="true"`, bouton `disabled`.
Focus : `focus-visible:shadow-focus` + `focus-visible:outline-none`.

### 2.2 Champs de formulaire

Structure générique : `label` visible (jamais de placeholder en guise de label) → champ → aide `text-sm text-neutral-500` → message d'erreur `text-sm text-negative-500` avec icône.

Champ standard : hauteur 44 px, `rounded-lg`, bordure `neutral-300`, bg blanc/`dark-surface`, padding `px-3`, texte `text-base` (16 px min mobile). Focus : bordure `primary-500` + anneau `shadow-focus`. Erreur : bordure `negative-500`, `aria-invalid="true"`, `aria-describedby` lié au message. Désactivé : bg `neutral-100`, texte `neutral-400`, `cursor-not-allowed`.

**Spécificités par type** :

- **Montant** : préfixe visuel `€` en `neutral-500` (espace `gap-2`), saisie au format `0,00` (virgule décimale française), `inputmode="decimal"`, `tabular-nums`, alignement `text-right` dans le champ, libellé « Montant (€) ». Sur les KPI, montant composé : valeur `text-2xl`/`text-3xl` font-bold + symbole `€` en `text-sm text-neutral-500`.
- **Date** : `type="date"` avec libellé explicite ; sur mobile alternative en feuille avec sélecteur natif. Format d'affichage partout : `jj/mm/aaaa`.
- **Catégorie** : champ en bouton-champ ouvrant un **sélecteur de catégorie** (cf. 2.8) ; valeur affichée = pastille couleur + libellé.
- **Fréquence** : liste déroulante native stylée (`select`) — hebdomadaire / mensuelle / trimestrielle / semestrielle / annuelle / personnalisée. Option « personnalisée » révèle un second champ (intervalle + unité).
- **Statut** : **segmented control** (2–3 boutons joints : `Payé` / `À payer` / `Prévu`) — radio group accessible, `role="radiogroup"`. Actif = bg `primary-500` texte blanc ; inactif = bg `neutral-100` texte `neutral-700`.
- **Recherche** : champ 44 px avec icône loupe à gauche, bouton d'effacement à droite dès qu'il y a une valeur ; `type="search"`.
- **Note/Description** : `textarea` 2–3 lignes, compteur optionnel `text-xs`.

Erreurs globales de formulaire : bandeau au-dessus du premier champ, bg `negative-100`, texte `negative-600`, icône, `role="alert"`.

### 2.3 Carte KPI (tableau de bord)

Composition :
```
┌──────────────────────────────────────┐
│ [icône 20px] Libellé            [?] │  ← ligne 1 : icône 32×32 pastille bg teinte 10%, label text-sm text-neutral-500
│                                      │
│ 1 234,50 €                           │  ← ligne 2 : montant text-2xl mobile / text-3xl desktop font-bold tabular-nums
│ ▲ +4,2 % vs mois dernier  · Prévu    │  ← ligne 3 : variation text-xs + étiquette état
└──────────────────────────────────────┘
```

- Carte : bg surface, `rounded-xl`, `shadow-sm`, `p-4`/`p-6`.
- Couleur du montant : `text-main` par défaut ; `positive-500` si revenu, `negative-500` si déficit. **Ne jamais teinter toute la carte.**
- Variation : flèche + signe + pourcentage + libellé (« vs mois dernier ») ; `positive-500` en hausse, `negative-500` en baisse, `neutral-500` si stable. La flèche seule ne suffit pas (signe + texte).
- Étiquette d'état : badge (2.6) — « Prévu » (info), « Payé » (positif), « À payer » (warning).
- **Mobile** : grille 2 colonnes (`grid-cols-2 gap-3`), cartes compactes ; le solde principal passe en pleine largeur au-dessus (`col-span-2`).
- **Desktop** : grille 4 colonnes (`grid-cols-4 gap-5`) ; la carte « Solde » peut prendre 2 colonnes si elle porte le graphique d'évolution.
- État vide : valeur `—` en `neutral-400` + lien d'action « Ajouter un revenu ».

### 2.4 Lignes de liste (revenus, dépenses, charges, crédits)

Une ligne = un élément. **Jamais de tableau sur mobile.**

```
[icône 36×36 pastille cat] Libellé                  120,00 €
                          Catégorie · 12/12/2026      Payé ▾
```

- Structure flex : gauche = pastille d'icône (36 px, bg couleur catégorie en teinte 10%, texte couleur 600) + colonne (titre `text-base` font-medium `neutral-800`, meta `text-xs text-neutral-500`) ; droite = montant `text-base`/`text-lg` font-semibold `tabular-nums` + badge de statut.
- Hauteur minimale de ligne : **56 px** (mobile 64 px si 2 lignes de meta). Clic sur la ligne = ouvrir le détail/édition.
- Séparateur : `border-b border-neutral-100` sur la dernière ligne de chaque groupe seulement ; sinon `gap-2` entre cartes.
- Groupement : par jour (titre de groupe `text-xs font-semibold uppercase tracking-wide text-neutral-500`) ou par mois sur les historiques.
- Montant : signe explicite `+` / `−` + libellé « Revenu »/« Dépense » dans les meta si le contexte est ambigu.
- Actions au swipe (mobile, optionnel P2) : jamais la seule voie d'accès — un menu « … » (44 px) doit toujours exister.
- Longueur : liste sur 1 écran = 8–12 lignes puis pagination « Charger plus » (bouton ghost pleine largeur) ou scroll infini avec `aria-live` discret. Pas de scroll infini sur les listes éditées.

### 2.5 Badges / étiquettes d'état

| Badge | Style | Usage |
| --- | --- | --- |
| Payé | bg `positive-100`, texte `positive-600` | statut payé, objectif atteint |
| À payer | bg `warning-100`, texte `warning-500` | échéance non réglée |
| Prévu | bg `primary-100`, texte `primary-700` | montant prévu non encore engagé |
| En retard | bg `negative-100`, texte `negative-600` | échéance dépassée |
| Neutre | bg `neutral-100`, texte `neutral-600` | brouillon, inactif |
| Info | bg `info-100`, texte `info-500` | note, prévision |

Taille : hauteur 22–24 px, `rounded-full`, `px-2.5`, `text-xs font-medium`. **Toujours un texte** (pas de pastille colorée seule).

### 2.6 Sélecteur de catégorie

- Forme : grille de cartes `grid-cols-3 sm:grid-cols-4 gap-3` dans une modale/feuille, ou `select` natif en alternative accessible.
- Chaque item : pastille carrée 40 px arrondie `rounded-xl` bg teinte 10% + icône teinte 600, libellé `text-xs` en dessous, 88 px de large min, cible ≥ 44 px.
- Sélection : bordure `primary-500` 2 px + fond `primary-50` + icône coche ; `aria-pressed="true"`.
- Premier item : « + Nouvelle catégorie » (ghost, pastille `neutral-100`, icône `Plus`).
- Recherche si > 12 catégories.

### 2.7 Modales et feuilles modales

**Desktop (≥ 768 px)** — modale centrée : `max-w-md` (confirmations) / `max-w-lg` (formulaires), `rounded-xl`, `shadow-lg`, padding `p-6`, overlay `rgba(15,23,42,0.45)`, fermeture par Échap + clic overlay + bouton fermer 44 px.
Structure : titre `text-xl` font-semibold → description `text-sm text-neutral-500` → corps → pied de modale (gauche : « Annuler » ghost ; droite : action primaire).

**Mobile (< 768 px)** — **feuille modale (bottom sheet)** : ancrée en bas, `rounded-t-2xl`, padding haut `p-5`, poignée visuelle (barre 36×4 `rounded-full` `neutral-300`, `aria-hidden`), hauteur maximale `85vh` avec scroll interne, overlay identique. Les formulaires longs utilisent la feuille plein écran (header collant avec Fermer + titre, corps scroll, pied collant avec le CTA).

**Fermeture** : focus piégé dans la modale (`focus-trap`), retour du focus à l'élément déclencheur, `role="dialog"` + `aria-modal="true"` + `aria-labelledby`.

### 2.8 Toasts / notifications

- Position : **bas de l'écran mobile** (au-dessus de la barre de navigation, `bottom-20`, centré) ; **en haut à droite du desktop**.
- Style : bg `neutral-900` (clair) / `dark-surface-2` bordé (sombre), texte blanc, `rounded-lg`, `shadow-md`, `px-4 py-3`, `text-sm`, max-width 380 px.
- Types : succès (icône `CheckCircle2` `positive-500`), erreur (`AlertCircle` `negative-500`), info (`Info` `info-500`), suppression avec **action « Annuler »** (lien `underline` blanc).
- Défaut : 4 s (erreur : 6 s, action : 8 s). Barre de progression discrète 2 px en bas.
- Empilement max 3 ; `role="status"` (succès/info) / `role="alert"` (erreur).
- Confirmation de suppression : **jamais un toast seul** — modale de confirmation (2.7) + toast « Annuler » ensuite.

### 2.9 État vide

Composition : icône illustrative 48 px (`neutral-300`) → titre `text-lg` font-medium → description `text-sm text-neutral-500` (1–2 lignes) → action primaire. Centré verticalement, `py-12`.
Variantes : première utilisation (« Bienvenue ! Ajoutez votre premier revenu »), liste vide suite à filtre (« Aucune dépense pour cette période » + bouton « Réinitialiser les filtres »), recherche sans résultat.

### 2.10 État de chargement

- **Squelette (Skeleton)** : préféré pour les listes et cartes — blocs `bg-neutral-100` (dark : `dark-surface-2`) `rounded-lg` reproduisant la forme du contenu, animation pulse `animate-pulse` (désactivée sous `prefers-reduced-motion`).
- Nombre de squelettes : 3 lignes de liste, 4 cartes KPI.
- Chargement de page (> 300 ms) : spinner centré 24 px + libellé « Chargement… ».
- Chargement de soumission : bouton en état chargement (2.1), jamais de spinner plein écran.
- Aucun écran ne doit « clignoter » : le squelette s'affiche dès le départ de la requête.

### 2.11 Messages d'erreur

Trois niveaux :
1. **Champ** : bordure rouge + message sous le champ (2.2).
2. **Bloc/formulaire** : bandeau `negative-100` `role="alert"` au-dessus du formulaire.
3. **Page/écran** : carte centrée — icône `AlertTriangle` 40 px `warning-500` → titre « Une erreur est survenue » → détail technique repliable (`text-xs` `neutral-500`) → boutons « Réessayer » (primaire) et « Retour au tableau de bord » (ghost).
4. **Réseau/hors ligne** : bandeau persistant en haut, bg `warning-100` texte `warning-500` : « Hors ligne — vos modifications seront synchronisées » (repli en `neutral-100` + icône WifiOff).

### 2.12 Écrans de connexion / inscription

- **Composition** : plein écran, logo/nom « BudgetPerso » centré en haut (`text-2xl` font-bold, point en `primary-500`), carte de formulaire centrée (`max-w-sm`, `rounded-xl`, `p-6`), puis lien secondaire, puis mentions discrètes (`text-xs neutral-500`).
- **Champs** : E-mail (`type="email"`, autocomplete), Mot de passe (icœil d'affichage/masquage 44 px, `autocomplete="current-password"`/`"new-password"`), confirmation sur inscription.
- **Actions** : CTA pleine largeur « Se connecter » / « Créer mon compte » ; lien « Mot de passe oublié ? » (`text-sm primary-500`) ; séparateur « ou » ; bouton secondaire pleine largeur « Continuer avec Google » (icône à gauche).
- **États** : erreur globale de connexion (`role="alert"` : « E-mail ou mot de passe incorrect »), compte non confirmé (message info), chargement du CTA.
- **Inscription** : mentions « Vos données restent privées et ne sont jamais partagées » (`text-xs`, icône `Lock`).
- Mobile : clavier — champs `text-base` (16 px) pour éviter le zoom, CTA collant en bas si le clavier est ouvert.

---

## 3. Graphiques (Recharts)

### 3.1 Style général

- Familles : `LineChart`/`AreaChart` (évolution), `BarChart` (comparaisons), `PieChart`/`RadialBarChart` (répartition).
- Grille : `CartesianGrid` `strokeDasharray="3 3"`, couleur `neutral-200` (clair) / `#243049` (sombre), **horizontale uniquement**.
- Axes : `tick` `text-xs` `neutral-500`, `axisLine={false}`, `tickLine={false}`. Axe Y : formatter montant court (`1,2 k€`, `12 k€`). Axe X : mois abrégés en français (`janv.`, `févr.`, …).
- Légende : personnalisée (pas `Legend` natif) en wrap, `text-sm`, pastille 10 px + libellé ; en mobile, légende sous le graphique ou en chips scrollables horizontalement.
- Animations : `isAnimationActive` vrai, durée **600 ms**, easing doux ; désactivé si `prefers-reduced-motion`.
- Hauteur : mobile 180–200 px, desktop 260–320 px. `ResponsiveContainer width="100%"` obligatoire.

### 3.2 Courbes (évolution solde / épargne)

- Épaisseur 2.5 px, `type="monotone"`, `dot={false}` (points visibles seulement sur le desktop au survol : `activeDot r=4`).
- Dégradé de remplissage pour les `AreaChart` : opacité 0.18 → 0.02 vers le bas, teinte de la série.
- Séries : solde `primary-500`, épargne `positive-500`, prévision = même teinte en `strokeDasharray="6 4"` + opacité 0.7.
- Ligne de référence « 0 » si négatif possible : `neutral-400` 1 px.

### 3.3 Barres (comparaison mensuelle prévu/payé)

- Rayon supérieur des barres : `radius={[4,4,0,0]}`.
- **Prévu vs Payé** : barres côte à côte (`Bar` jumelées, `barSize` mobile 12 px / desktop 20 px) — Prévu = `primary-200` (ou hachuré), Payé = `primary-500`. Toujours la même convention partout dans l'app.
- Barres empilées (répartition catégories) : utiliser `cat-1…cat-8`.
- Valeur au-dessus de la barre : optionnelle desktop (`text-xs` `neutral-600`), masquée mobile (voir tooltip).

### 3.4 Camemberts / donuts (répartition par catégorie)

- **Préférer le donut** (`innerRadius="60%" outerRadius="85%"`) : le centre affiche le total (`text-2xl` font-bold) + libellé (`text-xs neutral-500`).
- `paddingAngle={1}`, `stroke="var(--surface)"` 2 px pour séparer les parts.
- Ordre décroissant des parts ; part < 5 % regroupée en « Autres » (`neutral-400`).
- **Mobile** : ne pas afficher le camembert seul — toujours accompagné de la **légende en liste** (pastille + libellé + montant + %), qui devient le composant principal ; donut réduit à 160 px.
- Accessibilité : `role="img"` + `aria-label` résumé (« Répartition des dépenses de décembre : Logement 42 %, Courses 18 %… ») ; chaque segment atteignable au focus clavier (tooltip persistant).

### 3.5 Tooltips

- Style : bg `neutral-900` (clair) / `dark-surface-2` bordé (sombre), texte blanc, `rounded-lg`, `px-3 py-2`, `shadow-md`, `text-sm`, flèche discrète.
- Contenu : ligne 1 = libellé (`font-medium`), lignes suivantes = pastille 8 px + label + montant `tabular-nums` aligné à droite ; total en `border-t` si > 1 série.
- Délai d'apparition 0 (immediate) sur mobile, 80 ms sur desktop ; ne jamais couvrir le point actif (décalage `cursor={{ fill: 'transparent' }}` + `offset`).
- Mobile : tooltip déclenché au **tap** (et persistent jusqu'au tap ailleurs), pas seulement au survol.

### 3.6 Lisibilité mobile

- Maximum 4 séries affichées simultanément ; au-delà : sélection par chips (« Tous » + 3 premières + « Autres »).
- Espacer les ticks X : afficher 1 tick sur 2 sous 400 px.
- Aucun texte de graphique < 12 px.
- Chaque graphique précède d'un titre (`text-lg` font-semibold) + période (`text-sm neutral-500`) et est suivi d'un résumé textuel pour lecteur d'écran (`sr-only` ou détails repliables « Voir les chiffres » — tableau simple masqué visuellement, jamais un tableau visible sur mobile).

---

## 4. Écrans et parcours

Ordre des blocs = ordre d'arrivée visuelle. **M** = mobile, **D** = desktop.

### 4.1 Connexion / Inscription
Voir 2.12. Parcours : ouverture app → (déjà connecté ?) → tableau de bord / connexion.

### 4.2 Tableau de bord (`/`)
1. **En-tête** : salutation + période (« Décembre 2026 ») + sélecteur de mois (chevrons ‹ ›) + action « + Ajouter » (FAB mobile).
2. **Carte héros Solde** : solde disponible après charges, variation vs mois précédent, mini sparkline (D uniquement).
3. **Grille KPI** (M : 2 colonnes / D : 4 colonnes) : Revenus · Dépenses · Charges fixes · Reste à payer.
4. **Bloc « Prévu vs Payé »** : barres du mois en cours + légende (toujours distingués).
5. **Prochaines échéances** : 3–5 lignes (2.4) avec badge « À payer », lien « Tout voir ».
6. **Répartition des dépenses** : donut + légende-liste (M) / donut + légende (D).
7. **Épargne** : barre de progression du mois vers l'objectif principal (si objectifs créés).
8. **Dernières opérations** : 5 lignes + « Voir tout ».

M : tout en colonne unique ; D : colonne principale (blocs 2-4-6) + colonne latérale (5-7-8) sur grille `lg:grid-cols-3` avec `lg:col-span-2`.

### 4.3 Revenus (`/revenus`)
1. En-tête + bouton « + Revenu ».
2. Bandeau synthèse du mois : total revenus, nb d'entrées, montant récurrent.
3. Filtres (chip bar) : période · catégorie · récurrent/uniquement ponctuel.
4. Liste groupée par jour (2.4) — **pas de tableau**.
5. (D) colonne latérale : détail du revenu sélectionné / formulaire d'édition persistant.
- Formulaire (modale M / panneau D) : Montant · Libellé · Catégorie · Date · Fréquence · Statut · Note.

### 4.4 Dépenses (`/depenses`)
Même structure que Revenus, avec en plus :
- champ **Recherche** (libellé) collant sous l'en-tête ;
- filtres : période · catégorie · montant min/max (D) ;
- tri : date / montant ;
- indicateurs de budget par catégorie (mini barres) dans le bloc de synthèse si des budgets existent (P2).

### 4.5 Charges fixes & abonnements (`/charges`)
1. En-tête + « + Charge ».
2. **Synthèse** : total mensuel équivalent · total annuel · « À payer ce mois-ci ».
3. Liste en **cartes** (pas lignes fines) : nom + icône, montant + fréquence, badge statut (Payé/À payer), switch « Payé » toggle (44 px) pour marquer d'un geste, menu « … » (éditer/supprimer/dupliquer).
4. Sous-groupe « Prochaines échéances » (calendrier).
5. Avertissement double comptage : note info si une charge est aussi saisie en dépense.

### 4.6 Crédits (`/credits`)
1. En-tête + « + Crédit ».
2. Carte par crédit : nom, capital restant dû (montant héros), mensualité, taux (si saisi), **barre de progression** capital amorti %, badge « Prochaine échéance jj/mm ».
3. Évolution (D) : courbe du capital restant dû (AreaChart).
4. Détail (M : feuille) : tableau résumé mensualités → **seul endroit où un tableau est acceptable**, paginé et replié par défaut.

### 4.7 Calendrier financier (`/calendrier`)
- **M** : vue « agenda » par défaut — jour par jour, échéances en lignes compactes (badge couleur), jours vides réduits à un simple libellé ; bascule en haut (segmented : Agenda | Mois).
- **D** : grille mensuelle 7 colonnes (lun–dim) ; chaque case : date + 1–2 pastilles d'échéance + « +n » ; jour courant : anneau `primary-500`, aujourd'hui surligné bg `primary-50`/`primary-700` texte blanc.
- Légende : Revenu (positif) · Dépense · Charge à payer (warning) · Charge payée (positif).
- Bloc « Prochaines échéances » listé sous le calendrier dans les deux vues.

### 4.8 Statistiques (`/stats`)
1. En-tête : sélecteur de période (Mois / Trimestre / Année / Personnalisé) + comparateur (« vs mois précédent »).
2. **KPI** : dépenses totales, revenus totaux, taux d'épargne, dépense moyenne/jour.
3. Évolution (AreaChart : solde + épargne) — pleine largeur.
4. Comparaison mensuelle (BarChart prévu/payé).
5. Répartition par catégorie (donut + liste).
6. Totaux annuels (D : à côté ; M : sous les graphiques).
- M : un graphique par bloc, légendes en liste, hauteur 180 px. D : 2 colonnes pour les blocs 4 et 5.

### 4.9 Épargne & objectifs (`/epargne`)
1. En-tête + « + Objectif ».
2. Synthèse : total épargné · objectif global · taux.
3. **Cartes objectifs** : nom, montant épargné / cible, **barre de progression** (h 8 px, `rounded-full`, `positive-500`, reste `neutral-100`), % en texte à côté de la barre (jamais la couleur seule), échéaire estimée, bouton « Alimenter » (primaire sm).
4. Objectif atteint : barre 100 % + badge « Atteint » positif + confetti discrète optionnelle (1 fois, désactivable, `prefers-reduced-motion` respecté — sinon simple badge).
5. Courbe d'évolution de l'épargne (D).

### 4.10 Paramètres & export (`/parametres`)
Sections en cartes avec titre + description, lignes de réglage 56 px :
1. **Profil** : nom, e-mail, avatar.
2. **Apparence** : thème (Clair / Sombre / Système — segmented).
3. **Catégories** : liste + réordonner (D) + ajouter/éditer/supprimer avec couleur.
4. **Devise & format** : EUR, format jj/mm/aaaa.
5. **Données** : Export JSON, Export CSV, Import (zone de dépôt + confirmation), Réinitialiser (destructif, modale).
6. **Sécurité** : déconnexion, changer le mot de passe.
7. **À propos** : version, mentions.

---

## 5. Navigation

### 5.1 Desktop (≥ 1024 px) — barre latérale

- Sidebar fixe gauche, largeur **240 px**, bg surface, bordure droite `neutral-200`, pleine hauteur.
- Haut : logo « BudgetPerso » + bascule thème.
- Entrées (icône 20 px + libellé `text-sm`, hauteur 40 px, `rounded-lg`, gap `px-3`) :
  Tableau de bord · Revenus · Dépenses · Charges · Crédits · Calendrier · Statistique · Épargne · Paramètres.
- Actif : bg `primary-50`, texte `primary-700`, icône `primary-500` + barre latérale 3 px `primary-500` à gauche (position `relative`).
- Survol : bg `neutral-100`. Focus : anneau focus.
- Bas : bloc utilisateur (avatar + nom + déconnexion).
- 1024–1279 px : replier en **icônes seules** (72 px, tooltips) si le contenu principal devient étroit ; au-dessous de 1024 : navigation basse.

### 5.2 Mobile / tablette (< 1024 px) — navigation basse

- Barre fixe en bas : hauteur **64 px** + `env(safe-area-inset-bottom)`, bg surface + bordure haute, `z-50`.
- **5 entrées maximum** (choix) : **Accueil · Dépenses · [+ Ajouter] · Calendrier · Plus**.
  - `+ Ajouter` = bouton central primaire circulaire 56 px, légèrement surélevé (`-translate-y-3`), qui ouvre une **feuille de choix** : Revenu · Dépense · Charge · Objectif.
  - `Plus` = feuille avec le reste : Revenus, Charges, Crédits, Statistiques, Épargne, Paramètres.
- Item : icône 24 px + libellé `text-[11px]`, hauteur cible ≥ 56 px. Actif : icône/texte `primary-500` + pastille point sous l'icône. Inactif `neutral-500`.
- Accessibilité : `role="navigation"`, `aria-current="page"`.
- En-tête mobile : 56 px, titre centré `text-lg` font-semibold, actions à droite (recherche, …), bouton retour 44 px à gauche si sous-page. Barre de titre `sticky top-0` avec `backdrop-blur` + bordure basse au scroll.

### 5.3 Fil d'Ariane et retour arrière

- Desktop : fil d'Ariane discret au-dessus du titre (`text-sm neutral-500`, séparateur `/`) uniquement pour les sous-pages (détail d'objectif, paramètres).
- Mobile : **flèche retour** systématique sur toute page ouverte depuis une autre page ; `history.back()` ; retour au scroll préservé dans les listes.
- Échap revient en arrière dans les feuilles/modales.

---

## 6. Responsive

### 6.1 Points de rupture

| Jeton | Seuil | Cible |
| --- | --- | --- |
| `xs` | 400 px | petits smartphones (360–399 px gérés en base, `xs` pour ajustements fins) |
| `sm` | 640 px | grands smartphones / paysage |
| `md` | 768 px | tablettes portrait → modales centrées, formulaires 2 colonnes |
| `lg` | 1024 px | **passage à la sidebar desktop** + grilles 2 colonnes |
| `xl` | 1280 px | desktop large, conteneur max 1120 px |
| `2xl` | 1536 px | très grand écran : conteneur centré `max-w-[1120px]`, pas d'élargissement infini |

Base 360 px : tout doit tenir sans scroll horizontal. Conteneur principal : `max-w-[1120px] mx-auto`.

### 6.2 Comportement par zone (360 → 1920)

| Zone | 360–639 | 640–767 | 768–1023 | 1024–1279 | 1280+ |
| --- | --- | --- | --- | --- | --- |
| Navigation | basse 5 entrées | basse | basse | sidebar 240 px | sidebar 240 px |
| En-tête | 56 px, titre centré, retour | idem | idem | barre d'app 64 px dans le contenu | idem |
| Grille KPI | 2 cols (solde full) | 2–4 cols | 4 cols | 4–6 cols | 4–6 cols |
| Listes | lignes 64 px, 1 col | 1 col | 1 col + colonne détail | 2 col (liste + détail) | 2 col |
| Graphiques | h 180 px, 1 par bloc, légende-liste | idem | h 240 px | h 280 px, 2 par ligne | h 300 px, 2 par ligne |
| Formulaires | 1 col, CTA collant pleine largeur | 1 col | modale centrée, 2 cols | panneau latéral ou modale | idem |
| Modales | bottom sheet plein écran | bottom sheet | modale centrée | centrée | centrée |
| Tableaux (crédits) | repliés, 1 col | repliés | repliés | visibles | visibles |
| Padding page | px-4 | px-4 | px-6 | px-6 | px-8 |

### 6.3 Règles transverses

- Aucun contenu interactif < 44×44 px (icônes : zone de clic 44 px autour d'une icône 20–24 px).
- Texte min. 14 px (12 px réservé aux métadonnées et badges).
- Pas de hover indispensable : tout est cliquable/tapable sans survol.
- Paysage smartphone : pas de mise en page spécifique à moins d'un problème réel ; les feuilles restent en bas.
- Zoom navigateur 200 % sans perte de fonction.

---

## 7. Micro-interactions

| Contexte | Comportement | Durée |
| --- | --- | --- |
| Bouton pressé | `scale-[0.98]` + bg hover | 100 ms ease-out |
| Apparition d'écran | fade + `translate-y-1` → 0 | 150 ms ease-out |
| Feuille modale | slide-up depuis 100 % + overlay fade | 200 ms `cubic-bezier(0.32,0.72,0,1)` |
| Modale desktop | fade + scale 0.97 → 1 | 150 ms |
| Toast | slide-in (bas ou droite) + fade | 200 ms |
| Barre de progression | largeur anime vers la valeur | 500 ms ease-out |
| Graphiques | animation d'entrée Recharts | 600 ms |
| Changement de montant | transition couleur `text` (positif/négatif) | 200 ms |
| Toggle « Payé » | knob slide + changement de badge | 150 ms |
| Feedback de saisie | le champ passe à la bordure `positive-500` 300 ms après validation locale puis revient | 300 ms |
| Écran vide → contenu | fade-in des squelettes → contenu | 150 ms |

**Règles** :
- Aucune animation ne retarde l'action de l'utilisateur (feedback immédiat, animation décorative derrière).
- `@media (prefers-reduced-motion: reduce)` : toutes les transitions → `transition: none`, squelettes sans pulse, graphiques sans animation.
- Pas de parallaxe, pas d'effet de scroll, pas d'animation en boucle.
- `active:` plutôt que `hover:` pour les retours tactiles.

---

## 8. Accessibilité — checklist

- [ ] Contrastes AA : texte normal ≥ 4.5:1, gros texte/icônes ≥ 3:1 (vérifier `neutral-500 #64748B` sur blanc = 4.76:1 ✓, `primary-500 #3B63E0` sur blanc = 5.4:1 ✓, blanc sur `positive-500 #16A34A` = 3.1:1 → **texte blanc sur positif en ≥ 18 px semibold uniquement, sinon utiliser `positive-600`** ; idem `negative-500`).
- [ ] Focus visible `shadow-focus` sur tout élément interactif, jamais `outline: none` sans remplacement.
- [ ] Navigation clavier : tabulation dans l'ordre visuel, Échap ferme modales/feuilles, focus piégé puis restitué.
- [ ] Cibles ≥ 44 px, espacement entre cibles adjacentes ≥ 8 px.
- [ ] Libellés de formulaire explicites, erreurs `aria-invalid` + `aria-describedby`, erreurs globales `role="alert"`.
- [ ] Aucune information portée par la seule couleur (toujours texte/icône + libellé) : prévu/payé, positif/négatif, statuts.
- [ ] Graphiques : `aria-label` résumé + équivalent textuel.
- [ ] Navigation : `aria-current="page"`, titres `h1` unique par écran, hiérarchie `h1 > h2 > h3`.
- [ ] Zones dynamiques (toasts, résultats de recherche) : `aria-live="polite"`.
- [ ] `lang="fr"` sur `<html>`, métadonnées PWA en français.
- [ ] Zoom 200 %, largeur 320 px sans scroll horizontal, mode paysage correct.

---

## 9. Critères d'acceptation

1. Tous les jetons de la §1 existent en configuration Tailwind (couleurs, rayons, ombres, échelle de police, breakpoints) ; aucune couleur hexadécimale en dur dans les composants.
2. Thème clair et sombre conformes à 1.1/1.2 et basculables depuis les paramètres + en-tête, choix persistant.
3. À 360 px : aucun scroll horizontal, tous les CTA visibles sans défilement profond, navigation basse opérationnelle avec 5 entrées.
4. Tout bouton/champ/toggle atteint 44 px de cible et expose un focus visible.
5. Chaque écran de la §4 existe avec ses blocs dans l'ordre spécifié, ses états vide / chargement / erreur.
6. Aucun tableau visible sur mobile hors section détail crédit repliée (§4.6).
7. Prévu et Payé toujours distingués par libellé + style, jamais par la seule couleur.
8. Graphiques Recharts conformes à la §3 (dont tooltip au tap, légende-liste mobile, `aria-label`).
9. Feuille modale sur mobile et modale centrée sur desktop, focus piégé, fermeture Échap/clic.
10. Toasts avec action « Annuler » sur suppression, jamais la seule confirmation d'une suppression.
11. `prefers-reduced-motion` neutralise animations et squelettes animés.
12. Interface 100 % française (libellés, dates jj/mm/aaaa, mois en français, unités €).

---

## 10. Notes d'implémentation (Senior Developer)

- Installer `lucide-react` (icônes) et `recharts` (graphiques) — seules dépendances UI supplémentaires. **Pas** de librairie de composants (Radix, MUI, shadcn…) sans accord de l'Orchestrator : les composants de la §2 sont codés maison sur Tailwind.
- Thème sombre : classe `dark` sur `<html>` + variables CSS `--surface/--bg/--border/--text-main/--text-muted`, `darkMode: 'class'`.
- Montants : fonctions de formatage centralisées (`Intl.NumberFormat('fr-FR', { style:'currency', currency:'EUR' })`), composant `<Montant value tone="positive|negative|neutral" />` réutilisé partout + classe utilitaire `.tabular` (`font-variant-numeric: tabular-nums`).
- Composants à créer (inventaire) : `Button`, `IconButton`, `Input`, `AmountInput`, `DateInput`, `Select`, `CategorySelect`, `SegmentedControl`, `Switch`, `Badge`, `Card`, `KpiCard`, `ListRow`, `BottomSheet`, `Modal`, `Toast`, `EmptyState`, `Skeleton`, `ErrorState`, `ProgressBar`, `PageHeader`, `BottomNav`, `Sidebar`, `Chart*` wrappers, `ConfirmDialog`.
- Composants à réutiliser tels quels entre écrans : `ListRow`, `Badge`, `KpiCard`, `BottomSheet`, `ProgressBar`.
- Zones d'écriture à coordonner : `tailwind.config.ts` et le fichier de tokens global sont écrits par le Senior Developer à partir de la §1.9 — cette spec est la référence, le code suit.
- Animations : classes utilitaires `transition-all duration-150 ease-out` + un seul fichier de keyframes si nécessaire ; aucune dépendance d'animation (pas de Framer Motion).
