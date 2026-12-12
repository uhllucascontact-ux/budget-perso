# Modèle financier — BudgetPerso

Référence unique pour l'implémentation et les tests. Toute divergence entre le code et ce
document est un bug de code.

Version : 1.0 — 2026-12-11 — validé pour implémentation par l'Orchestrator.

---

## 0. Périmètre, conventions et terminologie

### 0.1 Décisions structurantes

| # | Décision | Justification |
| --- | --- | --- |
| D1 | **Un seul compte bancaire** par utilisateur (voir §7.6). | L'application gère le *budget personnel* (combien je peux dépenser), pas la consolidation multi-banques. Les virements inter-comptes créeraient un double comptage (sortie + entrée) à neutraliser. Le schéma prévoit une table `comptes` (1 ligne/user) pour évoluer plus tard sans casser le modèle. |
| D2 | **L'épargne est un « pot » virtuel** (argent réservé), **pas** un transfert bancaire. | Un versement épargne **ne modifie pas** le solde bancaire réel : l'argent reste sur le compte, il devient simplement « non dépensable ». C'est le modèle le plus intuitif pour un compte unique et il rend `solde bancaire` comparable au relevé de banque réel. |
| D3 | **Seules les occurrences « payées » comptent dans le solde.** Une charge/un crédit/un revenu récurrent ne compte jamais directement ; seules ses échéances payées sont des mouvements d'argent. | C'est l'unique règle anti-double-comptage : une seule source de vérité pour chaque mouvement. |
| D4 | **Le solde et les statistiques sont toujours *calculés***, jamais stockés en dur. | Toute modification/suppression se répercute automatiquement et sans incohérence possible (voir §6). |

### 0.2 Terminologie stricte : prévu / programmé / payé / réel

| Terme | Définition | Exemple |
| --- | --- | --- |
| **Prévu** | Montant total *attendu* sur une période : ponctuel planifié + échéances programmées, qu'elles soient payées ou non. | « 2 900 € de revenus prévus en février ». |
| **Programmé** | Échéance *générée par une récurrence* (la concrétisation d'un prévu récurrent). `programmé ⊂ prévu`. | « Le loyer du 5 est programmé ». |
| **Payé** | Statut d'un mouvement/échéance dont l'argent a réellement bougé (date de paiement enregistrée). | « Loyer du 5 : payé le 2026-02-05 ». |
| **Réel** | Agrégat des montants **payés** sur une période. C'est ce qui affecte le solde. | « Revenus réels de février = 2 500 € ». |

**Invariants fondamentaux** (toujours vrais, testables) :

```
Pour une période donnée :
  prévu   = payé + en_attente + ignoré        (échéances récurrentes)
  prévu   = payé + prévu_non_payé             (mouvements ponctuels)
  réel    = payé                              (par définition)
  solde   = f( mouvements payés uniquement )  (jamais de prévu dans le solde)
```

### 0.3 Conventions techniques

- **Dates** : type `DATE` (pas d'heure), date civile locale de l'utilisateur, format `AAAA-MM-JJ`.
  « Un jour » = date civile, donc aucun problème de fuseau horaire.
- **Montants** : `DECIMAL(12,2)`. Toute somme est arrondie à 2 décimales (arrondi au plus proche,
  moitié supérieure : `ROUND(x, 2)`). Les montants saisis sont toujours strictement positifs.
- **Monnaie** : `EUR` par défaut, mémorisée dans `comptes.monnaie` (aucune conversion).
- **Périodes** : un « mois » = mois civil (`AAAA-MM`). Le « mois en cours » est la période du
  tableau de bord par défaut.
- **Isolation utilisateur** : chaque ligne de chaque table porte `user_id` et est filtrée par
  RLS `user_id = auth.uid()` (les catégories prédéfinies, `user_id IS NULL`, sont lisibles par tous).

---

## 1. Entités et schéma de données logique

Toutes les tables sont transposables directement en SQL Supabase. `user_id` = `UUID` référençant
`auth.users`. Clés primaires `UUID`.

### 1.1 `comptes` — compte et solde de référence (singleton par utilisateur)

| Champ | Type | Contraintes | Description |
| --- | --- | --- | --- |
| `id` | UUID | PK | Identifiant |
| `user_id` | UUID | NOT NULL, **UNIQUE** | Propriétaire (1 compte/user en P0) |
| `nom` | TEXT | NOT NULL, défaut `'Compte principal'` | Libellé |
| `solde_initial` | DECIMAL(12,2) | NOT NULL, défaut `0` | Solde bancaire réel à `date_reference` |
| `date_reference` | DATE | NOT NULL | Date à laquelle `solde_initial` est vrai |
| `monnaie` | CHAR(3) | défaut `'EUR'` | Code monnaie |
| `seuil_journee_charge` | DECIMAL(12,2) | NULL | Seuil d'alerte « forte charge » (§4.3). NULL → défaut calculé (40 % du revenu mensuel moyen) |
| `created_at` | TIMESTAMPTZ | défaut now() | — |

### 1.2 `categories` — catégories prédéfinies + personnalisées

| Champ | Type | Contraintes | Description |
| --- | --- | --- | --- |
| `id` | UUID | PK | Identifiant |
| `user_id` | UUID | NULL (prédéfinie) ou valeur (personnalisée) | NULL = catégorie système |
| `type` | TEXT | NOT NULL, `'revenu'` \| `'depense'` | Sens de la catégorie |
| `nom` | TEXT | NOT NULL | Libellé |
| `icone` | TEXT | NULL | Référence d'icône |
| `couleur` | TEXT | NULL | Couleur hexadécimale |
| `est_predefinie` | BOOLEAN | défaut `false` | Marqueur |
| `created_at` | TIMESTAMPTZ | défaut now() | — |

- Contrainte d'unicité : `UNIQUE(user_id, type, nom)` — interdit deux catégories homonymes du même
  type pour un même utilisateur. Pour les prédéfinies (`user_id IS NULL`) : `UNIQUE(type, nom)`.
- Prédéfinies (seed) — exemples : revenu → `Salaire`, `Freelance`, `Remboursements`,
  `Exceptionnel`, `Autre revenu` ; dépense → `Alimentation`, `Logement`, `Transport`, `Santé`,
  `Loisirs`, `Autre dépense`.
- Une catégorie prédéfinie ne peut être ni modifiée ni supprimée. Une catégorie personnalisée ne
  peut être supprimée que si aucun mouvement ne la référence (sinon refus).

### 1.3 `revenus` — revenus ponctuels et récurrents (template)

| Champ | Type | Contraintes | Description |
| --- | --- | --- | --- |
| `id` | UUID | PK | Identifiant |
| `user_id` | UUID | NOT NULL, RLS | Propriétaire |
| `libelle` | TEXT | NOT NULL | Intitulé |
| `montant` | DECIMAL(12,2) | NOT NULL, `> 0` | Montant |
| `categorie_id` | UUID | FK → categories, NOT NULL | Catégorie |
| `est_recurrent` | BOOLEAN | NOT NULL, défaut `false` | Récurrent ou ponctuel |
| `frequence_unite` | TEXT | NULL, `'jours'`\|`'semaines'`\|`'mois'` | Unité (récurrent seulement) |
| `frequence_valeur` | INTEGER | NULL, `>= 1` | N (récurrent seulement) |
| `date_debut` | DATE | NOT NULL | Date ponctuelle OU 1re occurrence |
| `date_fin` | DATE | NULL | Fin de récurrence (optionnel) |
| `statut` | TEXT | NOT NULL, `'prevu'`\|`'paye'` | Ponctuel : prévu ou payé |
| `date_paiement` | DATE | NULL | Si `statut='paye'` |
| `est_exceptionnel` | BOOLEAN | défaut `false` | Revenu non récurrent par nature (prime…) |
| `created_at` | TIMESTAMPTZ | défaut now() | — |

- Ponctuel : `est_recurrent = false`, `date_debut` = la date du revenu, pas d'échéance.
- Récurrent : `est_recurrent = true` → génère des lignes dans `echeances_revenus` (§2).

### 1.4 `echeances_revenus` — occurrences générées d'un revenu récurrent

| Champ | Type | Contraintes | Description |
| --- | --- | --- | --- |
| `id` | UUID | PK | Identifiant |
| `user_id` | UUID | NOT NULL, RLS | Propriétaire |
| `revenu_id` | UUID | FK → revenus, NOT NULL | Template parent |
| `date_echeance` | DATE | NOT NULL | Date de l'occurrence |
| `montant` | DECIMAL(12,2) | NOT NULL, `> 0` | **Copie** du montant au moment de la génération |
| `statut` | TEXT | NOT NULL, `'en_attente'`\|`'paye'`\|`'ignore'` | État |
| `date_paiement` | DATE | NULL | Si `paye` |
| `created_at` | TIMESTAMPTZ | défaut now() | — |

- `montant` est un **snapshot** : modifier le montant du template `revenus` n'affecte que les
  échéances **futures**, jamais les échéances passées (intégrité historique, §6).

### 1.5 `depenses` — dépenses ponctuelles (une ligne = un mouvement)

| Champ | Type | Contraintes | Description |
| --- | --- | --- | --- |
| `id` | UUID | PK | Identifiant |
| `user_id` | UUID | NOT NULL, RLS | Propriétaire |
| `libelle` | TEXT | NOT NULL | Intitulé |
| `montant` | DECIMAL(12,2) | NOT NULL, `> 0` | Montant |
| `categorie_id` | UUID | FK → categories, NOT NULL | Catégorie |
| `date_depense` | DATE | NOT NULL | Date de la dépense |
| `statut` | TEXT | NOT NULL, `'prevu'`\|`'paye'` | Prévue ou payée |
| `date_paiement` | DATE | NULL | Si `paye` |
| `note` | TEXT | NULL | Note libre |
| `created_at` | TIMESTAMPTZ | défaut now() | — |

- Les dépenses ponctuelles **n'ont pas de récurrence** (les dépenses récurrentes sont des
  **charges**, §1.6). Une dépense « prévue » devient « payée » quand on enregistre le paiement ;
  on ne crée jamais une seconde ligne.

### 1.6 `charges` — charges fixes / abonnements (template récurrent)

| Champ | Type | Contraintes | Description |
| --- | --- | --- | --- |
| `id` | UUID | PK | Identifiant |
| `user_id` | UUID | NOT NULL, RLS | Propriétaire |
| `libelle` | TEXT | NOT NULL | Intitulé |
| `montant` | DECIMAL(12,2) | NOT NULL, `> 0` | Montant d'une occurrence |
| `categorie_id` | UUID | FK → categories, NOT NULL | Catégorie |
| `frequence_unite` | TEXT | NOT NULL, `'jours'`\|`'semaines'`\|`'mois'` | Unité |
| `frequence_valeur` | INTEGER | NOT NULL, `>= 1` | N |
| `date_debut` | DATE | NOT NULL | 1re occurrence |
| `date_fin` | DATE | NULL | Fin de récurrence |
| `actif` | BOOLEAN | défaut `true` | Désactivation (gèle la génération) |
| `created_at` | TIMESTAMPTZ | défaut now() | — |

### 1.7 `echeances_charges` — occurrences générées d'une charge

| Champ | Type | Contraintes | Description |
| --- | --- | --- | --- |
| `id` | UUID | PK | Identifiant |
| `user_id` | UUID | NOT NULL, RLS | Propriétaire |
| `charge_id` | UUID | FK → charges, NOT NULL | Template parent |
| `date_echeance` | DATE | NOT NULL | Date de prélèvement |
| `montant` | DECIMAL(12,2) | NOT NULL, `> 0` | Snapshot |
| `statut` | TEXT | NOT NULL, `'en_attente'`\|`'paye'`\|`'ignore'` | État |
| `date_paiement` | DATE | NULL | Si `paye` |
| `created_at` | TIMESTAMPTZ | défaut now() | — |

### 1.8 `credits` — crédits (prêt) : capital + mensualités

| Champ | Type | Contraintes | Description |
| --- | --- | --- | --- |
| `id` | UUID | PK | Identifiant |
| `user_id` | UUID | NOT NULL, RLS | Propriétaire |
| `libelle` | TEXT | NOT NULL | Intitulé |
| `capital_initial` | DECIMAL(12,2) | NOT NULL, `> 0` | Capital emprunté |
| `taux_annuel` | DECIMAL(6,4) | NOT NULL, défaut `0` | Ex. `0.0350` = 3,50 % |
| `duree_mois` | INTEGER | NOT NULL, `>= 1` | Nombre total de mensualités |
| `mensualite` | DECIMAL(12,2) | NOT NULL, `> 0` | Mensualité réelle (défaut = calculée, §5.1) |
| `date_debut` | DATE | NOT NULL | Date de la 1re mensualité |
| `statut` | TEXT | NOT NULL, `'en_cours'`\|`'termine'` | État |
| `created_at` | TIMESTAMPTZ | défaut now() | — |

### 1.9 `echeances_credits` — mensualités d'un crédit

| Champ | Type | Contraintes | Description |
| --- | --- | --- | --- |
| `id` | UUID | PK | Identifiant |
| `user_id` | UUID | NOT NULL, RLS | Propriétaire |
| `credit_id` | UUID | FK → credits, NOT NULL | Crédit parent |
| `date_echeance` | DATE | NOT NULL | Date de la mensualité |
| `mensualite` | DECIMAL(12,2) | NOT NULL, `> 0` | Snapshot |
| `statut` | TEXT | NOT NULL, `'en_attente'`\|`'paye'`\|`'ignore'` | État |
| `date_paiement` | DATE | NULL | Si `paye` |
| `crd_apres` | DECIMAL(12,2) | NULL | Capital restant dû **après** ce paiement (snapshot) |
| `created_at` | TIMESTAMPTZ | défaut now() | — |

### 1.10 `objectifs_epargne` — objectifs d'épargne

| Champ | Type | Contraintes | Description |
| --- | --- | --- | --- |
| `id` | UUID | PK | Identifiant |
| `user_id` | UUID | NOT NULL, RLS | Propriétaire |
| `libelle` | TEXT | NOT NULL | Intitulé (ex. « Vacances ») |
| `cible` | DECIMAL(12,2) | NOT NULL, `> 0` | Montant visé |
| `echeance_cible` | DATE | NULL | Date limite souhaitée (indicatif) |
| `created_at` | TIMESTAMPTZ | défaut now() | — |

### 1.11 `mouvements_epargne` — versements / retraits d'épargne

| Champ | Type | Contraintes | Description |
| --- | --- | --- | --- |
| `id` | UUID | PK | Identifiant |
| `user_id` | UUID | NOT NULL, RLS | Propriétaire |
| `objectif_id` | UUID | FK → objectifs_epargne, NULL | Objectif lié (optionnel) |
| `type` | TEXT | NOT NULL, `'versement'`\|`'retrait'` | Sens |
| `montant` | DECIMAL(12,2) | NOT NULL, `> 0` | Montant |
| `date_mouvement` | DATE | NOT NULL | Date |
| `statut` | TEXT | NOT NULL, `'prevu'`\|`'realise'` | Planifié ou réalisé |
| `libelle` | TEXT | NULL | Note |
| `created_at` | TIMESTAMPTZ | défaut now() | — |

- Un mouvement d'épargne **ne modifie pas le solde bancaire** (D2) : il décale seulement la
  frontière « dépensable / réservé ». Un retrait (statut `realise`) ré-injecte l'argent dans le
  disponible.

---

## 2. Règles de récurrence

### 2.1 Paramètres d'une récurrence

Une récurrence est entièrement définie par :

- `frequence_unite` ∈ {`jours`, `semaines`, `mois`}
- `frequence_valeur` = N ≥ 1
- `date_debut` = **première occurrence** (c'est aussi l'ancre de calcul)
- `date_fin` (optionnel) = dernière occurrence autorisée

**Fréquences prédéfinies** (simples presets de ce couple unité/valeur) :

| Fréquence | unité | N |
| --- | --- | --- |
| Hebdomadaire | semaines | 1 |
| Mensuelle | mois | 1 |
| Trimestrielle | mois | 3 |
| Semestrielle | mois | 6 |
| Annuelle | mois | 12 |
| Personnalisée | jours/semaines/mois | N quelconque (ex. tous les 2 jours, toutes les 3 semaines, tous les 2 mois) |

### 2.2 Jour ancre

Le **jour ancre** est `jour(date_debut)`, c'est-à-dire le jour du mois de la première occurrence.
Il **n'est jamais modifiable indépendamment** : pour prélever le 15 d'un mois, on fixe `date_debut`
au 15. Ce choix élimine toute ambiguïté (pas de « premier mois spécial »).

### 2.3 Algorithme exact de génération des échéances

Fonctions de base :

```
dernier_jour(mois, annee):
  si mois ∈ {1,3,5,7,8,10,12} → 31
  si mois ∈ {4,6,9,11}        → 30
  si mois = 2                 → bissextile(annee) ? 29 : 28

bissextile(a): a % 4 == 0 ET (a % 100 != 0 OU a % 400 == 0)

ajouter_mois(an, mois, n):
  total = an * 12 + (mois - 1) + n
  an'   = total // 12            (division entière)
  mois' = (total % 12) + 1
  → (an', mois')
```

Génération des occurrences d'un template T sur la fenêtre d'observation `[debut, fin]` :

```
occurences(T, debut, fin):
  R = []
  si T.unite ∈ {'jours','semaines'}:
      pas = T.valeur * (1 si 'jours' sinon 7)      # en jours
      d = T.date_debut
      k = 0
      tant que d <= fin:
          si T.date_fin est nulle OU d <= T.date_fin:
              si d >= debut: R.append(d)
          k += 1
          d = T.date_debut + k * pas jours         # addition calendaire exacte
  sinon:  # 'mois'
      (an0, mois0) = (annee(T.date_debut), mois(T.date_debut))
      k = 0
      (an, mois) = ajouter_mois(an0, mois0, k * T.valeur)
      tant que (an, mois) <= borne_haute(T, fin):
          jour = min( jour(T.date_debut), dernier_jour(mois, an) )
          d = date(an, mois, jour)
          si T.date_fin est nulle OU d <= T.date_fin:
              si d >= debut: R.append(d)
          k += 1
          (an, mois) = ajouter_mois(an0, mois0, k * T.valeur)
  retourner R
```

Précisions :

- `borne_haute(T, fin)` = `(annee(fin), mois(fin))`, ou si `date_fin` définie,
  `(annee(date_fin), mois(date_fin))`.
- Pour l'unité `mois`, **le mois de l'occurrence est toujours le mois cible** `(an, mois)` ;
  seul le **jour** est borné. Une échéance n'est donc **jamais reportée au mois suivant** : elle
  tombe le dernier jour du mois court (voir §2.4).
- Pour `jours`/`semaines`, le jour avance par pas exacts (aucune borne de mois).
- Ordre de sortie : chronologique croissant.

### 2.4 Mois courts et jour de prélèvement inexistant

Le jour est **borné** au dernier jour du mois, sans jamais sauter de mois.

Exemples (charge mensuelle, `date_debut` au 31) :

| Mois | Jour effectif | Raison |
| --- | --- | --- |
| Janvier | 31 | 31 jours |
| Février (non bissextile) | 28 | borné 31 → 28 |
| Février (bissextile) | 29 | borné 31 → 29 |
| Avril | 30 | borné 31 → 30 |
| Mai | 31 | 31 jours |

Exemple (charge **tous les 2 mois**, `date_debut` = 2026-01-31) :

| Mois cible | Occurrence |
| --- | --- |
| Janvier 2026 | 2026-01-31 |
| Mars 2026 | 2026-03-31 |
| Mai 2026 | 2026-05-31 |
| Juillet 2026 | 2026-07-31 |
| Septembre 2026 | 2026-09-30 (borné) |
| Novembre 2026 | 2026-11-30 (borné) |

### 2.5 Statut des échéances : payé / à payer / ignoré

Chaque échéance possède exactement l'un de ces statuts :

| Statut | Signification | Effet sur le solde | Effet sur « reste à payer » |
| --- | --- | --- | --- |
| `en_attente` | À payer | **non** | compté |
| `paye` | Payée (`date_paiement` renseignée) | **oui** (mouvement négatif pour charges/crédits, positif pour revenus) | non |
| `ignore` | Sautée/annulée (ex. abonnement suspendu) | **non** | non |

Invariant (§0.2) : `prévu = payé + en_attente + ignore`.

**Marquer une échéance « payée »** : on passe `statut = 'paye'` et on renseigne
`date_paiement` (défaut : aujourd'hui). **Aucune ligne de dépense n'est créée** : l'échéance est
elle-même le mouvement. C'est la règle anti-doublon entre charge et dépense (§6.1).

### 2.6 Date de fin et désactivation

- Une occurrence n'est générée que si `date_echeance <= date_fin` (quand `date_fin` est définie).
- `actif = false` gèle la génération des échéances **futures** (les échéances déjà générées et
  passées restent intactes).
- Une charge qui se termine en cours de mois : la dernière occurrence est la dernière
  `date_echeance <= date_fin`. Exemple : mensuelle jour 15, `date_fin` = 2026-03-10 → dernière
  occurrence le 15-02 (l'occurrence du 15-03 est postérieure à `date_fin`, non générée).

### 2.7 Matérialisation et régénération

- Les échéances sont **matérialisées** (lignes en base), pas calculées à la volée, afin de porter
  leur propre `montant` (snapshot) et `statut`.
- Quand un template change (montant, fréquence, date de fin), seules les échéances **futures**
  (`date_echeance >= aujourd'hui`) sont régénérées ; les échéances passées sont conservées telles
  quelles (intégrité historique).
- Le moteur de récurrence est **partagé** par les revenus récurrents, les charges et (mensualités
  des crédits, cas particulier de `mois`/N=1, §5).

---

## 3. Formules du tableau de bord

Toutes les formules sont exprimées pour le **mois M** (période affichée). Le « solde réel » S est
la valeur au moment du calcul (aujourd'hui).

Notations :

- `P(...)` = somme des montants dont `statut='paye'` (revenus) ou `'realise'` (épargne).
- `A(...)` = somme des montants dont `statut='en_attente'`.
- `I(...)` = somme des montants dont `statut='ignore'`.
- `[date ∈ M]` = filtre « date dans le mois M ».

### 3.1 Solde bancaire réel (S)

```
S = solde_initial
  + Σ P(revenus payés,     date_paiement > date_reference)
  + Σ P(echeances_revenus, date_paiement > date_reference)
  − Σ P(depenses payées,   date_paiement > date_reference)
  − Σ P(echeances_charges, date_paiement > date_reference)
  − Σ P(echeances_credits, date_paiement > date_reference)
```

- **L'épargne n'apparaît pas** (D2) : elle ne déplace pas d'argent sur le compte.
- Seuls les mouvements **strictement postérieurs à `date_reference`** sont sommés
  (`date_paiement > date_reference`, règle révisée le 2026-12-12 après usage réel : les opérations
  effectuées **jusqu'à** la date de référence — jour même inclus — sont **déjà incluses** dans
  `solde_initial`, qui représente le solde affiché par la banque à cette date. Un mouvement payé le
  jour même de `date_reference` ne déplace donc jamais le solde). Conséquence : enregistrer une
  opération déjà payée avant/courant `date_reference` ne modifie jamais S — elle apparaît dans les
  statistiques de son mois comme opération réelle.
- `date_paiement` est utilisée (pas `date_echeance`/`date_depense`) : un paiement tardif compte
  le jour où l'argent a réellement bougé. Pour un ponctuel `paye` sans `date_paiement`, on retient
  la date du mouvement elle-même.

### 3.2 Revenus du mois (réels vs prévus)

```
revenus_prévus(M)  = Σ depenses? non :
  = Σ revenus ponctuels [date_debut ∈ M]            (tous statuts)
  + Σ echeances_revenus [date_echeance ∈ M]         (tous statuts)

revenus_reels(M)   = Σ revenus ponctuels payés [date_paiement ∈ M]
                   + Σ echeances_revenus payées [date_paiement ∈ M]

reste_a_recevoir(M) = revenus_prévus(M) − revenus_reels(M)
```

### 3.3 Dépenses du mois (ponctuelles, payées vs prévues)

```
depenses_prévues(M) = Σ depenses [date_depense ∈ M]          (tous statuts)
depenses_payees(M)  = Σ depenses payées [date_paiement ∈ M]
depenses_restant(M) = depenses_prévues(M) − depenses_payees(M)
```

### 3.4 Total charges fixes du mois

```
charges_prévues(M) = Σ echeances_charges [date_echeance ∈ M]   (tous statuts)
charges_payees(M)  = Σ echeances_charges payées [date_paiement ∈ M]
charges_ignorées(M)= Σ echeances_charges ignorées [date_echeance ∈ M]   (informatif)
```

### 3.5 Charges restant à payer

```
charges_restant(M) = Σ echeances_charges en_attente [date_echeance ∈ M]
```

- Inclut les échéances **en retard** (`date_echeance < aujourd'hui` encore `en_attente`), car
  elles doivent encore être payées. Elles sont signalées visuellement « en retard ».
- Ne comprend **ni** les `paye` **ni** les `ignore`.

### 3.6 Crédits du mois (mensualités)

```
credits_prévus(M)  = Σ echeances_credits [date_echeance ∈ M]
credits_payés(M)   = Σ echeances_credits payées [date_paiement ∈ M]
credits_restant(M) = Σ echeances_credits en_attente [date_echeance ∈ M]
```

### 3.7 Argent disponible après charges (A)

```
A = S − charges_restant(M) − credits_restant(M)
```

Argent encore sur le compte après avoir payé tout ce qui reste dû ce mois-ci.

### 3.8 Épargne (E)

```
E = Σ mouvements_epargne 'versement' realise
  − Σ mouvements_epargne 'retrait'  realise
```

- E est **cumulatif** (toutes périodes confondues).
- Progression d'un objectif : `progression(o) = E_o / cible(o)`, où `E_o` = solde des mouvements
  liés à `o` (versements − retraits). Bornée à 100 %.

### 3.9 Argent dépensable théoriquement (D)

```
D = A − E
```

Argent réellement « libre » : après paiement des charges/crédits du mois **et** après avoir réservé
l'épargne constituée. Par construction D ≤ A.

### 3.10 Exemple chiffré complet

Contexte : `solde_initial = 2000 €`, `date_reference = 2025-12-31` (le solde affiché par la banque
au 31/12/2025 inclut déjà toute opération de cette date et des précédentes), aujourd'hui =
**2026-02-20**,
mois M = février 2026 (28 jours).

Revenus :
| Libellé | Type | Montant | Date | Statut |
| --- | --- | --- | --- | --- |
| Salaire | récurrent mensuel jour 1 | 2 500 € | 01-02 | payé |
| Freelance | ponctuel | 400 € | 15-02 | prévu |

Dépenses ponctuelles :
| Libellé | Montant | Date | Statut |
| --- | --- | --- | --- |
| Courses | 300 € | 10-02 | payé |
| Vêtements | 120 € | 20-02 | payé |
| Voyage | 600 € | 25-02 | prévu |

Charges fixes (mensuelles) :
| Libellé | Montant | Jour | Statut février |
| --- | --- | --- | --- |
| Loyer | 800 € | 5 | payé |
| Internet | 30 € | 10 | payé |
| Salle de sport | 40 € | 15 | en_attente (en retard) |
| Netflix | 15 € | 28 | en_attente |

Crédit :
| Libellé | Mensualité | Jour | Statut février |
| --- | --- | --- | --- |
| Prêt auto | 200 € | 20 | en_attente (CRD = 3 500 €) |

Épargne : versements réalisés cumulés = 150 € ; objectif « Vacances » cible 600 €.

**Calcul du solde S** (janvier + février payés uniquement) :

```
S = 2000
  + 2500 (salaire jan) + 2500 (salaire fév)         = +5000
  − 300  (courses jan)  − 300 (courses fév) − 120 (vêtements fév) = −720
  − 885  (charges jan : 800+30+40+15) − 830 (loyer+internet fév)  = −1715
  − 200  (crédit jan)
S = 2000 + 5000 − 720 − 1715 − 200 = 4365 €
```

Résultats du tableau de bord (février 2026) :

| Métrique | Formule | Valeur |
| --- | --- | --- |
| Solde bancaire réel | §3.1 | **4 365 €** |
| Revenus prévus | 2 500 + 400 | 2 900 € |
| Revenus réels | 2 500 | 2 500 € |
| Dépenses prévues | 300 + 120 + 600 | 1 020 € |
| Dépenses payées | 300 + 120 | 420 € |
| Charges prévues | 800 + 30 + 40 + 15 | 885 € |
| Charges payées | 800 + 30 | 830 € |
| Charges restant à payer | 40 + 15 | 55 € |
| Mensualités crédit restant | 200 | 200 € |
| Argent disponible après charges A | 4 365 − 55 − 200 | **4 110 €** |
| Épargne E | 150 | 150 € |
| Argent dépensable D | 4 110 − 150 | **3 960 €** |
| Progression objectif | 150 / 600 | 25 % |

Vérification d'absence de double comptage : le « Loyer 800 € » n'apparaît qu'une seule fois
(dans `charges`), jamais comme « dépense » ; le « Prêt auto 200 € » n'apparaît ni dans les charges
ni dans les dépenses.

---

## 4. Prévisions

### 4.1 Projection du solde mois par mois

Algorithme (déterministe) :

```
S_0 = S (solde réel aujourd'hui)
Pour chaque mois m de m+1 (mois prochain) jusqu'à l'horizon H (défaut 12 mois) :
    S_m = S_{m−1}
         + revenus_prévus(m)          # échéances récurrentes + ponctuels planifiés
         − depenses_prévues(m)        # dépenses ponctuelles planifiées (payées + prévues)
         − charges_prévues(m)         # toutes échéances de charges du mois (payé+attente+ignoré)
         − credits_prévus(m)          # mensualités du mois
         + retraits_epargne_prévus(m) # mouvements 'retrait' prevu du mois
         − versements_epargne_prévus(m) # mouvements 'versement' prevu du mois
```

Remarques :

- Pour les **mois futurs**, tout est « prévu » (on projette l'intégralité des échéances attendues,
  payées ou non). Pour le **mois en cours**, on repart du solde réel S (déjà figé) et on projette
  uniquement le reste à venir.
- Les échéances récurrentes sont générées pour chaque mois de la fenêtre via le moteur §2.
- On **n'invente aucun revenu** : seuls les revenus explicitement planifiés (ponctuels datés ou
  occurrences récurrentes) sont projetés. Un revenu `est_exceptionnel` n'apparaît dans la
  projection **que s'il est explicitement daté** ; jamais extrapolé.

### 4.2 Gestion des revenus irréguliers

- Un revenu **récurrent** est projeté à chaque occurrence (salaire, allocations…).
- Un revenu **irrégulier** (freelance, prime) est un ponctuel : il n'apparaît dans la projection
  que pour le mois où il est daté. `est_exceptionnel = true` le marque visuellement et l'exclut de
  tout calcul de « moyenne » (aucune moyenne n'alimente le solde : le solde n'est jamais extrapolé
  à partir de moyennes, uniquement à partir d'éléments planifiés explicites).

### 4.3 Signalement des journées à forte charge

- Pour chaque jour `d` de la fenêtre, calculer :
  `sorties(d) = Σ echeances_charges [date_echeance=d] + Σ echeances_credits [date_echeance=d]
  + Σ depenses prévues [date_depense=d]`.
- Seuil : `seuil_journee_charge` si défini, sinon **40 % du revenu mensuel moyen** où
  `revenu_mensuel_moyen = moyenne des revenus_prévus(m) sur les 3 derniers mois complets`.
- Une journée est « à forte charge » si `sorties(d) > seuil`. Elle est signalée dans le calendrier
  et la liste des prochaines échéances.
- Le signalement est **purement informatif** : il ne modifie ni le solde ni les prévisions.

### 4.4 Horizon et bornes

- Horizon par défaut : 12 mois glissants (configurable). Au-delà de la dernière `date_fin`/dernière
  mensualité, les occurrences cessent naturellement (le solde projeté se stabilise hors nouveaux
  éléments).

---

## 5. Crédits

### 5.1 Mensualité

```
i = taux_annuel / 12                        # taux mensuel (ex. 0.0350 → 0.0029167)
K = capital_initial
n = duree_mois

si i = 0 :  M = K / n
sinon    :  M = K * i / (1 − (1 + i)^(−n))
```

- `mensualite` est **stockée** (défaut = valeur calculée ci-dessus). L'utilisateur peut la
  remplacer par la mensualité réelle de sa banque ; les calculs de CRD utilisent alors cette valeur.
- La dernière mensualité peut être un **résidu** légèrement différent (arrondis) : la règle est
  `CRD_après_dernière = 0` (on solde), le résidu étant absorbé par la dernière échéance.

### 5.2 Capital restant dû (CRD) et durée restante

Récurrence d'amortissement (après k mensualités payées, k ≥ 0) :

```
CRD_0 = K
CRD_k = CRD_{k−1} * (1 + i) − M
part_intérêt_k = CRD_{k−1} * i
part_capital_k = M − part_intérêt_k
```

- `CRD` après un paiement est snapshot dans `echeances_credits.crd_apres`.
- **Durée restante** = `n − (nombre de mensualités statut='paye')` (bornée à 0).
- `CRD = 0` ⇒ `statut = 'termine'` ⇒ plus aucune échéance générée.
- Pour `i = 0` : `CRD_k = K − k*M`, `part_intérêt = 0`, `part_capital = M`.

### 5.3 Impact sur les soldes et prévisions (sans double comptage)

- Seule la **mensualité** (`echeances_credits`) est un mouvement de trésorerie (sortie). Le **CRD
  n'est pas** un mouvement : c'est un passif, jamais soustrait du solde.
- Un crédit **n'est pas une charge fixe** : il dispose de sa propre table d'échéances. Il n'apparaît
  jamais dans `charges` (donc jamais double-compté avec les charges fixes).
- En prévision, chaque mensualité future est projetée (moteur `mois`, N=1, jour = jour de
  `date_debut` borné aux mois courts). Après la `n`-ième mensualité, plus de projection.

Exemple : `K = 12 000 €`, `taux_annuel = 0.03` (3 %), `n = 60`.

```
i = 0.0025 ; M = 12000 * 0.0025 / (1 − 1.0025^(−60)) = 215.62 €   (valeur exacte 215,624287…, arrondi 2 déc.)
CRD_1 = 12000 * 1.0025 − 215.62 = 11 814.38 €
part_intérêt_1 = 12000 * 0.0025 = 30.00 € ; part_capital_1 = 185.62 €
```

---

## 6. Cohérence et intégrité

### 6.1 Anti-doublons

| Règle | Détail |
| --- | --- |
| **Charge payée vs dépense** | Marquer une charge payée = changer le statut de **son échéance**. On ne crée **jamais** une `depense` pour une charge. Si l'utilisateur saisit une `depense` dont `(libellé normalisé, date, montant)` correspond à une `echeance_charges` non payée, l'application **avertit** et propose de marquer l'échéance payée à la place. |
| **Crédit vs charge** | Une mensualité de crédit est une `echeances_credits`, jamais une charge ni une dépense. |
| **Doublon exact** | Deux mouvements de même nature (revenu/dépense/charge) avec `libellé normalisé` identique, même date, même montant → avertissement « possible doublon », jamais de suppression automatique. Normalisation : minuscules, trim, suppression des espaces multiples, accents conservés. |
| **Catégories** | `UNIQUE(user_id, type, nom)` interdit deux catégories homonymes. |

### 6.2 Anti-incohérences (modification d'une opération passée)

- Le solde et les stats sont **calculés** (D4) : modifier ou supprimer un mouvement passé change
  automatiquement S et toutes les agrégations. **Aucun solde stocké à recalculer à la main** —
  l'incohérence est structurellement impossible.
- **Snapshot des échéances** : chaque échéance fige son `montant` (et `crd_apres` pour les crédits)
  à la génération. Modifier un template (montant, fréquence, date de fin) ne touche que les
  échéances **futures** ; les échéances passées restent historiquement exactes.
- Un paiement **tardif** (ex. charge de janvier payée le 05-02) est compté en février (via
  `date_paiement`) : les statistiques « payé du mois » utilisent `date_paiement`, le « prévu du
  mois » utilise `date_echeance`. Les deux vues restent cohérentes car le solde n'utilise que
  `date_paiement`.

### 6.3 Comportement des suppressions

| Objet | Règle de suppression |
| --- | --- |
| Revenu/dépense ponctuel | Suppression directe (avec confirmation si `paye`/`prevu` ; le solde est recalculé). |
| Échéance payée | **Jamais supprimée silencieusement** : supprimer un paiement = repasser l'échéance à `en_attente` (annulation de paiement), pas effacer l'historique. |
| Charge (template) | Suppression → les échéances **futures** (`en_attente`/`ignore` à venir) sont supprimées ; les échéances **payées passées sont conservées** (elles restent des mouvements historiques valides dans le solde). Le template est retiré. |
| Crédit (template) | Idem : mensualités payées passées conservées (leur `crd_apres` reste cohérent), futures supprimées. |
| Catégorie personnalisée | Refusée si au moins un mouvement la référence. |
| Objectif d'épargne | Suppression → les mouvements liés deviennent `objectif_id = NULL` (l'épargne E n'est pas perdue). |

### 6.4 Export / sauvegarde

- **JSON** (sauvegarde autoritaire, ré-importable à l'identique) :

```json
{
  "app": "BudgetPerso",
  "version_schema": 1,
  "date_export": "2026-12-11",
  "comptes": [ { "solde_initial": 2000, "date_reference": "2026-01-01", "monnaie": "EUR" } ],
  "categories": [ { "type": "depense", "nom": "Alimentation", "est_predefinie": true } ],
  "revenus": [ { "libelle": "Salaire", "montant": 2500, "est_recurrent": true,
                  "frequence_unite": "mois", "frequence_valeur": 1,
                  "date_debut": "2026-01-01", "date_fin": null } ],
  "echeances_revenus": [ { "revenu_libelle": "Salaire", "date_echeance": "2026-02-01",
                            "montant": 2500, "statut": "paye", "date_paiement": "2026-02-01" } ],
  "depenses": [ { "libelle": "Courses", "montant": 300, "date_depense": "2026-02-10",
                  "statut": "paye", "date_paiement": "2026-02-10" } ],
  "charges": [ { "libelle": "Loyer", "montant": 800, "frequence_unite": "mois",
                 "frequence_valeur": 1, "date_debut": "2026-01-05", "date_fin": null } ],
  "echeances_charges": [ { "charge_libelle": "Loyer", "date_echeance": "2026-02-05",
                            "montant": 800, "statut": "paye", "date_paiement": "2026-02-05" } ],
  "credits": [ { "libelle": "Prêt auto", "capital_initial": 12000, "taux_annuel": 0.03,
                 "duree_mois": 60, "mensualite": 215.42, "date_debut": "2026-01-20" } ],
  "echeances_credits": [ { "credit_libelle": "Prêt auto", "date_echeance": "2026-02-20",
                            "mensualite": 215.42, "statut": "en_attente", "crd_apres": null } ],
  "objectifs_epargne": [ { "libelle": "Vacances", "cible": 600 } ],
  "mouvements_epargne": [ { "type": "versement", "montant": 150, "date_mouvement": "2026-01-28",
                             "statut": "realise" } ]
}
```

- L'export **inclut explicitement toutes les échéances** (avec leur statut) : la sauvegarde est
  autonome et se ré-importe **sans régénération**, reproduisant l'état exact.
- **CSV** : export à plat des mouvements réalisés (revenus, dépenses, échéances payées, mouvements
  d'épargne) pour usage tableur. Le JSON reste la sauvegarde de référence (le CSV est un export
  de consultation, non ré-importé).
- Ré-import JSON : remplacement intégral des données de l'utilisateur (après confirmation),
  `version_schema` contrôlé (refus si version non supportée).
- **Ajout post-lancement (2026-12-11, évolution « Journal »)** : une table supplémentaire
  `suppressions` (corbeille du Journal — instantanés des opérations supprimées, décrite dans
  `design/SPEC-JOURNAL.md`) est incluse dans l'export JSON et ré-importée à l'identique. Les
  anciens exports sans `suppressions` restent importables (champ absent = corbeille vide).
  La restauration est l'inverse exact des règles §6.3.

---

## 7. Cas limites explicitement résolus

### 7.1 Mois en cours partiel

- « Réel / payé » du mois en cours = somme jusqu'à aujourd'hui (`date_paiement <= aujourd'hui`).
- « Prévu » = mois **entier** (toutes les échéances du mois, y compris futures).
- `reste à payer` = `prévu − payé − ignoré`, naturellement partiel. Le solde S est déjà figé
  (les paiements futurs n'y figurent pas encore). Aucune correction spéciale nécessaire.

### 7.2 Charge avec date de fin

- Dernière occurrence = dernière `date_echeance <= date_fin` (voir §2.6). Après cette date, plus
  d'échéance générée, la charge disparaît des prévisions.

### 7.3 Crédit terminé

- `CRD = 0` ⇒ `statut = 'termine'`, durée restante = 0, plus de mensualité projetée. Les
  mensualités payées restent dans l'historique et le solde.

### 7.4 Remboursement reçu (on me rembourse)

- Modélisé comme un **revenu ponctuel**, catégorie prédéfinie `Remboursements` (ou `Exceptionnel`).
- Il est **compté en positif** dans le mois où il est reçu. Il **n'est pas** compensé
  automatiquement contre la dépense initiale (les deux restent visibles : sortie puis entrée),
  pour rester simple et auditable. La statistique par catégorie permet de voir le solde net.

### 7.5 Revenu exceptionnel

- Revenu ponctuel `est_exceptionnel = true`, catégorie `Exceptionnel`. Compté dans `revenus_réels`
  du mois de réception ; **exclu** de toute moyenne/extrapolation (jamais projeté s'il n'est pas
  explicitement daté).

### 7.6 Compte multiple — décision : un seul compte

Décision : **un seul compte** en P0/P1. Justification (voir D1) : budget personnel, pas de
consolidation ; les virements inter-comptes créent un double comptage à neutraliser ; l'épargne est
déjà un « pot » distinct. Le schéma (`comptes`, 1 ligne/user via `UNIQUE(user_id)`) permet d'évoluer
vers plusieurs comptes sans migration cassante : il suffirait d'ajouter un champ « compte » aux
mouvements et de gérer les virements comme couples (sortie/entrée) neutralisés.

### 7.7 Jour de prélèvement inexistant

- Borné au dernier jour du mois, sans saut de mois (§2.4). Testé : jour 31 → février 28/29,
  avril 30, etc.

### 7.8 Modification du montant d'une charge récurrente

- Les échéances passées gardent leur `montant` (snapshot). Seules les futures sont régénérées avec
  le nouveau montant. Le solde passé reste donc exact.

### 7.9 Échéance en retard

- `en_attente` avec `date_echeance < aujourd'hui` = « en retard » : toujours dans
  `charges_restant`, signalée visuellement, mais le solde n'est impacté qu'au paiement effectif.

### 7.10 Paiement tardif / anticipé

- Le solde et « payé du mois » utilisent `date_paiement` (jour réel du mouvement). Un paiement
  anticipé (payé avant l'échéance) ou tardif est correctement placé dans le mois du paiement.

### 7.11 Arrondis et précision

- Tous les montants sont `DECIMAL(12,2)`. Les sommes intermédiaires (CRD, mensualité) sont arrondies
  à 2 décimales à chaque étape d'amortissement ; la dernière mensualité solde le résidu (CRD final =
  0). Aucune utilisation de flottants pour l'argent.

---

## 8. Critères de test (acceptation)

À transformer en tests automatisés par le senior-developer :

1. **Recurrence** : mensuelle jour 31 → occurrences Jan 31, Fév 28 (et 29 en bissextile), Avr 30 ;
   aucune occurrence ne saute de mois ni ne déborde au mois suivant.
2. **Trimestrielle/Semestrielle/Annuelle** : seuls les mois où `(mois − mois0) mod N == 0` ont une
   occurrence, jour borné.
3. **Personnalisée** : « tous les 2 mois » jour 31 → Sep 30 et Nov 30 bornés ; « toutes les 2
   semaines » → jour exact +14 j.
4. **Date de fin** : charge mensuelle jour 15, fin 2026-03-10 → dernière occurrence 15-02.
5. **Anti-doublon** : marquer le loyer payé ne crée aucune dépense ; le total des sorties de
   février (§3.10) = 420 (dépenses) + 830 (charges) + 0 (crédit payé) = 1 250 €, jamais plus.
6. **Solde** : sur l'exemple §3.10, `S = 4365`, `A = 4110`, `D = 3960`, progression = 25 %.
7. **Crédit** : `M` de l'exemple §5.3 = 215,62 € (formule §5.1 faisant foi, valeurs exactes
   vérifiées le 2026-12-11 en arithmétique entière : 30/(1−1,0025⁻⁶⁰) = 215,624287…)
   ; `CRD_1` = 11 814,38 € ; après n mensualités `CRD = 0` et
   `statut = 'termine'`.
8. **Modification passée** : changer le montant d'une charge ne modifie pas les échéances passées ;
   supprimer un paiement remet l'échéance `en_attente` et recalculer S.
9. **Isolation** : N/A en architecture locale sans compte — chaque appareil possède sa propre base
   IndexedDB ; aucune donnée n'est transmise. (Critère conservé pour mémoire si un serveur
   devait être ajouté un jour.)
10. **Export/import** : l'import d'un JSON exporté reproduit exactement S, E et tous les statuts.
