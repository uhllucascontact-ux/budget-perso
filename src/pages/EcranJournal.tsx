/**
 * Journal des opérations (design/SPEC-JOURNAL) — toutes natures confondues,
 * correction des erreurs (annulation de paiement) et récupération des
 * opérations supprimées (section « Supprimé »).
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  History,
  Pencil,
  RotateCcw,
  Trash2,
  Undo2,
  type LucideIcon,
} from 'lucide-react';
import { Button } from '../components/Button';
import { Card, Pastille } from '../components/Card';
import { SelectInput, TextInput, SegmentedControl } from '../components/Champs';
import { ConfirmImpact } from '../components/ConfirmImpact';
import { ConfirmDialog } from '../components/Modal';
import { EmptyState } from '../components/EmptyState';
import { ListRow } from '../components/ListRow';
import { MenuActions, type EntreeMenuAction } from '../components/MenuActions';
import { PageHeader } from '../components/PageHeader';
import { useToast } from '../components/Toasts';
import { useDonnees } from '../donnees';
import { useFormulaires } from '../formulaires';
import {
  annulePaiement,
  majDepense,
  majMouvementEpargne,
  majRevenu,
  marqueEcheancePayee,
  supprimeDepense,
  supprimeMouvementEpargne,
  supprimeRevenu,
  type NatureEcheance,
} from '../db/repositories';
import {
  annuleSuppression,
  listeSuppressions,
  supprimeDefinitivement,
} from '../db/restaurations';
import { aujourdhui, moisDe } from '../engine/dates';
import { simuleChangementStatut, type ImpactStatut } from '../impactStatut';
import { formatDateAffichee, formatMontant, formatMois } from '../format';
import type { Suppression } from '../types';
import {
  FILTRES_JOURNAL_VIDES,
  FILTRES_SUPPRIME_VIDES,
  actionsPossibles,
  filtreEtTrieJournal,
  filtreSuppressions,
  filtresJournalModifies,
  groupesJournal,
  libelleAction,
  lignesJournal,
  statutJournal,
  type ActionJournal,
  type FiltresJournal,
  type FiltresSupprime,
  type LigneJournal,
} from './logiqueJournal';
import {
  ICONE_TYPE,
  LIBELLE_TYPE_COURT,
  TON_TYPE,
  badgeStatut,
} from './typesMouvement';
import type { Periode, Tri } from './traitementListe';
import { LIBELLES_PERIODES } from './traitementListe';

type Section = 'operations' | 'supprime';

function libelleGroupe(date: string): string {
  const auj = aujourdhui();
  if (date === auj) return 'Aujourd’hui';
  const hier = new Date(Date.parse(`${auj}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
  if (date === hier) return 'Hier';
  return formatDateAffichee(date);
}

const ICONE_ACTION: Record<ActionJournal, LucideIcon> = {
  modifier: Pencil,
  marquer_paye: Check,
  marquer_a_payer: RotateCcw,
  annuler_paiement: Undo2,
  supprimer: Trash2,
};

export function EcranJournal() {
  const { donnees, rafraichit } = useDonnees();
  const { ouvreRevenu, ouvreDepense, ouvreCharge, ouvreCredit, ouvreMouvement } = useFormulaires();
  const { afficheToast } = useToast();
  const navigate = useNavigate();

  const [section, setSection] = useState<Section>('operations');
  const [filtres, setFiltres] = useState<FiltresJournal>({ ...FILTRES_JOURNAL_VIDES });
  const [filtresSupprime, setFiltresSupprime] = useState<FiltresSupprime>({ ...FILTRES_SUPPRIME_VIDES });
  const [limite, setLimite] = useState(20);
  const [suppressions, setSuppressions] = useState<Suppression[]>([]);
  const [surlignage, setSurlignage] = useState<string | null>(null);

  const [dlgPaiement, setDlgPaiement] = useState<LigneJournal | null>(null);
  const [dlgSuppression, setDlgSuppression] = useState<LigneJournal | null>(null);
  const [dlgRestauration, setDlgRestauration] = useState<Suppression | null>(null);
  const [dlgDefinitive, setDlgDefinitive] = useState<Suppression | null>(null);
  const [dlgMarquage, setDlgMarquage] = useState<{
    ligne: LigneJournal;
    versPaye: boolean;
    impact: ImpactStatut;
  } | null>(null);

  const chargeSuppressions = useCallback(async () => {
    setSuppressions(await listeSuppressions());
  }, []);

  useEffect(() => {
    void chargeSuppressions();
  }, [chargeSuppressions]);

  const lignes = useMemo(() => lignesJournal(donnees), [donnees]);
  const affichees = useMemo(
    () => filtreEtTrieJournal(lignes, filtres, moisDe(aujourdhui())),
    [lignes, filtres],
  );
  const groupes = useMemo(() => groupesJournal(affichees.slice(0, limite)), [affichees, limite]);
  const totalAffiche = affichees.reduce((s, l) => s + l.montant, 0);
  const totalPaye = affichees.filter((l) => statutJournal(l) === 'paye').reduce((s, l) => s + l.montant, 0);

  const supprimees = useMemo(
    () => filtreSuppressions(suppressions, filtresSupprime),
    [suppressions, filtresSupprime],
  );
  const plusAncienne = useMemo(
    () => supprimees.map((s) => s.date_suppression).sort()[0] ?? null,
    [supprimees],
  );

  // ---------------------------------------------------------------------
  // Actions de la section « Opérations » (§5.2)
  // ---------------------------------------------------------------------

  function ouvreEdition(l: LigneJournal): void {
    if (l.type === 'depense') {
      const objet = donnees.depenses.find((d) => d.id === l.idSource);
      if (objet !== undefined) ouvreDepense(objet);
      return;
    }
    if (l.type === 'revenu') {
      const idRevenu = l.estEcheance
        ? (donnees.echeances_revenus.find((e) => e.id === l.idSource)?.revenu_id ?? '')
        : l.idSource;
      const objet = donnees.revenus.find((r) => r.id === idRevenu);
      if (objet !== undefined) ouvreRevenu(objet);
      return;
    }
    if (l.type === 'charge') {
      const idCharge = donnees.echeances_charges.find((e) => e.id === l.idSource)?.charge_id ?? '';
      const objet = donnees.charges.find((c) => c.id === idCharge);
      if (objet !== undefined) ouvreCharge(objet);
      return;
    }
    if (l.type === 'credit') {
      const idCredit = donnees.echeances_credits.find((e) => e.id === l.idSource)?.credit_id ?? '';
      const objet = donnees.credits.find((c) => c.id === idCredit);
      if (objet !== undefined) ouvreCredit(objet);
      return;
    }
    const objet = donnees.mouvements_epargne.find((m) => m.id === l.idSource);
    if (objet !== undefined) ouvreMouvement(objet);
  }

  function natureEcheance(l: LigneJournal): NatureEcheance | null {
    if (!l.estEcheance) return null;
    return l.type === 'revenu' || l.type === 'charge' || l.type === 'credit' ? l.type : null;
  }

  function marquageRapide(l: LigneJournal, versPaye: boolean): void {
    // Confirmation obligatoire avec impact chiffré : aucune écriture avant
    // validation, l'impact annoncé est calculé par le moteur (jamais estimé).
    const impact = simuleChangementStatut(
      donnees,
      { type: l.type, estEcheance: l.estEcheance, idSource: l.idSource },
      versPaye,
      aujourdhui(),
    );
    setDlgMarquage({ ligne: l, versPaye, impact });
  }

  async function appliqueMarquage(l: LigneJournal, versPaye: boolean, datePaiement: string): Promise<void> {
    const nature = natureEcheance(l);
    if (nature !== null) {
      if (versPaye) await marqueEcheancePayee(nature, l.idSource, datePaiement);
      else await annulePaiement(nature, l.idSource);
    } else if (l.type === 'depense') {
      await majDepense(
        l.idSource,
        versPaye ? { statut: 'paye', date_paiement: datePaiement } : { statut: 'prevu', date_paiement: null },
      );
    } else if (l.type === 'revenu') {
      await majRevenu(
        l.idSource,
        versPaye ? { statut: 'paye', date_paiement: datePaiement } : { statut: 'prevu', date_paiement: null },
      );
    } else {
      await majMouvementEpargne(l.idSource, { statut: versPaye ? 'realise' : 'prevu' });
    }
  }

  async function executeMarquage(): Promise<void> {
    const cible = dlgMarquage;
    if (cible === null) return;
    const { ligne: l, versPaye } = cible;
    const dateOriginale = l.date_paiement ?? l.date;
    try {
      // Date de paiement par défaut : la date de l'opération (jamais aujourd'hui).
      await appliqueMarquage(l, versPaye, l.date);
      await rafraichit();
      afficheToast({
        type: versPaye ? 'succes' : 'info',
        message: `« ${l.libelle} » ${versPaye ? (l.type === 'revenu' ? 'marqué reçu' : l.type === 'epargne' ? 'marqué réalisé' : 'marqué payé') : 'replacé en à payer'}.`,
        action: {
          label: 'Rétablir',
          onClick: () => {
            void (async () => {
              try {
                // Retour à l'état précédent, le paiement ré-appliqué à sa date
                // d'origine (jamais « aujourd'hui », §6.2).
                await appliqueMarquage(l, !versPaye, dateOriginale);
                await rafraichit();
                afficheToast({ type: 'info', message: `Statut de « ${l.libelle} » rétabli.` });
              } catch (err) {
                afficheToast({
                  type: 'erreur',
                  message: err instanceof Error ? err.message : 'Modification du statut impossible.',
                });
              }
            })();
          },
        },
      });
    } catch (err) {
      afficheToast({
        type: 'erreur',
        message: err instanceof Error ? err.message : 'Modification du statut impossible.',
      });
    }
  }

  async function surAnnulationPaiement(): Promise<void> {
    const l = dlgPaiement;
    if (l === null) return;
    const nature = natureEcheance(l);
    if (nature === null) return;
    const dateOriginale = l.date_paiement ?? l.date;
    try {
      await annulePaiement(nature, l.idSource);
      await rafraichit();
      afficheToast({
        type: 'info',
        message: `« ${l.libelle} » repassé en à payer.`,
        action: {
          label: 'Rétablir',
          onClick: () => {
            void (async () => {
              try {
                // Ré-applique le paiement à sa date d'origine (§4.4, §6.2).
                await marqueEcheancePayee(nature, l.idSource, dateOriginale);
                await rafraichit();
                afficheToast({ type: 'succes', message: `Paiement de « ${l.libelle} » rétabli.` });
              } catch (err) {
                afficheToast({
                  type: 'erreur',
                  message: err instanceof Error ? err.message : 'Modification du statut impossible.',
                });
              }
            })();
          },
        },
      });
    } catch (err) {
      afficheToast({
        type: 'erreur',
        message: err instanceof Error ? err.message : 'Modification du statut impossible.',
      });
    }
  }

  async function surSuppressionLigne(): Promise<void> {
    const l = dlgSuppression;
    if (l === null) return;
    try {
      const snapshot =
        l.type === 'depense'
          ? await supprimeDepense(l.idSource)
          : l.type === 'revenu'
            ? await supprimeRevenu(l.idSource)
            : await supprimeMouvementEpargne(l.idSource);
      await rafraichit();
      await chargeSuppressions();
      afficheToast({
        type: 'succes',
        message: `${LIBELLE_TYPE_COURT[l.type]} « ${l.libelle} » supprimé${l.type === 'depense' ? 'e' : ''}.`,
        action: {
          label: 'Annuler',
          onClick: () => {
            void (async () => {
              try {
                await annuleSuppression(snapshot);
                await rafraichit();
                await chargeSuppressions();
                afficheToast({ type: 'info', message: `« ${l.libelle} » restauré${l.type === 'depense' ? 'e' : ''}.` });
              } catch (err) {
                afficheToast({
                  type: 'erreur',
                  message: err instanceof Error ? err.message : 'Restauration impossible.',
                });
              }
            })();
          },
        },
      });
    } catch (err) {
      afficheToast({
        type: 'erreur',
        message: err instanceof Error ? err.message : 'Suppression impossible.',
      });
    }
  }

  // ---------------------------------------------------------------------
  // Actions de la section « Supprimé » (§3.6/§3.7)
  // ---------------------------------------------------------------------

  function basculeVersOperation(libelle: string): void {
    setSection('operations');
    setFiltres({ ...FILTRES_JOURNAL_VIDES, recherche: libelle });
    setSurlignage(libelle);
    setTimeout(() => setSurlignage(null), 2000);
  }

  async function surRestauration(): Promise<void> {
    const s = dlgRestauration;
    if (s === null) return;
    try {
      await annuleSuppression(s);
      await rafraichit();
      await chargeSuppressions();
      afficheToast({
        type: 'succes',
        message: `« ${s.libelle} » restauré.`,
        action: {
          label: 'Voir',
          onClick: () => basculeVersOperation(s.libelle),
        },
      });
    } catch (err) {
      afficheToast({
        type: 'erreur',
        message: err instanceof Error ? err.message : 'Restauration impossible.',
      });
    }
  }

  async function surSuppressionDefinitive(): Promise<void> {
    const s = dlgDefinitive;
    if (s === null) return;
    try {
      await supprimeDefinitivement(s.id);
      await chargeSuppressions();
      afficheToast({ type: 'succes', message: 'Opération supprimée définitivement.' });
    } catch (err) {
      afficheToast({
        type: 'erreur',
        message: err instanceof Error ? err.message : 'Suppression impossible.',
      });
    }
  }

  function entreesMenu(l: LigneJournal): EntreeMenuAction[] {
    return actionsPossibles(l).map((action) => ({
      cle: action,
      libelle: libelleAction(action, l),
      icone: ICONE_ACTION[action],
      dangereux: action === 'supprimer',
      onSelect: () => {
        if (action === 'modifier') {
          ouvreEdition(l);
        } else if (action === 'marquer_paye') {
          marquageRapide(l, true);
        } else if (action === 'marquer_a_payer') {
          marquageRapide(l, false);
        } else if (action === 'annuler_paiement') {
          setDlgPaiement(l);
        } else {
          setDlgSuppression(l);
        }
      },
    }));
  }

  const compteSupprime = suppressions.length;

  return (
    <div className="animate-ecran">
      <PageHeader titre="Journal des opérations" sousTitre={formatMois(moisDe(aujourdhui()))} retour />
      <main className="mx-auto max-w-[1120px] space-y-4 px-4 pb-24 lg:space-y-6 lg:px-8 lg:pb-8">
        {/* Bascule Opérations / Supprimé (§2.1) */}
        <SegmentedControl<Section>
          label="Section du journal"
          valeur={section}
          onValeur={(v) => {
            setSection(v);
            void chargeSuppressions();
          }}
          className="w-full lg:w-auto"
          options={[
            { value: 'operations', label: 'Opérations' },
            {
              value: 'supprime',
              label: compteSupprime > 0 ? `Supprimé (${compteSupprime})` : 'Supprimé',
            },
          ]}
        />

        {section === 'operations' ? (
          <>
            {/* Synthèse (§2.2) */}
            <Card as="section">
              <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                <p className="text-sm text-text-muted">
                  Total affiché ({LIBELLES_PERIODES[filtres.periode].toLowerCase()}) :{' '}
                  <span className="tabular text-lg font-bold text-text-main">
                    {formatMontant(totalAffiche)}
                  </span>
                </p>
                <p className="text-sm text-text-muted">
                  <span className="tabular font-medium text-text-main">{affichees.length}</span> opérations
                </p>
                <p className="text-sm text-text-muted">
                  dont payées : <span className="tabular font-medium text-text-main">{formatMontant(totalPaye)}</span>
                </p>
              </div>
            </Card>

            {/* Recherche et filtres (§2.3) */}
            <section aria-label="Recherche et filtres" className="space-y-3">
              <TextInput
                label="Rechercher une opération"
                type="search"
                value={filtres.recherche}
                onChange={(e) => setFiltres((f) => ({ ...f, recherche: e.target.value }))}
                placeholder="Nom de l’opération…"
              />
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                <SelectInput
                  label="Type"
                  value={filtres.type}
                  onChange={(e) => setFiltres((f) => ({ ...f, type: e.target.value as FiltresJournal['type'] }))}
                  options={[
                    { value: 'tous', label: 'Tous' },
                    { value: 'revenu', label: 'Revenu' },
                    { value: 'depense', label: 'Dépense' },
                    { value: 'charge', label: 'Charge' },
                    { value: 'credit', label: 'Crédit' },
                    { value: 'epargne', label: 'Épargne' },
                  ]}
                />
                <SelectInput
                  label="Statut"
                  value={filtres.statut}
                  onChange={(e) => setFiltres((f) => ({ ...f, statut: e.target.value as FiltresJournal['statut'] }))}
                  options={[
                    { value: 'tous', label: 'Tous' },
                    { value: 'paye', label: 'Payé' },
                    { value: 'a-payer', label: 'À payer' },
                    { value: 'ignore', label: 'Ignoré' },
                  ]}
                />
                <SelectInput
                  label="Période"
                  value={filtres.periode}
                  onChange={(e) => setFiltres((f) => ({ ...f, periode: e.target.value as Periode }))}
                  options={(Object.keys(LIBELLES_PERIODES) as Periode[]).map((p) => ({
                    value: p,
                    label: LIBELLES_PERIODES[p],
                  }))}
                />
                <SelectInput
                  label="Tri"
                  value={filtres.tri}
                  onChange={(e) => setFiltres((f) => ({ ...f, tri: e.target.value as Tri }))}
                  options={[
                    { value: 'date-desc', label: 'Date (récent)' },
                    { value: 'date-asc', label: 'Date (ancien)' },
                    { value: 'montant-desc', label: 'Montant (décroissant)' },
                    { value: 'montant-asc', label: 'Montant (croissant)' },
                  ]}
                />
              </div>
              {filtresJournalModifies(filtres) && (
                <Button
                  variante="ghost"
                  taille="sm"
                  onClick={() => {
                    setFiltres({ ...FILTRES_JOURNAL_VIDES });
                    setLimite(20);
                  }}
                >
                  Réinitialiser les filtres
                </Button>
              )}
            </section>

            <p aria-live="polite" className="sr-only">
              {affichees.length} opérations affichées
            </p>

            {/* Liste groupée par jour (§2.4) */}
            {affichees.length === 0 ? (
              filtresJournalModifies(filtres) ? (
                <EmptyState
                  icone={History}
                  titre="Aucune opération ne correspond"
                  description="Aucune opération ne correspond à ces filtres."
                  action={
                    <Button variante="secondaire" onClick={() => setFiltres({ ...FILTRES_JOURNAL_VIDES })}>
                      Réinitialiser les filtres
                    </Button>
                  }
                />
              ) : (
                <EmptyState
                  icone={History}
                  titre="Aucune opération pour l’instant"
                  description="Vos revenus, dépenses, charges et crédits apparaîtront ici au fil de vos saisies."
                  action={
                    <Button variante="secondaire" iconeGauche={ArrowLeft} onClick={() => navigate('/')}>
                      Tableau de bord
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
                      {groupe.lignes.map((l) => (
                        <li
                          key={l.id}
                          className={
                            surlignage === l.libelle ? 'rounded-lg shadow-focus transition-shadow duration-150' : ''
                          }
                        >
                          <ListRow
                            pastille={<Pastille icone={ICONE_TYPE[l.type]} ton={TON_TYPE[l.type]} />}
                            titre={l.libelle}
                            meta={
                              <>
                                {LIBELLE_TYPE_COURT[l.type]} · {formatDateAffichee(l.date)}
                                {l.type === 'epargne' && l.sousType !== undefined
                                  ? ` · ${l.sousType === 'versement' ? 'Versement' : 'Retrait'}`
                                  : ''}
                                {l.estEcheance ? '' : l.type !== 'epargne' && l.note != null && l.note !== '' ? ` · ${l.note}` : ''}
                              </>
                            }
                            montant={l.montant}
                            sens={l.sens === 'entree' ? 'positif' : l.sens === 'sortie' ? 'negatif' : 'neutre'}
                            badge={badgeStatut(l)}
                            onClick={() => ouvreEdition(l)}
                            actions={
                              <MenuActions
                                label={`Actions de « ${l.libelle} »`}
                                titreFeuille={l.libelle}
                                descriptionFeuille={`${LIBELLE_TYPE_COURT[l.type]} · ${formatDateAffichee(l.date)}`}
                                entrees={entreesMenu(l)}
                              />
                            }
                          />
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
                {affichees.length > limite && (
                  <Button variante="ghost" pleineLargeur onClick={() => setLimite((x) => x + 20)}>
                    Charger plus ({affichees.length - limite} restants)
                  </Button>
                )}
              </div>
            )}
          </>
        ) : (
          <>
            {/* Section « Supprimé » (§3) */}
            <Card as="section">
              <p className="text-sm text-text-muted">
                <span className="tabular font-medium text-text-main">{supprimees.length}</span>{' '}
                opération{supprimees.length > 1 ? 's' : ''} supprimée{supprimees.length > 1 ? 's' : ''}
                {plusAncienne !== null && (
                  <>
                    {' · la plus ancienne le '}
                    <span className="tabular">{formatDateAffichee(plusAncienne)}</span>
                  </>
                )}
              </p>
            </Card>

            <section aria-label="Recherche et filtres" className="space-y-3">
              <TextInput
                label="Rechercher une opération"
                type="search"
                value={filtresSupprime.recherche}
                onChange={(e) => setFiltresSupprime((f) => ({ ...f, recherche: e.target.value }))}
                placeholder="Nom de l’opération…"
              />
              <div className="grid grid-cols-2 gap-3">
                <SelectInput
                  label="Type"
                  value={filtresSupprime.type}
                  onChange={(e) =>
                    setFiltresSupprime((f) => ({ ...f, type: e.target.value as FiltresSupprime['type'] }))
                  }
                  options={[
                    { value: 'tous', label: 'Tous' },
                    { value: 'revenu', label: 'Revenu' },
                    { value: 'depense', label: 'Dépense' },
                    { value: 'charge', label: 'Charge' },
                    { value: 'credit', label: 'Crédit' },
                    { value: 'epargne', label: 'Épargne' },
                  ]}
                />
                <SelectInput
                  label="Tri"
                  value={filtresSupprime.tri}
                  onChange={(e) =>
                    setFiltresSupprime((f) => ({ ...f, tri: e.target.value as FiltresSupprime['tri'] }))
                  }
                  options={[
                    { value: 'date-desc', label: 'Suppression (récent)' },
                    { value: 'date-asc', label: 'Suppression (ancien)' },
                    { value: 'montant-desc', label: 'Montant (décroissant)' },
                    { value: 'montant-asc', label: 'Montant (croissant)' },
                  ]}
                />
              </div>
            </section>

            {supprimees.length === 0 ? (
              filtresSupprime.recherche.trim() !== '' || filtresSupprime.type !== 'tous' ? (
                <EmptyState
                  icone={Trash2}
                  titre="Aucune opération supprimée ne correspond"
                  description="Aucune opération supprimée ne correspond à cette recherche."
                  action={
                    <Button
                      variante="secondaire"
                      onClick={() => setFiltresSupprime({ ...FILTRES_SUPPRIME_VIDES })}
                    >
                      Effacer la recherche
                    </Button>
                  }
                />
              ) : (
                <EmptyState
                  icone={Trash2}
                  titre="Aucune opération supprimée"
                  description="Les opérations que vous supprimez apparaîtront ici et pourront être restaurées à tout moment."
                />
              )
            ) : (
              <ul className="divide-y divide-neutral-100 dark:divide-white/5">
                {supprimees.map((s) => {
                  const type = s.nature === 'objectif' || s.nature === 'mouvement_epargne' ? 'epargne' : s.nature;
                  const nbEnfants = s.payload.enfants.length;
                  return (
                    <li key={s.id}>
                      <ListRow
                        pastille={<Pastille icone={ICONE_TYPE[type]} ton={TON_TYPE[type]} />}
                        titre={s.libelle}
                        meta={
                          <>
                            {LIBELLE_TYPE_COURT[type]} · supprimé le {formatDateAffichee(s.date_suppression)}
                            {nbEnfants > 0 ? ` · ${nbEnfants} échéance${nbEnfants > 1 ? 's' : ''} liée${nbEnfants > 1 ? 's' : ''}` : ''}
                          </>
                        }
                        montant={s.montant}
                        sens={s.sens === 'entree' ? 'positif' : s.sens === 'sortie' ? 'negatif' : 'neutre'}
                        badge={{ texte: 'Supprimé', ton: 'neutre' }}
                        actions={
                          <MenuActions
                            label={`Actions de « ${s.libelle} » supprimé`}
                            titreFeuille={s.libelle}
                            descriptionFeuille={`${LIBELLE_TYPE_COURT[type]} · supprimé le ${formatDateAffichee(s.date_suppression)}`}
                            entrees={[
                              {
                                cle: 'restaurer',
                                libelle: 'Restaurer',
                                icone: Undo2,
                                onSelect: () => setDlgRestauration(s),
                              },
                              {
                                cle: 'definitive',
                                libelle: 'Supprimer définitivement',
                                icone: Trash2,
                                dangereux: true,
                                onSelect: () => setDlgDefinitive(s),
                              },
                            ]}
                          />
                        }
                      />
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        )}
      </main>

      {/* Annulation de paiement (§4.2 — textes exacts) + impact chiffré */}
      <ConfirmDialog
        ouvert={dlgPaiement !== null}
        onFermer={() => setDlgPaiement(null)}
        titre="Annuler ce paiement ?"
        description="L'opération repassera en à payer, vos soldes et statistiques seront recalculés."
        libelleAnnuler="Retour"
        libelleConfirmer="Annuler le paiement"
        onConfirmer={() => void surAnnulationPaiement()}
      >
        {dlgPaiement !== null && (
          <div className="flex items-center gap-3 rounded-lg border border-border p-3">
            <Pastille icone={ICONE_TYPE[dlgPaiement.type]} ton={TON_TYPE[dlgPaiement.type]} />
            <div className="flex-1">
              <p className="font-medium text-text-main">{dlgPaiement.libelle}</p>
              <p className="tabular text-sm text-text-muted">{formatMontant(dlgPaiement.montant)}</p>
              <p className="text-sm text-text-muted">
                Payé le {formatDateAffichee(dlgPaiement.date_paiement ?? dlgPaiement.date)}
              </p>
              <p className="text-sm text-text-muted">
                Après : à payer (échéance du {formatDateAffichee(dlgPaiement.date)})
              </p>
            </div>
          </div>
        )}
        {dlgPaiement !== null &&
          (() => {
            const impact = simuleChangementStatut(
              donnees,
              { type: dlgPaiement.type, estEcheance: dlgPaiement.estEcheance, idSource: dlgPaiement.idSource },
              false,
              aujourdhui(),
            );
            return (
              <p className="text-sm font-medium text-text-main">
                Votre solde passera de {formatMontant(impact.soldeAvant)} à{' '}
                {formatMontant(impact.soldeApres)}.
              </p>
            );
          })()}
      </ConfirmDialog>

      {/* Confirmation de marquage payé/à payer avec impact chiffré */}
      <ConfirmImpact
        ouvert={dlgMarquage !== null}
        onFermer={() => setDlgMarquage(null)}
        titre={
          dlgMarquage?.versPaye === true
            ? dlgMarquage.ligne.type === 'revenu'
              ? 'Marquer ce revenu reçu ?'
              : dlgMarquage.ligne.type === 'epargne'
                ? 'Marquer ce mouvement réalisé ?'
                : 'Marquer cette opération payée ?'
            : 'Repasser cette opération en à payer ?'
        }
        libelle={dlgMarquage?.ligne.libelle ?? ''}
        montant={dlgMarquage?.ligne.montant ?? 0}
        impact={dlgMarquage?.impact ?? { soldeAvant: 0, soldeApres: 0, sansImpact: true }}
        libelleConfirmer={
          dlgMarquage?.versPaye === true
            ? dlgMarquage.ligne.type === 'revenu'
              ? 'Marquer reçu'
              : dlgMarquage.ligne.type === 'epargne'
                ? 'Marquer réalisé'
                : 'Marquer payé'
            : 'Marquer à payer'
        }
        onConfirmer={() => void executeMarquage()}
        note={
          dlgMarquage?.ligne.type === 'epargne'
            ? 'L’épargne ne déplace jamais d’argent du compte bancaire (D2).'
            : undefined
        }
      />

      {/* Suppression d'une opération (§4.1) */}
      <ConfirmDialog
        ouvert={dlgSuppression !== null}
        onFermer={() => setDlgSuppression(null)}
        titre={
          dlgSuppression === null
            ? ''
            : dlgSuppression.type === 'depense'
              ? 'Supprimer cette dépense ?'
              : dlgSuppression.type === 'revenu'
                ? 'Supprimer ce revenu ?'
                : 'Supprimer ce mouvement ?'
        }
        description="L’opération sera retirée du journal et placée dans « Supprimé ». Vous pourrez annuler juste après."
        libelleConfirmer="Supprimer"
        dangereux
        onConfirmer={() => void surSuppressionLigne()}
      />

      {/* Restauration (§3.6) */}
      <ConfirmDialog
        ouvert={dlgRestauration !== null}
        onFermer={() => setDlgRestauration(null)}
        titre="Restaurer cette opération ?"
        description={
          dlgRestauration === null
            ? ''
            : `« ${dlgRestauration.libelle} » et ses échéances liées réapparaîtront dans le journal, soldes et statistiques recalculés.`
        }
        libelleAnnuler="Retour"
        libelleConfirmer="Restaurer"
        onConfirmer={() => void surRestauration()}
      />

      {/* Suppression définitive (§4.3 — textes exacts) */}
      <ConfirmDialog
        ouvert={dlgDefinitive !== null}
        onFermer={() => setDlgDefinitive(null)}
        titre="Supprimer définitivement ?"
        description={
          dlgDefinitive === null
            ? ''
            : `« ${dlgDefinitive.libelle} » et ses échéances liées seront effacées définitivement. Cette action est irréversible.`
        }
        libelleAnnuler="Retour"
        libelleConfirmer="Supprimer définitivement"
        dangereux
        onConfirmer={() => void surSuppressionDefinitive()}
      />
    </div>
  );
}
