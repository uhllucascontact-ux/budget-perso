/**
 * Écran Crédits (SPEC-UI §4.6) — cartes avec capital restant dû (§5.2),
 * progression du remboursement, part capital/intérêts, prochaine échéance et
 * marquage de la mensualité payée (le `crd_apres` est posé par le repository).
 */
import { useMemo, useState } from 'react';
import { Check, CreditCard, Pencil, Plus } from 'lucide-react';
import { Button, IconButton } from '../components/Button';
import { Card } from '../components/Card';
import { Badge } from '../components/Badge';
import { ConfirmImpact } from '../components/ConfirmImpact';
import { EmptyState } from '../components/EmptyState';
import { PageHeader } from '../components/PageHeader';
import { ProgressBar } from '../components/ProgressBar';
import { useToast } from '../components/Toasts';
import { useDonnees } from '../donnees';
import { useFormulaires } from '../formulaires';
import { annulePaiement, marqueEcheancePayee } from '../db/repositories';
import { aujourdhui } from '../engine/dates';
import { simuleChangementStatut, type ImpactStatut } from '../impactStatut';
import { formatDateAffichee, formatMontant, formatPourcent } from '../format';
import type { Credit, EcheanceCredit } from '../types';
import { syntheseCredit } from './logiqueCharges';

interface ConfirmationPaiement {
  credit: Credit;
  echeance: EcheanceCredit;
  impact: ImpactStatut;
}

export function EcranCredits() {
  const { donnees, rafraichit } = useDonnees();
  const { ouvreCredit } = useFormulaires();
  const { afficheToast } = useToast();
  const [paiement, setPaiement] = useState(false);
  const [confirmation, setConfirmation] = useState<ConfirmationPaiement | null>(null);

  const echeancesParCredit = useMemo(() => {
    const map = new Map<string, EcheanceCredit[]>();
    for (const e of donnees.echeances_credits) {
      const liste = map.get(e.credit_id) ?? [];
      liste.push(e);
      map.set(e.credit_id, liste);
    }
    return map;
  }, [donnees.echeances_credits]);

  function surPaiement(credit: Credit, echeance: EcheanceCredit | undefined): void {
    if (echeance === undefined) {
      afficheToast({
        type: 'info',
        message: `Aucune mensualité en attente pour « ${credit.libelle} ».`,
      });
      return;
    }
    // Confirmation avec impact chiffré : le solde annoncé est calculé par le
    // moteur (jamais estimé) avant toute écriture.
    const impact = simuleChangementStatut(
      donnees,
      { type: 'credit', estEcheance: true, idSource: echeance.id },
      true,
      aujourdhui(),
    );
    setConfirmation({ credit, echeance, impact });
  }

  async function executePaiement(): Promise<void> {
    const cible = confirmation;
    if (cible === null) return;
    setPaiement(true);
    try {
      await marqueEcheancePayee('credit', cible.echeance.id, cible.echeance.date_echeance);
      await rafraichit();
      afficheToast({
        type: 'succes',
        message: `Mensualité de « ${cible.credit.libelle} » payée le ${formatDateAffichee(aujourdhui())}.`,
        action: {
          label: 'Rétablir',
          onClick: () => {
            void (async () => {
              try {
                await annulePaiement('credit', cible.echeance.id);
                await rafraichit();
                afficheToast({
                  type: 'info',
                  message: `Mensualité de « ${cible.credit.libelle} » repassée en à payer.`,
                });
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
        message: e instanceof Error ? e.message : 'Enregistrement du paiement impossible.',
      });
    } finally {
      setPaiement(false);
    }
  }

  return (
    <div className="animate-ecran">
      <PageHeader
        titre="Crédits"
        actions={
          <>
            <Button
              taille="sm"
              iconeGauche={Plus}
              onClick={() => ouvreCredit()}
              className="hidden lg:inline-flex"
            >
              Nouveau crédit
            </Button>
            <IconButton
              icone={Plus}
              label="Ajouter un crédit"
              onClick={() => ouvreCredit()}
              className="lg:hidden"
            />
          </>
        }
      />
      <main className="mx-auto max-w-[1120px] space-y-4 px-4 pb-24 lg:space-y-6 lg:px-8 lg:pb-8">
        <p aria-live="polite" className="sr-only">
          {donnees.credits.length} crédits affichés
        </p>

        {donnees.credits.length === 0 ? (
          <EmptyState
            icone={CreditCard}
            titre="Aucun crédit pour l’instant"
            description="Ajoutez vos prêts pour suivre le capital restant dû, les mensualités et la durée restante."
            action={
              <Button variante="primaire" iconeGauche={Plus} onClick={() => ouvreCredit()}>
                Ajouter un crédit
              </Button>
            }
          />
        ) : (
          <ul className="space-y-4">
            {donnees.credits.map((credit) => {
              const echeances = echeancesParCredit.get(credit.id) ?? [];
              const s = syntheseCredit(credit, echeances);
              const prochaine = echeances
                .filter((e) => e.statut === 'en_attente')
                .sort((a, b) => (a.date_echeance < b.date_echeance ? -1 : 1))[0];
              const termine = credit.statut === 'termine' || s.dureeRestanteMois === 0;
              return (
                <li key={credit.id}>
                  <Card as="article">
                    <div className="flex items-start gap-3">
                      <button
                        type="button"
                        onClick={() => ouvreCredit(credit)}
                        className="min-w-0 flex-1 rounded-lg text-left focus-visible:shadow-focus focus-visible:outline-none"
                      >
                        <p className="flex flex-wrap items-center gap-2">
                          <span className="text-base font-semibold text-text-main">{credit.libelle}</span>
                          <Badge ton={termine ? 'positif' : 'neutre'}>
                            {termine ? 'Terminé' : 'En cours'}
                          </Badge>
                          {!termine && prochaine !== undefined && (
                            <Badge ton="warning">
                              {`Prochaine échéance ${formatDateAffichee(prochaine.date_echeance)}`}
                            </Badge>
                          )}
                        </p>
                        <p className="mt-2">
                          <span className="text-sm text-text-muted">Capital restant dû : </span>
                          <span className="tabular text-2xl font-bold text-text-main lg:text-3xl">
                            {formatMontant(s.crd)}
                          </span>
                        </p>
                        <p className="mt-1 text-sm text-text-muted">
                          Mensualité <span className="tabular">{formatMontant(credit.mensualite)}</span>
                          {credit.taux_annuel > 0 && (
                            <> · taux {formatPourcent(credit.taux_annuel, 2)}</>
                          )}
                          {' · '}
                          <span className="tabular">{s.dureeRestanteMois}</span> mensualités restantes
                        </p>
                        <div className="mt-3">
                          <ProgressBar
                            valeur={s.capitalRembourse}
                            maximum={credit.capital_initial}
                            label={`Capital remboursé pour ${credit.libelle}`}
                          />
                          <p className="mt-1 text-xs text-text-muted">
                            Capital remboursé <span className="tabular">{formatMontant(s.capitalRembourse)}</span>{' '}
                            · dont intérêts <span className="tabular">{formatMontant(s.interetsPayes)}</span> ·{' '}
                            {formatPourcent(s.progression)} du prêt
                          </p>
                        </div>
                      </button>
                      <div className="flex flex-col items-center gap-1">
                        <IconButton
                          icone={Pencil}
                          label={`Modifier « ${credit.libelle} »`}
                          onClick={() => ouvreCredit(credit)}
                          taille="sm"
                        />
                      </div>
                    </div>
                    {!termine && (
                      <div className="mt-4 border-t border-border pt-4">
                        <Button
                          variante="primaire"
                          taille="sm"
                          iconeGauche={Check}
                          chargement={paiement}
                          onClick={() => surPaiement(credit, prochaine)}
                          pleineLargeur={false}
                        >
                          Payer la mensualité
                          {prochaine !== undefined ? ` du ${formatDateAffichee(prochaine.date_echeance)}` : ''}
                        </Button>
                      </div>
                    )}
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
        titre="Marquer cette mensualité payée ?"
        libelle={confirmation?.credit.libelle ?? ''}
        montant={confirmation?.echeance.mensualite ?? 0}
        impact={confirmation?.impact ?? { soldeAvant: 0, soldeApres: 0, sansImpact: true }}
        libelleConfirmer="Marquer payée"
        onConfirmer={() => void executePaiement()}
      >
        <p className="text-sm text-text-muted">
          Échéance du{' '}
          {confirmation !== null ? formatDateAffichee(confirmation.echeance.date_echeance) : ''}. Le
          paiement pourra être annulé depuis le Journal, ou rétabli ici avec « Rétablir ».
        </p>
      </ConfirmImpact>
    </div>
  );
}
