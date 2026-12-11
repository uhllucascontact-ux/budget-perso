/**
 * Écrans Revenus (SPEC-UI §4.3) et Dépenses (§4.4) — liste, recherche, filtres,
 * tri, édition/suppression, statut rapide. Un seul composant paramétré par
 * nature, branché sur les repositories réels via le contexte de données.
 */
import { useMemo, useState } from 'react';
import {
  Check,
  Plus,
  Receipt,
  Search,
  TrendingUp,
  Undo2,
  X,
  type LucideIcon,
} from 'lucide-react';
import { Button, IconButton } from '../components/Button';
import { Card } from '../components/Card';
import { SelectInput, TextInput } from '../components/Champs';
import { PastilleCategorie } from '../components/CategorySelect';
import { EmptyState } from '../components/EmptyState';
import { ListRow } from '../components/ListRow';
import { PageHeader } from '../components/PageHeader';
import { useToast } from '../components/Toasts';
import { useDonnees } from '../donnees';
import { useFormulaires, type NatureOperation } from '../formulaires';
import { majDepense } from '../db/repositories';
import { ajouteJours, aujourdhui, moisDe } from '../engine/dates';
import { formatDateAffichee, formatMontant } from '../format';
import type { Categorie, Depense, Revenu, StatutMouvement } from '../types';
import {
  FILTRES_VIDES,
  LIBELLES_PERIODES,
  filtresModifies,
  filtreEtTrie,
  groupeParJour,
  type FiltresListe,
  type LigneFiltrable,
  type Periode,
  type Tri,
  type TypeOperation,
} from './traitementListe';

interface LigneAffichee extends LigneFiltrable {
  original: Revenu | Depense;
  estRecurrent: boolean;
}

function libelleGroupe(date: string): string {
  const auj = aujourdhui();
  if (date === auj) return 'Aujourd’hui';
  if (date === ajouteJours(auj, -1)) return 'Hier';
  return formatDateAffichee(date);
}

export function EcranOperations({ nature }: { nature: NatureOperation }) {
  const estRevenu = nature === 'revenu';
  const { donnees, rafraichit } = useDonnees();
  const { ouvreRevenu, ouvreDepense } = useFormulaires();
  const { afficheToast } = useToast();

  const [filtres, setFiltres] = useState<FiltresListe>({ ...FILTRES_VIDES });
  const [limite, setLimite] = useState(20);

  const categories: Categorie[] = useMemo(
    () => donnees.categories.filter((c) => c.type === (estRevenu ? 'revenu' : 'depense')),
    [donnees.categories, estRevenu],
  );
  const rangs = useMemo(() => {
    const map = new Map<string, number>();
    categories.forEach((c, i) => map.set(c.id, i));
    return map;
  }, [categories]);
  const categorieParId = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories],
  );

  const lignes = useMemo<LigneAffichee[]>(() => {
    const moisCourant = moisDe(aujourdhui());
    if (estRevenu) {
      const source: LigneAffichee[] = donnees.revenus.map((r) => ({
        id: r.id,
        libelle: r.libelle,
        montant: r.montant,
        categorie_id: r.categorie_id,
        date: r.date_debut,
        statut: r.statut,
        est_recurrent: r.est_recurrent,
        estRecurrent: r.est_recurrent,
        original: r,
      }));
      return filtreEtTrie(source, filtres, moisCourant);
    }
    const source: LigneAffichee[] = donnees.depenses.map((d) => ({
      id: d.id,
      libelle: d.libelle,
      montant: d.montant,
      categorie_id: d.categorie_id,
      date: d.date_depense,
      statut: d.statut,
      estRecurrent: false,
      original: d,
    }));
    return filtreEtTrie(source, filtres, moisCourant);
  }, [donnees.revenus, donnees.depenses, filtres, estRevenu]);

  const totalAffiche = lignes.reduce((somme, l) => somme + l.montant, 0);
  const recusOuPayes = lignes.filter((l) => l.statut === 'paye').reduce((s, l) => s + l.montant, 0);
  const recurrents = lignes.filter((l) => l.estRecurrent).reduce((s, l) => s + l.montant, 0);

  const groupes = useMemo(() => groupeParJour(lignes.slice(0, limite)), [lignes, limite]);

  function majFiltre<K extends keyof FiltresListe>(cle: K, valeur: FiltresListe[K]): void {
    setFiltres((f) => ({ ...f, [cle]: valeur }));
    setLimite(20);
  }

  function ouvreEdition(ligne: LigneAffichee): void {
    if (estRevenu) ouvreRevenu(ligne.original as Revenu);
    else ouvreDepense(ligne.original as Depense);
  }

  async function surStatutRapide(depense: Depense): Promise<void> {
    try {
      if (depense.statut === 'paye') {
        await majDepense(depense.id, { statut: 'prevu', date_paiement: null });
        afficheToast({ type: 'info', message: `« ${depense.libelle} » remise à payer.` });
      } else {
        await majDepense(depense.id, { statut: 'paye', date_paiement: aujourdhui() });
        afficheToast({
          type: 'succes',
          message: `« ${depense.libelle} » marquée comme payée le ${formatDateAffichee(aujourdhui())}.`,
        });
      }
      await rafraichit();
    } catch (e) {
      afficheToast({
        type: 'erreur',
        message: e instanceof Error ? e.message : 'Modification du statut impossible.',
      });
    }
  }

  const libelleCourt = estRevenu ? 'revenu' : 'dépense';
  const libellePluriel = estRevenu ? 'revenus' : 'dépenses';
  const iconeAjout: LucideIcon = estRevenu ? TrendingUp : Receipt;

  return (
    <div className="animate-ecran">
      <PageHeader
        titre={estRevenu ? 'Revenus' : 'Dépenses'}
        actions={
          <>
            <Button
              taille="sm"
              iconeGauche={Plus}
              onClick={() => (estRevenu ? ouvreRevenu() : ouvreDepense())}
              className="hidden lg:inline-flex"
            >
              Nouveau{estRevenu ? ' revenu' : ' dépense'}
            </Button>
            <IconButton
              icone={Plus}
              label={`Ajouter un${estRevenu ? '' : 'e'} ${libelleCourt}`}
              onClick={() => (estRevenu ? ouvreRevenu() : ouvreDepense())}
              className="lg:hidden"
            />
          </>
        }
      />
      <main className="mx-auto max-w-[1120px] space-y-4 px-4 pb-24 lg:space-y-6 lg:px-8 lg:pb-8">
        {/* Bandeau de synthèse (§4.3/§4.4) */}
        <Card as="section">
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <p className="text-sm text-text-muted">
              Total affiché ({LIBELLES_PERIODES[filtres.periode].toLowerCase()}) :{' '}
              <span className="tabular text-lg font-bold text-text-main">{formatMontant(totalAffiche)}</span>
            </p>
            <p className="text-sm text-text-muted">
              <span className="tabular font-medium text-text-main">{lignes.length}</span>{' '}
              {libellePluriel}
            </p>
            <p className="text-sm text-text-muted">
              dont{' '}
              <span className="tabular font-medium text-text-main">{formatMontant(recusOuPayes)}</span>{' '}
              {estRevenu ? 'reçus' : 'payés'}
            </p>
            {estRevenu && (
              <p className="text-sm text-text-muted">
                dont{' '}
                <span className="tabular font-medium text-text-main">{formatMontant(recurrents)}</span>{' '}
                récurrents
              </p>
            )}
          </div>
        </Card>

        {/* Recherche + filtres (§4.3/§4.4) */}
        <section aria-label="Recherche et filtres" className="space-y-3">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-neutral-400"
              aria-hidden="true"
            />
            <TextInput
              label={`Rechercher un${estRevenu ? '' : 'e'} ${libelleCourt}`}
              type="search"
              value={filtres.recherche}
              onChange={(e) => majFiltre('recherche', e.target.value)}
              placeholder="Nom de l’opération…"
              className="[&_input]:pl-10"
            />
            {filtres.recherche !== '' && (
              <IconButton
                icone={X}
                label="Effacer la recherche"
                onClick={() => majFiltre('recherche', '')}
                className="absolute right-1 top-[30px]"
                taille="sm"
              />
            )}
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <SelectInput
              label="Période"
              value={filtres.periode}
              onChange={(e) => majFiltre('periode', e.target.value as Periode)}
              options={(Object.keys(LIBELLES_PERIODES) as Periode[]).map((p) => ({
                value: p,
                label: LIBELLES_PERIODES[p],
              }))}
            />
            <SelectInput
              label="Catégorie"
              value={filtres.categorieId}
              onChange={(e) => majFiltre('categorieId', e.target.value)}
              options={[
                { value: 'tous', label: 'Toutes' },
                ...categories.map((c) => ({ value: c.id, label: c.nom })),
              ]}
            />
            <SelectInput
              label="Statut"
              value={filtres.statut}
              onChange={(e) => majFiltre('statut', e.target.value as StatutMouvement | 'tous')}
              options={
                estRevenu
                  ? [
                      { value: 'tous', label: 'Tous' },
                      { value: 'paye', label: 'Reçus' },
                      { value: 'prevu', label: 'À recevoir' },
                    ]
                  : [
                      { value: 'tous', label: 'Tous' },
                      { value: 'paye', label: 'Payées' },
                      { value: 'prevu', label: 'À payer' },
                    ]
              }
            />
            {estRevenu && (
              <SelectInput
                label="Type"
                value={filtres.type}
                onChange={(e) => majFiltre('type', e.target.value as TypeOperation)}
                options={[
                  { value: 'tous', label: 'Tous' },
                  { value: 'recurrent', label: 'Récurrents' },
                  { value: 'ponctuel', label: 'Ponctuels' },
                ]}
              />
            )}
            <SelectInput
              label="Tri"
              value={filtres.tri}
              onChange={(e) => majFiltre('tri', e.target.value as Tri)}
              options={[
                { value: 'date-desc', label: 'Date (récent)' },
                { value: 'date-asc', label: 'Date (ancien)' },
                { value: 'montant-desc', label: 'Montant (décroissant)' },
                { value: 'montant-asc', label: 'Montant (croissant)' },
              ]}
            />
          </div>

          {filtresModifies(filtres) && (
            <Button variante="ghost" taille="sm" onClick={() => setFiltres({ ...FILTRES_VIDES })}>
              Réinitialiser les filtres
            </Button>
          )}
        </section>

        {/* Résultats (aria-live §8) */}
        <p aria-live="polite" className="sr-only">
          {lignes.length} {libellePluriel} affiché{estRevenu ? 's' : 'es'}
        </p>

        {lignes.length === 0 ? (
          filtresModifies(filtres) ? (
            <EmptyState
              icone={iconeAjout}
              titre={`Aucune ${libelleCourt} ne correspond`}
              description="Aucune opération ne correspond à ces filtres pour cette période."
              action={
                <Button variante="secondaire" onClick={() => setFiltres({ ...FILTRES_VIDES })}>
                  Réinitialiser les filtres
                </Button>
              }
            />
          ) : (
            <EmptyState
              icone={iconeAjout}
              titre={estRevenu ? 'Aucun revenu pour l’instant' : 'Aucune dépense pour l’instant'}
              description={
                estRevenu
                  ? 'Ajoutez votre premier revenu pour commencer à suivre votre budget.'
                  : 'Ajoutez votre première dépense pour commencer à suivre votre budget.'
              }
              action={
                <Button
                  variante="primaire"
                  iconeGauche={Plus}
                  onClick={() => (estRevenu ? ouvreRevenu() : ouvreDepense())}
                >
                  Ajouter un{estRevenu ? '' : 'e'} {libelleCourt}
                </Button>
              }
            />
          )
        ) : (
          <div className="space-y-6">
            {groupes.map((groupe) => (
              <section key={groupe.date} aria-label={libelleGroupe(groupe.date)}>
                <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-text-muted">
                  {libelleGroupe(groupe.date)}
                </h2>
                <ul className="divide-y divide-neutral-100 dark:divide-white/5">
                  {groupe.lignes.map((ligne) => {
                    const categorie = categorieParId.get(ligne.categorie_id);
                    const rang = rangs.get(ligne.categorie_id) ?? 0;
                    const noteLigne = 'note' in ligne.original ? ligne.original.note : null;
                    return (
                      <li key={ligne.id}>
                        <ListRow
                          pastille={
                            categorie !== undefined ? (
                              <PastilleCategorie categorie={categorie} rang={rang} />
                            ) : undefined
                          }
                          titre={ligne.libelle}
                          meta={
                            <>
                              {categorie?.nom ?? 'Sans catégorie'}
                              {ligne.estRecurrent && ' · Récurrent'}
                              {noteLigne != null && noteLigne !== '' ? ` · ${noteLigne}` : ''}
                            </>
                          }
                          montant={ligne.montant}
                          sens={estRevenu ? 'positif' : 'negatif'}
                          badge={
                            ligne.statut === 'paye'
                              ? { texte: estRevenu ? 'Reçu' : 'Payée', ton: 'positif' }
                              : { texte: estRevenu ? 'À recevoir' : 'À payer', ton: 'warning' }
                          }
                          onClick={() => ouvreEdition(ligne)}
                          actions={
                            !estRevenu ? (
                              <IconButton
                                icone={ligne.statut === 'paye' ? Undo2 : Check}
                                label={
                                  ligne.statut === 'paye'
                                    ? `Marquer « ${ligne.libelle} » à payer`
                                    : `Marquer « ${ligne.libelle} » payée`
                                }
                                onClick={() => void surStatutRapide(ligne.original as Depense)}
                                className={
                                  ligne.statut === 'paye'
                                    ? 'text-neutral-500'
                                    : 'text-[var(--ton-positif)]'
                                }
                              />
                            ) : undefined
                          }
                        />
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}

            {lignes.length > limite && (
              <Button variante="ghost" pleineLargeur onClick={() => setLimite((l) => l + 20)}>
                Charger plus ({lignes.length - limite} restant{estRevenu ? 's' : 'es'})
              </Button>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
