# SPEC-MAJ-UI — Section « Application » (vérification de mise à jour)

Spec UI complémentaire à `design/SPEC-UI.md` (référence unique — ici uniquement les écarts et le détail de la section). Page `Parametres.tsx`, mission « bouton de mise à jour ». Rédigée le 2026-12-11, **mise à jour le 2026-12-12** : le flux technique a été refondu (v0.2.1) — la vérification compare la version installée à un fichier `version.json` publié, le service worker n'est plus un indicateur.

---

## 1. Emplacement

Nouvelle section **« Application »** dans la page Paramètres, insérée **après la carte « Sauvegarde » et avant la carte « À propos »**, dans le `<main>` existant (`space-y-4 lg:space-y-6`). Elle suit exactement le pattern des cartes existantes (SPEC-UI §4.10) :

```
PageHeader « Paramètres »
├─ Carte Apparence        (existant, inchangé)
├─ Carte Données          (existant, inchangé)
├─ Carte Sauvegarde       (existant, inchangé)
├─ Carte Application      ← NOUVEAU
└─ Carte À propos         (existant, voir §5)
```

Aucune autre section n'est modifiée. La carte n'est pas conditionnée (jamais masquée) : l'utilisateur doit toujours pouvoir voir la version et tenter une vérification.

## 2. Structure de la carte

```tsx
<Card as="section">
  <h2 className="flex items-center gap-2 text-lg font-semibold text-text-main">
    <Smartphone className="size-5 text-primary-500" aria-hidden="true" />
    Application
  </h2>
  <p className="mt-1 text-sm text-text-muted">
    Vérifiez qu’une nouvelle version de l’application est disponible.
  </p>
  <p className="mt-3 text-sm font-medium text-text-main">
    Version installée : <span className="tabular text-text-muted">
      {VERSION_APPLI}{DATE_BUILD_FR ? ` · construite le ${DATE_BUILD_FR}` : ''}
    </span>
  </p>
  <div className="mt-3">
    <Button variante="secondaire" …>Vérifier les mises à jour</Button>
  </div>
</Card>
```

- **Titre** : `h2` + icône Lucide `Smartphone` (alternatives acceptées : `RefreshCw`, `AppWindow` — une seule, `size-5`, `aria-hidden`, teinte `primary-500`, comme les autres sections).
- **Description** : `text-sm text-text-muted`, `mt-1`.
- **Ligne version** : motif identique à la ligne « Dernière sauvegarde exportée » de la carte Sauvegarde — label `text-sm font-medium text-text-main`, valeur dans un `<span className="tabular text-text-muted">` : `VERSION_APPLI` (`src/version.ts`) puis, si `DATE_BUILD_FR` est non vide (`formateDateBuild(DATE_BUILD)`, sinon la version seule s'affiche), ` · construite le jj/mm/aaaa`. Exemple complet : **« Version installée : 0.2.1 · construite le 12/12/2026 »**. Jamais de valeur en dur dans le JSX.
- **Bouton** : composant `Button` existant (`src/components/Button.tsx`), variante **`secondaire`** (la variante `primaire` est déjà utilisée par « Exporter en JSON » dans la carte Données — 1 seul primaire par zone, SPEC-UI §2.1), taille **`md`** (44 px), icône gauche `RefreshCw` (`lucide-react`), `onClick={verifieMiseAJour}` (fonction déjà codée).
- Espacements internes : `mt-3` / `mt-4` (échelle 4 px), carte gérée par `Card`.

## 3. États du bouton (composant `Button`, SPEC-UI §2.1)

| État | Déclencheur | Visuel | Attributs |
| --- | --- | --- | --- |
| **Normal (repos)** | `verifEnCours === false` | variante secondaire, icône `RefreshCw` à gauche, libellé « Vérifier les mises à jour », hover `bg-black/5` / `dark:hover:bg-white/10`, pressé `scale-[0.98]` | focus-visible : `shadow-focus` + `outline-none` (déjà dans le composant) |
| **Vérification en cours** | `verifEnCours === true` | `Loader2` `animate-spin` remplace l'icône, **libellé inchangé**, opacité `disabled:opacity-60`, `cursor-not-allowed` | `chargement` (→ `disabled` + `aria-busy="true"`) ; désactivé pendant toute la durée de `verifieMiseAJour()` = le fetch de `version.json` (`cache: 'no-store'` + paramètre anti-cache) |
| **Désactivé** | uniquement pendant la vérification (état ci-dessus) | idem | ne jamais désactiver le bouton après un résultat : hors ligne, échec de lecture ou version publiée illisible sont **réessaisables** d'un clic |
| **Après résultat** | retour à `verifEnCours === false` | identique au repos, prêt pour une nouvelle tentative | le feedback du résultat passe par le toast (§4), pas par le bouton |

Aucun quatrième état visuel permanent (pas de libellé « À jour » figé dans le bouton) : l'état est porté par le toast, conformément aux sections existantes qui n'utilisent que des toasts pour leur retour.

## 4. Feedback des états de `src/miseAJour.ts`

Feedback **exclusivement par toast** via `useToast().afficheToast` (déjà câblé dans `verifieMiseAJour`) — SPEC-UI §2.8 : mobile `bottom-20` centré, desktop haut-droite, `shadow-md`, `role="status"` (succès/info) / `role="alert"` (erreur), durée 4 s (erreur 6 s).

Résolution : `chargeVersionPubliee()` lit `./version.json` (hors cache), `resoutEtatMiseAJour()` compare à `VERSION_APPLI`.

| État (`EtatMiseAJour`) | Type toast | Message (codé dans `messageEtatMiseAJour`) | Comportement complémentaire |
| --- | --- | --- | --- |
| `a-jour` | `info` (`Info` `info-500`) | « Vous êtes à jour. » | aucun |
| `nouvelle-version` | `succès` (`CheckCircle2` `positive-500`) | « Mise à jour trouvée — application au frais… » | **toast affiché ~800 ms avant le rechargement** (`window.setTimeout(reload, 800)`): l'utilisateur doit avoir le temps de lire le message ; le rechargement emporte les toasts, d'où ce délai. Pas de modale, pas de bouton de confirmation — le clic EST la demande de l'utilisateur. |
| `hors-ligne` | `erreur` (`AlertCircle` `negative-500`) | « Impossible de vérifier : vous êtes hors ligne. Réessayez une fois connecté. » | bouton redevient cliquable |
| `echec` | `erreur` | « Impossible de vérifier les mises à jour pour le moment. Réessayez dans un instant. » | échec de lecture de `version.json` (réseau, HTTP, JSON, version publiée absente/invalide) alors que l'utilisateur est **en ligne** ; bouton redevient cliquable |
| `indisponible` | `erreur` | « Mise à jour automatique indisponible dans ce navigateur. Fermez complètement l’application puis rouvrez-la. » | état **réservé** : aucun chemin courant ne le retourne (le cas « version illisible » est couvert par `echec`/`hors-ligne`) ; le message reste codé et couvert par les tests, sans écran dédié |

Le toast est la **seule** modification visuelle après une vérification : ne pas ajouter de bandeau, de badge ni de changement de libellé dans la carte (cohérence avec Export/Import qui n'affichent que des toasts).

## 5. Ligne version de la carte « À propos »

**Conforme (fait)** : la carte « À propos » ne contient plus de ligne de version en dur — la version n'apparaît qu'une fois, dans « Application ». Aucun contenu d'« À propos » n'est touché par la suite.

## 6. Responsive (360 → 1920)

| Point de rupture | Comportement |
| --- | --- |
| 360–639 px (base) | Carte pleine largeur (`px-4` de page). Bouton **pleine largeur** (`w-full`) pour une cible facile au pouce ; ligne version sur 1 ligne (version courte). |
| 640–767 px | Bouton `sm:w-auto` (largeur intrinsèque), s'aligne à gauche. |
| ≥ 768 px | Identique `sm` ; carte dans le conteneur `max-w-[1120px]`, padding `px-6` → `px-8` (déjà géré par le `<main>`). |
| ≥ 1024 px | Sidebar ; aucun changement spécifique. |

Aucune grille ni colonne spécifique : la carte suit le flux unique de la page. Aucun scroll horizontal à 360 px, zoom 200 % sans troncature (le libellé du bouton passe sur 2 lignes si besoin, `w-full` le gère).

## 7. Accessibilité

- [ ] Libellé accessible : le nom accessible du bouton est son texte **« Vérifier les mises à jour »** (pas d'`aria-label` distinct pour ne pas diverger du visible).
- [ ] Chargement : `aria-busy="true"` + `disabled` pendant la vérification (déjà portés par `Button chargement`), `Loader2` `aria-hidden`.
- [ ] Focus : anneau `focus-visible:shadow-focus` visible au clavier (déjà dans `Button`), jamais d'`outline:none` non remplacé.
- [ ] Cible ≥ 44 px : taille `md` (`h-11`) ✓ ; espacement ≥ 8 px avec les éléments voisins (`mt-3`) ✓.
- [ ] Icône `Smartphone`/`RefreshCw` décorative : `aria-hidden="true"` ; jamais d'emoji.
- [ ] Hiérarchie : `h1` de l'écran = `PageHeader`, cette section = `h2` (pas de saut de niveau).
- [ ] Retours d'état : toasts `role="status"` / `role="alert"` (§2.8) — aucune information portée par la seule couleur (les messages sont textuels).
- [ ] Contrastes : texte `text-text-main` / `text-text-muted` sur `Card` (jetons existants AA) ; bouton secondaire identique aux autres sections.
- [ ] Thème sombre : composants `Card`/`Button` gèrent `dark-*` — aucun style en dur.
- [ ] `prefers-reduced-motion` : le spin du `Loader2` est un indicateur fonctionnel (unique animation) ; aucune autre animation ajoutée.

## 8. Notes pour l'implémentation (Senior Developer)

- Composants réutilisés tels quels : `Card`, `Button`, `useToast` — **aucun nouveau composant**.
- Dépendances : `Smartphone` + `RefreshCw` depuis `lucide-react` (déjà installé).
- Données d'affichage : `VERSION_APPLI`, `DATE_BUILD` et `formateDateBuild()` (`src/version.ts`) ; logique : `chargeVersionPubliee` / `resoutEtatMiseAJour` / `messageEtatMiseAJour` (`src/miseAJour.ts`) ; `verifieMiseAJour()` (`Parametres.tsx`) — rien à changer côté UI, seul le JSX de la carte est concerné.
- Vérification : `npm run build` (+ tests existants) ; tester manuellement les 5 messages de toast : clic en ligne à jour, version publiée différente (observer le toast puis le rechargement après ~800 ms), navigateur hors ligne (`hors-ligne`), `version.json` inaccessible/en ligne (`echec`).

## 9. Critères d'acceptation

1. Carte « Application » visible entre « Sauvegarde » et « À propos », dans les deux thèmes, de 360 px à 1920 px.
2. Ligne de version = `Version installée : <VERSION_APPLI> · construite le <jj/mm/aaaa>` (date masquée si absente ; plus aucune valeur de version en dur dans la page).
3. Clic sur « Vérifier les mises à jour » : bouton en chargement (spinner, `aria-busy`, désactivé le temps du fetch de `version.json`) puis exactement un toast correspondant à l'état résolu, messages littéralement identiques.
4. `nouvelle-version` : le toast « Mise à jour trouvée — application au frais… » reste lisible ~800 ms avant le rechargement de la page.
5. Après chaque résultat non rechargé, le bouton redevient cliquable.
6. Focus clavier visible, cible 44 px, libellé lisible par lecteur d'écran, `h2` unique pour la section.
7. Aucune autre section ni aucun autre écran modifié.
