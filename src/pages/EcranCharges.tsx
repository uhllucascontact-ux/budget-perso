/**
 * Écran Charges fixes & abonnements (SPEC-UI §4.5) — cartes, statut du mois,
 * marquage payé rapide (§2.5, transaction atomique du repository — aucune
 * écriture dans `depenses`, donc aucun double comptage §6.1).
 */
import { useMemo, useState } from 'react';
import { Pencil, Plus, Receipt, Search, X } from 'lucide-react';
import { Button, IconButton } from '../components/Button';
import { Card } from '../components/Card';
import { SelectInput, Switch, TextInput } from '../components/Champs';
import { PastilleCategorie } from '../components/CategorySelect';
import { ConfirmImpact } from '../components/ConfirmImpact';
import { EmptyState } from '../components/EmptyState';
import { PageHeader } from '../components/PageHeader';
import { Badge, type Ton } from '../components/Badge';
import { useToast } from '../components/Toasts';
import { useDonnees } from '../donnees';
import { useFormulaires } from '../formulaires';
import { annulePaiement, marqueEcheancePayee } from '../db/repositories';
import { aujourdhui, estDansMois, moisDe } from '../engine/dates';
import { simuleChangementStatut, type ImpactStatut } from '../impactStatut';
import { formatMontant, formatDateAffichee } from '../format';
import type { Charge, EcheanceCharge, FrequenceUnite } from '../types';
import { montantMensuelEquivalent, totalMensuelEquivalent } from './logiqueCharges';

interface ConfirmationBascule {
  charge: Charge;
  echeance: EcheanceCharge;
  versPaye: boolean;
  impact: ImpactStatut;
}

const LIBELLE_UNITE: Record<FrequenceUnite, string> = {
  jours: 'jour(s)',
  semaines: 'semaine(s)',
  mois: 'mois',
};

type FiltreStatut = 'tous' | 'payee' | 'a-payer' | 'pause';

export function EcranCharges() {
  const { donnees, rafraichit } = useDonnees();
  const { ouvreCharge } = useFormulaires();
  const { afficheToast } = useToast();

  const [recherche, setRecherche] = useState('');
  const [categorieId, setCategorieId] = useState('tous');
  const [unite, setUnite] = useState<'tous' | FrequenceUnite>('tous');
  const [statut, setStatut] = useState<FiltreStatut>('tous');
  const [confirmation, setConfirmation] = useState<ConfirmationBascule | null>(null);

  const moisCourant = moisDe(aujourdhui());
  const rangs = useMemo(() => {
    const map = new Map<string, number>();
    donnees.categories.forEach((c, i) => map.set(c.id, i));
    return map;
  }, [donnees.categories]);
  const categorieParId = useMemo(
    () => new Map(donnees.categories.map((c) => [c.id, c])),
    [donnees.categories],
  );

  function echeanceDuMois(chargeId: string): EcheanceCharge | undefined {
    return donnees.echeances_charges.find(
      (e) => e.charge_id === chargeId && estDansMois(e.date_echeance, moisCourant),
    );
  }

  const affichees = donnees.charges.filter((c) => {
    if (recherche.trim() !== '' && !c.libelle.toLowerCase().includes(recherche.trim().toLowerCase())) {
      return false;
    }
    if (categorieId !== 'tous' && c.categorie_id !== categorieId) return false;
    if (unite !== 'tous' && c.frequence_unite !== unite) return false;
    if (statut !== 'tous') {
      if (statut === 'pause' && c.actif) return false;
      if (statut !== 'pause') {
        if (!c.actif) return false;
        const ech = echeanceDuMois(c.id);
        if (statut === 'payee' && ech?.statut !== 'paye') return false;
        if (statut === 'a-payer' && ech?.statut === 'paye') return false;
      }
    }
    return true;
  });

  const echeancesMois = donnees.echeances_charges.filter((e) => estDansMois(e.date_echeance, moisCourant));
  const dejaPaye = echeancesMois.filter((e) => e.statut === 'paye').reduce((s, e) => s + e.montant, 0);
  const restant = echeancesMois.filter((e) => e.statut === 'en_attente').reduce((s, e) => s + e.montant, 0);
  const filtresActifs =
    recherche.trim() !== '' || categorieId !== 'tous' || unite !== 'tous' || statut !== 'tous';

  function surToggle(charge: Charge, ech: EcheanceCharge | undefined): void {
    if (ech === undefined) {
      afficheToast({
        type: 'info',
        message: `Aucune échéance ce mois-ci pour « ${charge.libelle} ».`,
      });
      return;
    }
    // Aucune écriture avant confirmation : l'impact annoncé est calculé par le
    // moteur (jamais estimé).
    const versPaye = ech.statut !== 'paye';
    const impact = simuleChangementStatut(
      donnees,
      { type: 'charge', estEcheance: true, idSource: ech.id },
      versPaye,
      aujourdhui(),
    );
    setConfirmation({ charge, echeance: ech, versPaye, impact });
  }

  async function executeBascule(): Promise<void> {
    const cible = confirmation;
    if (cible === null) return;
    const { charge, echeance, versPaye } = cible;
    try {
      if (versPaye) {
        await marqueEcheancePayee('charge', echeance.id, echeance.date_echeance);
      } else {
        await annulePaiement('charge', echeance.id);
      }
      await rafraichit();
      afficheToast({
        type: versPaye ? 'succes' : 'info',
        message: versPaye
          ? `« ${charge.libelle} » marquée comme payée le ${formatDateAffichee(aujourdhui())}.`
          : `« ${charge.libelle} » remise à payer.`,
        action: {
          label: 'Rétablir',
          onClick: () => {
            void (async () => {
              try {
                if (versPaye) {
                  await annulePaiement('charge', echeance.id);
                } else {
                  // Retour à l'état précédent : le paiement est ré-appliqué à
                  // sa date d'origine (jamais « aujourd'hui », §6.2).
                  await marqueEcheancePayee('charge', echeance.id, echeance.date_paiement ?? echeance.date_echeance);
                }
                await rafraichit();
                afficheToast({ type: 'info', message: `Statut de « ${charge.libelle} » rétabli.` });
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
    } catch (e) {
      afficheToast({
        type: 'erreur',
        message: e instanceof Error ? e.message : 'Modification du statut impossible.',
      });
    }
  }

  return (
    <div className="animate-ecran">
      <PageHeader
        titre="Charges"
        actions={
          <>
            <Button
              taille="sm"
              iconeGauche={Plus}
              onClick={() => ouvreCharge()}
              className="hidden lg:inline-flex"
            >
              Nouvelle charge
            </Button>
            <IconButton
              icone={Plus}
              label="Ajouter une charge"
              onClick={() => ouvreCharge()}
              className="lg:hidden"
            />
          </>
        }
      />
      <main className="mx-auto max-w-[1120px] space-y-4 px-4 pb-24 lg:space-y-6 lg:px-8 lg:pb-8">
        {/* Synthèse (§4.5) */}
        <Card as="section">
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <p className="text-sm text-text-muted">
              Total mensuel équivalent :{' '}
              <span className="tabular text-lg font-bold text-text-main">
                {formatMontant(totalMensuelEquivalent(donnees.charges))}
              </span>
            </p>
            <p className="text-sm text-text-muted">
              Déjà payé ce mois :{' '}
              <span className="tabular font-medium text-text-main">{formatMontant(dejaPaye)}</span>
            </p>
            <p className="text-sm text-text-muted">
              Restant ce mois :{' '}
              <span className="tabular font-medium text-text-main">{formatMontant(restant)}</span>
            </p>
          </div>
        </Card>

        {/* Recherche + filtres */}
        <section aria-label="Recherche et filtres" className="space-y-3">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-neutral-400"
              aria-hidden="true"
            />
            <TextInput
              label="Rechercher une charge"
              type="search"
              value={recherche}
              onChange={(e) => setRecherche(e.target.value)}
              placeholder="Nom de la charge…"
              className="[&_input]:pl-10"
            />
            {recherche !== '' && (
              <IconButton
                icone={X}
                label="Effacer la recherche"
                onClick={() => setRecherche('')}
                className="absolute right-1 top-[30px]"
                taille="sm"
              />
            )}
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <SelectInput
              label="Catégorie"
              value={categorieId}
              onChange={(e) => setCategorieId(e.target.value)}
              options={[
                { value: 'tous', label: 'Toutes' },
                ...donnees.categories
                  .filter((c) => c.type === 'depense')
                  .map((c) => ({ value: c.id, label: c.nom })),
              ]}
            />
            <SelectInput
              label="Fréquence"
              value={unite}
              onChange={(e) => setUnite(e.target.value as 'tous' | FrequenceUnite)}
              options={[
                { value: 'tous', label: 'Toutes' },
                { value: 'jours', label: 'Jours' },
                { value: 'semaines', label: 'Semaines' },
                { value: 'mois', label: 'Mois' },
              ]}
            />
            <SelectInput
              label="Statut"
              value={statut}
              onChange={(e) => setStatut(e.target.value as FiltreStatut)}
              options={[
                { value: 'tous', label: 'Tous' },
                { value: 'payee', label: 'Payée ce mois' },
                { value: 'a-payer', label: 'À payer ce mois' },
                { value: 'pause', label: 'En pause' },
              ]}
            />
          </div>
          {filtresActifs && (
            <Button
              variante="ghost"
              taille="sm"
              onClick={() => {
                setRecherche('');
                setCategorieId('tous');
                setUnite('tous');
                setStatut('tous');
              }}
            >
              Réinitialiser les filtres
            </Button>
          )}
        </section>

        <p aria-live="polite" className="sr-only">
          {affichees.length} charges affichées
        </p>

        {/* Cartes (§4.5 : cartes, pas lignes fines) */}
        {affichees.length === 0 ? (
          <EmptyState
            icone={Receipt}
            titre={
              filtresActifs
                ? 'Aucune charge ne correspond'
                : 'Aucune charge pour l’instant'
            }
            description={
              filtresActifs
                ? 'Aucune charge ne correspond à ces filtres.'
                : 'Ajoutez vos charges fixes et abonnements (loyer, internet, streaming…) pour suivre vos prélèvements.'
            }
            action={
              filtresActifs ? (
                <Button
                  variante="secondaire"
                  onClick={() => {
                    setRecherche('');
                    setCategorieId('tous');
                    setUnite('tous');
                    setStatut('tous');
                  }}
                >
                  Réinitialiser les filtres
                </Button>
              ) : (
                <Button variante="primaire" iconeGauche={Plus} onClick={() => ouvreCharge()}>
                  Ajouter une charge
                </Button>
              )
            }
          />
        ) : (
          <ul className="space-y-3">
            {affichees.map((charge) => {
              const categorie = categorieParId.get(charge.categorie_id);
              const ech = echeanceDuMois(charge.id);
              const badge: { texte: string; ton: Ton } = !charge.actif
                ? { texte: 'En pause', ton: 'neutre' }
                : ech?.statut === 'paye'
                  ? { texte: 'Payé', ton: 'positif' }
                  : { texte: 'À payer', ton: 'warning' };
              return (
                <li key={charge.id}>
                  <Card as="article" className="!p-4">
                    <div className="flex items-start gap-3">
                      {categorie !== undefined && (
                        <PastilleCategorie categorie={categorie} rang={rangs.get(categorie.id) ?? 0} taille="lg" />
                      )}
                      <button
                        type="button"
                        onClick={() => ouvreCharge(charge)}
                        className="min-w-0 flex-1 rounded-lg text-left focus-visible:shadow-focus focus-visible:outline-none"
                      >
                        <p className="flex flex-wrap items-center gap-2">
                          <span className="text-base font-semibold text-text-main">{charge.libelle}</span>
                          <Badge ton={badge.ton}>{badge.texte}</Badge>
                        </p>
                        <p className="mt-1 text-sm text-text-muted">
                          <span className="tabular text-lg font-bold text-text-main">
                            {formatMontant(charge.montant)}
                          </span>{' '}
                          · tous les {charge.frequence_valeur} {LIBELLE_UNITE[charge.frequence_unite]}
                        </p>
                        <p className="mt-1 text-xs text-text-muted">
                          {categorie?.nom ?? 'Sans catégorie'}
                          {charge.moyen_paiement != null && charge.moyen_paiement !== ''
                            ? ` · ${charge.moyen_paiement}`
                            : ''}
                          {charge.date_fin !== null ? ` · jusqu’au ${formatDateAffichee(charge.date_fin)}` : ''}
                          {charge.note != null && charge.note !== '' ? ` · ${charge.note}` : ''}
                        </p>
                        <p className="mt-1 text-xs text-text-muted">
                          Équivalent mensuel :{' '}
                          <span className="tabular">
                            {formatMontant(
                              montantMensuelEquivalent(
                                charge.montant,
                                charge.frequence_unite,
                                charge.frequence_valeur,
                              ),
                            )}
                          </span>
                        </p>
                      </button>
                      <div className="flex flex-col items-center gap-1">
                        <Switch
                          label={`Marquer « ${charge.libelle} » payée ce mois`}
                          coche={ech?.statut === 'paye'}
                          onCoche={() => surToggle(charge, ech)}
                        />
                        <IconButton
                          icone={Pencil}
                          label={`Modifier « ${charge.libelle} »`}
                          onClick={() => ouvreCharge(charge)}
                          taille="sm"
                        />
                      </div>
                    </div>
                  </Card>
                </li>
              );
            })}
          </ul>
        )}
      </main>

      {/* Confirmation avec impact chiffré (mission « sécurisation ») */}
      <ConfirmImpact
        ouvert={confirmation !== null}
        onFermer={() => setConfirmation(null)}
        titre={
          confirmation?.versPaye === true
            ? 'Marquer cette charge payée ?'
            : 'Repasser cette charge en à payer ?'
        }
        libelle={confirmation?.charge.libelle ?? ''}
        montant={confirmation?.echeance.montant ?? 0}
        impact={confirmation?.impact ?? { soldeAvant: 0, soldeApres: 0, sansImpact: true }}
        libelleConfirmer={confirmation?.versPaye === true ? 'Marquer payée' : 'Marquer à payer'}
        onConfirmer={() => void executeBascule()}
      >
        <p className="text-sm text-text-muted">
          Échéance du{' '}
          {confirmation !== null ? formatDateAffichee(confirmation.echeance.date_echeance) : ''}. Le
          changement pourra être annulé avec « Rétablir » juste après la validation.
        </p>
      </ConfirmImpact>
    </div>
  );
}
