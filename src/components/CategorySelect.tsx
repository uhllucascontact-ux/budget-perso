/**
 * Sélecteur de catégorie (SPEC-UI §2.6).
 * - Grille de cartes (pastille 40 px teinte 10 % + icône + libellé) dans une
 *   modale/feuille ; sélection soulignée par bordure + coche + aria-pressed.
 * - « + Nouvelle catégorie » : création à la volée (nom, icône, premier jeton
 *   de couleur libre cat-1…cat-8, §1.3).
 * - « Gérer » : renommage, icône et couleur des catégories personnalisées, et
 *   suppression (catégories prédéfinies §1.2 non modifiables/non supprimables).
 */
import { useMemo, useState } from 'react';
import {
  Baby,
  Bike,
  Book,
  Briefcase,
  Bus,
  Car,
  Check,
  Clapperboard,
  Coffee,
  Coins,
  Dumbbell,
  Fuel,
  Gamepad2,
  Gift,
  GraduationCap,
  HandCoins,
  HeartPulse,
  House,
  Key,
  Laptop,
  Music,
  Pill,
  Plane,
  Plus,
  Search,
  Shirt,
  ShoppingCart,
  Smartphone,
  Tag,
  Trash2,
  UtensilsCrossed,
  Wifi,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import { Button, IconButton } from './Button';
import { AlertCircle } from 'lucide-react';
import { TextInput } from './Champs';
import { Modal } from './Modal';
import { useToast } from './Toasts';
import { ajouteCategorie, majCategorie, supprimeCategorie } from '../db/repositories';
import { COULEURS_CATEGORIES } from '../couleurs';
import type { Categorie, Id } from '../types';

/** Icônes proposées pour les catégories (stockées par nom dans `Categorie.icone`). */
export const ICONES_CATEGORIES: Record<string, LucideIcon> = {
  'utensils-crossed': UtensilsCrossed,
  'shopping-cart': ShoppingCart,
  house: House,
  car: Car,
  bus: Bus,
  fuel: Fuel,
  'heart-pulse': HeartPulse,
  pill: Pill,
  clapperboard: Clapperboard,
  'gamepad-2': Gamepad2,
  shirt: Shirt,
  gift: Gift,
  plane: Plane,
  bike: Bike,
  coffee: Coffee,
  smartphone: Smartphone,
  wifi: Wifi,
  'graduation-cap': GraduationCap,
  baby: Baby,
  dumbbell: Dumbbell,
  music: Music,
  book: Book,
  laptop: Laptop,
  briefcase: Briefcase,
  coins: Coins,
  'hand-coins': HandCoins,
  key: Key,
  wrench: Wrench,
  tag: Tag,
};

const LIBELLES_ICONES: Record<string, string> = {
  'utensils-crossed': 'Repas',
  'shopping-cart': 'Courses',
  house: 'Logement',
  car: 'Voiture',
  bus: 'Transports',
  fuel: 'Carburant',
  'heart-pulse': 'Santé',
  pill: 'Pharmacie',
  clapperboard: 'Sorties',
  'gamepad-2': 'Jeux',
  shirt: 'Vêtements',
  gift: 'Cadeaux',
  plane: 'Voyages',
  bike: 'Vélo',
  coffee: 'Café',
  smartphone: 'Téléphone',
  wifi: 'Internet',
  'graduation-cap': 'Études',
  baby: 'Enfants',
  dumbbell: 'Sport',
  music: 'Musique',
  book: 'Livres',
  laptop: 'Informatique',
  briefcase: 'Travail',
  coins: 'Épargne',
  'hand-coins': 'Remboursement',
  key: 'Loyer',
  wrench: 'Travaux',
  tag: 'Autre',
};

/** Icônes par défaut des catégories prédéfinies (§1.2, `icone` à null). */
const ICONES_PREDEFINIES: Record<string, string> = {
  Alimentation: 'shopping-cart',
  Logement: 'key',
  Transport: 'car',
  Santé: 'heart-pulse',
  Loisirs: 'clapperboard',
  Salaire: 'briefcase',
  Freelance: 'laptop',
  Remboursements: 'hand-coins',
  Exceptionnel: 'gift',
};

export function iconeDeCategorie(categorie: Categorie): LucideIcon {
  const nomIcone =
    categorie.icone ?? ICONES_PREDEFINIES[categorie.nom] ?? (categorie.type === 'revenu' ? 'hand-coins' : 'tag');
  return ICONES_CATEGORIES[nomIcone] ?? Tag;
}

/** Couleur de la catégorie : `couleur` stockée, sinon jeton cat-* par position. */
export function couleurDeCategorie(categorie: Categorie, rang: number): string {
  return categorie.couleur ?? COULEURS_CATEGORIES[rang % COULEURS_CATEGORIES.length];
}

export function PastilleCategorie({
  categorie,
  rang,
  taille = 'md',
}: {
  categorie: Categorie;
  rang: number;
  taille?: 'md' | 'lg';
}) {
  const hex = couleurDeCategorie(categorie, rang);
  const Icone = iconeDeCategorie(categorie);
  return (
    <span
      className={[
        'inline-flex shrink-0 items-center justify-center rounded-lg',
        taille === 'lg' ? 'size-10 rounded-xl' : 'size-9',
      ].join(' ')}
      style={{ backgroundColor: `${hex}1A`, color: hex }}
    >
      <Icone className={taille === 'lg' ? 'size-5' : 'size-4'} aria-hidden="true" />
    </span>
  );
}

function MessageErreurChamp({ message }: { message: string }) {
  return (
    <p className="mt-1 flex items-center gap-1 text-sm text-negative-500">
      <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
      {message}
    </p>
  );
}

export interface CategorySelectProps {
  label?: string;
  type: 'revenu' | 'depense';
  categories: Categorie[];
  valeur: Id | null;
  onValeur: (id: Id) => void;
  erreur?: string;
  /** Appelé après création/édition/suppression (rafraîchit le contexte). */
  onCategoriesChange: () => void;
}

type Mode = 'grille' | 'creation' | 'gestion';

export function CategorySelect({
  label = 'Catégorie',
  type,
  categories,
  valeur,
  onValeur,
  erreur,
  onCategoriesChange,
}: CategorySelectProps) {
  const { afficheToast } = useToast();
  const [ouvert, setOuvert] = useState(false);
  const [mode, setMode] = useState<Mode>('grille');
  const [recherche, setRecherche] = useState('');

  // Création / édition
  const [nouveauNom, setNouveauNom] = useState('');
  const [nouvelleIcone, setNouvelleIcone] = useState('tag');
  const [nouvelleCouleur, setNouvelleCouleur] = useState<string>(COULEURS_CATEGORIES[0]);
  const [erreurForm, setErreurForm] = useState<string | null>(null);

  const triees = useMemo(
    () => categories.filter((c) => c.type === type),
    [categories, type],
  );
  const selectionnee = triees.find((c) => c.id === valeur) ?? null;
  const rangs = useMemo(() => {
    const map = new Map<Id, number>();
    triees.forEach((c, i) => map.set(c.id, i));
    return map;
  }, [triees]);

  const affichees = useMemo(() => {
    const q = recherche.trim().toLowerCase();
    return q === '' ? triees : triees.filter((c) => c.nom.toLowerCase().includes(q));
  }, [triees, recherche]);

  const couleursUtilisees = new Set(categories.map((c) => c.couleur).filter((c): c is string => c !== null));

  function ouvreCreation(): void {
    const libre = COULEURS_CATEGORIES.find((c) => !couleursUtilisees.has(c)) ?? COULEURS_CATEGORIES[0];
    setNouveauNom('');
    setNouvelleIcone('tag');
    setNouvelleCouleur(libre);
    setErreurForm(null);
    setMode('creation');
  }

  async function surCreation(): Promise<void> {
    const nom = nouveauNom.trim();
    if (nom === '') {
      setErreurForm('Indiquez un nom de catégorie.');
      return;
    }
    try {
      const creee = await ajouteCategorie({
        type,
        nom,
        icone: nouvelleIcone,
        couleur: nouvelleCouleur,
      });
      onCategoriesChange();
      onValeur(creee.id);
      setMode('grille');
      afficheToast({ type: 'succes', message: `Catégorie « ${nom} » créée.` });
    } catch (e) {
      setErreurForm(e instanceof Error ? e.message : 'Création impossible.');
    }
  }

  async function surRenommage(categorie: Categorie, nom: string): Promise<void> {
    try {
      await majCategorie(categorie.id, { nom: nom.trim() });
      onCategoriesChange();
      afficheToast({ type: 'succes', message: 'Catégorie renommée.' });
    } catch (e) {
      afficheToast({
        type: 'erreur',
        message: e instanceof Error ? e.message : 'Renommage impossible.',
      });
    }
  }

  async function surStyle(categorie: Categorie, maj: { icone?: string; couleur?: string }): Promise<void> {
    try {
      await majCategorie(categorie.id, maj);
      onCategoriesChange();
    } catch (e) {
      afficheToast({
        type: 'erreur',
        message: e instanceof Error ? e.message : 'Modification impossible.',
      });
    }
  }

  async function surSuppression(categorie: Categorie): Promise<void> {
    try {
      await supprimeCategorie(categorie.id);
      onCategoriesChange();
      if (valeur === categorie.id) onValeur('');
      afficheToast({ type: 'succes', message: `Catégorie « ${categorie.nom} » supprimée.` });
    } catch (e) {
      afficheToast({
        type: 'erreur',
        message: e instanceof Error ? e.message : 'Suppression impossible.',
      });
    }
  }

  return (
    <div className="flex flex-col">
      <span className="mb-1.5 text-sm font-medium text-text-main" id="category-select-label">
        {label}
      </span>
      <button
        type="button"
        aria-labelledby="category-select-label"
        aria-haspopup="dialog"
        onClick={() => {
          setMode('grille');
          setOuvert(true);
        }}
        className={[
          'flex min-h-11 w-full items-center gap-2 rounded-lg border bg-surface px-3 py-2 text-left text-base',
          'transition-colors duration-150 focus-visible:shadow-focus focus-visible:outline-none',
          erreur !== undefined ? 'border-negative-500' : 'border-border focus:border-primary-500',
        ].join(' ')}
      >
        {selectionnee !== null ? (
          <>
            <PastilleCategorie categorie={selectionnee} rang={rangs.get(selectionnee.id) ?? 0} />
            <span className="text-text-main">{selectionnee.nom}</span>
          </>
        ) : (
          <span className="text-neutral-400">Choisir une catégorie…</span>
        )}
      </button>
      {erreur !== undefined && <MessageErreurChamp message={erreur} />}

      <Modal
        ouvert={ouvert}
        onFermer={() => setOuvert(false)}
        titre={mode === 'grille' ? 'Catégorie' : mode === 'creation' ? 'Nouvelle catégorie' : 'Gérer les catégories'}
        description={mode === 'grille' ? `Catégories de ${type === 'revenu' ? 'revenus' : 'dépenses'}` : undefined}
        pied={
          mode === 'grille' ? (
            <>
              <Button variante="ghost" onClick={() => setMode('gestion')}>
                Gérer les catégories
              </Button>
              <Button variante="primaire" iconeGauche={Plus} onClick={ouvreCreation}>
                Nouvelle catégorie
              </Button>
            </>
          ) : undefined
        }
      >
        {mode === 'grille' && (
          <div className="space-y-3">
            {triees.length > 12 && (
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-neutral-400"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={recherche}
                  onChange={(e) => setRecherche(e.target.value)}
                  placeholder="Rechercher une catégorie"
                  aria-label="Rechercher une catégorie"
                  className="h-11 w-full rounded-lg border border-border bg-surface pl-9 pr-3 text-base text-text-main placeholder:text-neutral-400 focus:border-primary-500 focus:shadow-focus focus:outline-none"
                />
              </div>
            )}
            <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
              {affichees.map((c) => {
                const actif = c.id === valeur;
                return (
                  <button
                    key={c.id}
                    type="button"
                    aria-pressed={actif}
                    onClick={() => {
                      onValeur(c.id);
                      setOuvert(false);
                    }}
                    className={[
                      'relative flex min-h-16 min-w-[88px] flex-col items-center justify-center gap-1 rounded-xl border-2 p-2',
                      'transition-colors duration-150 focus-visible:shadow-focus focus-visible:outline-none',
                      actif
                        ? 'border-primary-500 bg-primary-50 dark:bg-primary-500/15'
                        : 'border-transparent hover:bg-black/5 dark:hover:bg-white/5',
                    ].join(' ')}
                  >
                    {actif && (
                      <span className="absolute right-1 top-1 rounded-full bg-primary-500 p-0.5 text-white">
                        <Check className="size-3" aria-hidden="true" />
                      </span>
                    )}
                    <PastilleCategorie categorie={c} rang={rangs.get(c.id) ?? 0} taille="lg" />
                    <span className="w-full truncate text-center text-xs text-text-main">{c.nom}</span>
                  </button>
                );
              })}
            </div>
            {affichees.length === 0 && (
              <p className="py-6 text-center text-sm text-text-muted">
                Aucune catégorie ne correspond à cette recherche.
              </p>
            )}
          </div>
        )}

        {mode === 'creation' && (
          <div className="space-y-4">
            {erreurForm !== null && <MessageErreurChamp message={erreurForm} />}
            <TextInput
              label="Nom de la catégorie"
              value={nouveauNom}
              onChange={(e) => setNouveauNom(e.target.value)}
              placeholder="Ex. : Animaux"
              autoComplete="off"
            />
            <div>
              <span className="mb-1.5 block text-sm font-medium text-text-main">Icône</span>
              <div className="grid grid-cols-6 gap-2 sm:grid-cols-8">
                {Object.keys(ICONES_CATEGORIES).map((nom) => {
                  const Icone = ICONES_CATEGORIES[nom];
                  const actif = nom === nouvelleIcone;
                  return (
                    <button
                      key={nom}
                      type="button"
                      aria-pressed={actif}
                      aria-label={LIBELLES_ICONES[nom] ?? nom}
                      title={LIBELLES_ICONES[nom] ?? nom}
                      onClick={() => setNouvelleIcone(nom)}
                      className={[
                        'flex size-11 items-center justify-center rounded-lg border-2 focus-visible:shadow-focus focus-visible:outline-none',
                        actif
                          ? 'border-primary-500 bg-primary-50 text-primary-600 dark:bg-primary-500/15'
                          : 'border-transparent text-neutral-500 hover:bg-black/5 dark:hover:bg-white/5',
                      ].join(' ')}
                    >
                      <Icone className="size-5" aria-hidden="true" />
                    </button>
                  );
                })}
              </div>
            </div>
            <div>
              <span className="mb-1.5 block text-sm font-medium text-text-main">Couleur</span>
              <div className="flex flex-wrap gap-2">
                {COULEURS_CATEGORIES.map((hex) => {
                  const actif = hex === nouvelleCouleur;
                  return (
                    <button
                      key={hex}
                      type="button"
                      aria-pressed={actif}
                      aria-label={`Couleur ${hex}`}
                      onClick={() => setNouvelleCouleur(hex)}
                      className={[
                        'size-11 rounded-full border-2 focus-visible:shadow-focus focus-visible:outline-none',
                        actif ? 'border-primary-500' : 'border-transparent',
                      ].join(' ')}
                      style={{ backgroundColor: hex }}
                    >
                      {actif && <Check className="mx-auto size-5 text-white" aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
              <Button variante="ghost" onClick={() => setMode('grille')}>
                Retour
              </Button>
              <Button variante="primaire" onClick={() => void surCreation()}>
                Créer la catégorie
              </Button>
            </div>
          </div>
        )}

        {mode === 'gestion' && (
          <div className="space-y-3">
            {triees.filter((c) => !c.est_predefinie).length === 0 && (
              <p className="py-4 text-sm text-text-muted">
                Aucune catégorie personnalisée. Les catégories prédéfinies ne peuvent pas être modifiées.
              </p>
            )}
            {triees
              .filter((c) => !c.est_predefinie)
              .map((c) => (
                <div key={c.id} className="rounded-lg border border-border p-3">
                  <div className="flex items-center gap-2">
                    <PastilleCategorie categorie={c} rang={rangs.get(c.id) ?? 0} />
                    <input
                      type="text"
                      defaultValue={c.nom}
                      aria-label={`Nom de la catégorie ${c.nom}`}
                      onBlur={(e) => {
                        const nom = e.target.value.trim();
                        if (nom !== '' && nom !== c.nom) void surRenommage(c, nom);
                      }}
                      className="h-11 flex-1 rounded-lg border border-border bg-surface px-3 text-base text-text-main focus:border-primary-500 focus:shadow-focus focus:outline-none"
                    />
                    <IconButton
                      icone={Trash2}
                      label={`Supprimer la catégorie ${c.nom}`}
                      onClick={() => void surSuppression(c)}
                      className="text-negative-500 hover:bg-negative-100 dark:hover:bg-negative-500/15"
                    />
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <select
                      aria-label={`Icône de la catégorie ${c.nom}`}
                      value={c.icone ?? ICONES_PREDEFINIES[c.nom] ?? 'tag'}
                      onChange={(e) => void surStyle(c, { icone: e.target.value })}
                      className="h-11 rounded-lg border border-border bg-surface px-2 text-sm text-text-main focus:border-primary-500 focus:shadow-focus focus:outline-none"
                    >
                      {Object.keys(ICONES_CATEGORIES).map((nom) => (
                        <option key={nom} value={nom}>
                          {LIBELLES_ICONES[nom] ?? nom}
                        </option>
                      ))}
                    </select>
                    {COULEURS_CATEGORIES.map((hex) => {
                      const actif = (c.couleur ?? COULEURS_CATEGORIES[rangs.get(c.id) ?? 0]) === hex;
                      return (
                        <button
                          key={hex}
                          type="button"
                          aria-pressed={actif}
                          aria-label={`Couleur ${hex} pour ${c.nom}`}
                          onClick={() => void surStyle(c, { couleur: hex })}
                          className={[
                            'size-8 rounded-full border-2 focus-visible:shadow-focus focus-visible:outline-none',
                            actif ? 'border-primary-500' : 'border-transparent',
                          ].join(' ')}
                          style={{ backgroundColor: hex }}
                        />
                      );
                    })}
                  </div>
                </div>
              ))}
            <div className="flex justify-end pt-2">
              <Button variante="ghost" onClick={() => setMode('grille')}>
                Retour
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
