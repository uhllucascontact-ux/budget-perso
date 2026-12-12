/**
 * Formulaire Charge fixe / abonnement (SPEC-UI §2.7 / §4.5) — création/édition.
 * - Fréquence §2.1 (jour ancre = jour de la date de début) ; édition §7.8 :
 *   les échéances passées/payées ne bougent pas, les futures sont régénérées
 *   par le repository (`planifieRegenerationEcheances`).
 * - Statut payé/à payer de l'échéance du mois (§2.5, transaction atomique du
 *   repository — jamais d'écriture dans `depenses`, aucun double comptage).
 * - Suppression §6.3 + toast « Annuler » (restauration à l'identique).
 */
import { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { Button } from '../components/Button';
import {
  DateInput,
  FrequenceInput,
  MontantInput,
  NoteInput,
  Switch,
  TextInput,
  SelectInput,
  type Frequence,
} from '../components/Champs';
import { CategorySelect } from '../components/CategorySelect';
import { ConfirmImpact } from '../components/ConfirmImpact';
import { BandeauErreur } from '../components/ErrorState';
import { ConfirmDialog, Modal } from '../components/Modal';
import { useToast } from '../components/Toasts';
import { useDonnees } from '../donnees';
import {
  ajouteCharge,
  annulePaiement,
  majCharge,
  marqueEcheancePayee,
  supprimeCharge,
} from '../db/repositories';
import { annuleSuppression } from '../db/restaurations';
import { aujourdhui, estDansMois, moisDe } from '../engine/dates';
import { simuleAjout, simuleChangementStatut, type ImpactStatut } from '../impactStatut';
import type { NouvelleCharge } from '../db/repositories';
import type { Charge, DateISO, EcheanceCharge, Id } from '../types';
import { aDesErreurs, estDateValide, valideSaisie, type ErreursSaisie } from './validation';

const MOYENS_PAIEMENT = [
  'Carte bancaire',
  'Prélèvement automatique',
  'Virement',
  'Espèces',
  'Autre',
];

export interface FormulaireChargeProps {
  ouvert: boolean;
  edition: Charge | null;
  onFermer: () => void;
}

export function FormulaireCharge({ ouvert, edition, onFermer }: FormulaireChargeProps) {
  const { donnees, rafraichit } = useDonnees();
  const { afficheToast } = useToast();

  const [libelle, setLibelle] = useState('');
  const [montant, setMontant] = useState<number | null>(null);
  const [categorieId, setCategorieId] = useState<Id>('');
  const [frequence, setFrequence] = useState<Frequence>({ unite: 'mois', valeur: 1 });
  const [dateDebut, setDateDebut] = useState<DateISO | ''>(aujourdhui());
  const [dateFin, setDateFin] = useState<DateISO | ''>('');
  const [moyenPaiement, setMoyenPaiement] = useState('');
  const [description, setDescription] = useState('');
  const [payeeCeMois, setPayeeCeMois] = useState(false);
  const [datePaiementMois, setDatePaiementMois] = useState<DateISO | ''>(aujourdhui());

  const [erreurs, setErreurs] = useState<ErreursSaisie>({});
  const [erreurGlobale, setErreurGlobale] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [confirmSuppression, setConfirmSuppression] = useState(false);
  const [confirmationStatut, setConfirmationStatut] = useState<{
    impact: ImpactStatut;
    statutPrecedentEch: 'paye' | 'en_attente' | 'ignore';
    datePrecedente: DateISO | null;
  } | null>(null);

  // Échéance du mois en cours pour la charge éditée (statut payé/à payer).
  function echeanceDuMois(chargeId: Id): EcheanceCharge | undefined {
    const mois = moisDe(aujourdhui());
    return donnees.echeances_charges.find(
      (e) => e.charge_id === chargeId && estDansMois(e.date_echeance, mois),
    );
  }

  useEffect(() => {
    if (!ouvert) return;
    setLibelle(edition?.libelle ?? '');
    setMontant(edition?.montant ?? null);
    setCategorieId(edition?.categorie_id ?? '');
    setFrequence({
      unite: edition?.frequence_unite ?? 'mois',
      valeur: edition?.frequence_valeur ?? 1,
    });
    setDateDebut(edition?.date_debut ?? aujourdhui());
    setDateFin(edition?.date_fin ?? '');
    setMoyenPaiement(edition?.moyen_paiement ?? '');
    setDescription(edition?.note ?? '');
    const echMois = edition === null ? undefined : echeanceDuMois(edition.id);
    setPayeeCeMois(echMois?.statut === 'paye');
    setDatePaiementMois(echMois?.date_paiement ?? echMois?.date_echeance ?? aujourdhui());
    setErreurs({});
    setErreurGlobale(null);
    setEnvoi(false);
    setConfirmSuppression(false);
  }, [ouvert, edition]);

  async function appliqueStatutMois(echeance: EcheanceCharge | undefined): Promise<void> {
    if (echeance === undefined) return;
    if (payeeCeMois) {
      // Date de paiement par défaut : la date de l'échéance du mois (jamais
      // « aujourd'hui »), sauf choix explicite de l'utilisateur.
      await marqueEcheancePayee(
        'charge',
        echeance.id,
        datePaiementMois === '' || !estDateValide(datePaiementMois) ? echeance.date_echeance : datePaiementMois,
      );
    } else if (echeance.statut === 'paye') {
      await annulePaiement('charge', echeance.id);
    }
  }

  async function surSoumission(): Promise<void> {
    setErreurGlobale(null);
    const e: ErreursSaisie = valideSaisie({ libelle, montant, date: dateDebut, categorieId });
    if (dateFin !== '' && !estDateValide(dateFin)) {
      e.dateFin = 'Indiquez une date de fin valide.';
    }
    setErreurs(e);
    if (aDesErreurs(e) || montant === null || dateDebut === '') return;

    const input: NouvelleCharge = {
      libelle: libelle.trim(),
      montant,
      categorie_id: categorieId,
      frequence_unite: frequence.unite,
      frequence_valeur: frequence.valeur,
      date_debut: dateDebut,
      date_fin: dateFin === '' ? null : dateFin,
      actif: true,
      moyen_paiement: moyenPaiement === '' ? null : moyenPaiement,
      note: description.trim() === '' ? null : description.trim(),
    };

    // Tout passage payée/à payer du mois est confirmé avec l'impact chiffré.
    const echPrecedente = edition === null ? undefined : echeanceDuMois(edition.id);
    const statutPrecedentEch = echPrecedente?.statut ?? 'en_attente';
    const changementStatut =
      edition === null ? payeeCeMois : payeeCeMois !== (echPrecedente?.statut === 'paye');
    if (changementStatut) {
      const datePaiement =
        datePaiementMois === '' || !estDateValide(datePaiementMois)
          ? echPrecedente?.date_echeance ?? dateDebut ?? aujourdhui()
          : datePaiementMois;
      const impact =
        edition === null || echPrecedente === undefined
          ? simuleAjout(donnees, {
              type: 'charge',
              montant: input.montant,
              date: aujourdhui(),
              versPaye: payeeCeMois,
              datePaiement,
            })
          : simuleChangementStatut(
              donnees,
              { type: 'charge', estEcheance: true, idSource: echPrecedente.id },
              payeeCeMois,
              datePaiement,
            );
      setConfirmationStatut({
        impact,
        statutPrecedentEch,
        datePrecedente: echPrecedente?.date_paiement ?? null,
      });
      return;
    }
    await enregistre(input, false, 'en_attente', null);
  }

  async function enregistre(
    input: NouvelleCharge,
    avecRetablir: boolean,
    statutPrecedentEch: 'paye' | 'en_attente' | 'ignore',
    datePrecedente: DateISO | null,
  ): Promise<void> {
    setEnvoi(true);
    try {
      let echeance: EcheanceCharge | undefined;
      if (edition === null) {
        const { charge, echeances } = await ajouteCharge(input);
        echeance = echeances.find((x) => estDansMois(x.date_echeance, moisDe(aujourdhui())));
        afficheToast({ type: 'succes', message: `Charge « ${charge.libelle} » ajoutée.` });
      } else {
        await majCharge(edition.id, input);
        echeance = echeanceDuMois(edition.id);
        afficheToast({ type: 'succes', message: `Charge « ${input.libelle} » modifiée.` });
      }
      await appliqueStatutMois(echeance);
      await rafraichit();
      onFermer();
      if (avecRetablir && echeance !== undefined) {
        const idEcheance = echeance.id;
        afficheToast({
          type: 'info',
          message: `Statut de « ${input.libelle} » confirmé.`,
          action: {
            label: 'Rétablir',
            onClick: () => {
              void (async () => {
                try {
                  if (statutPrecedentEch === 'paye') {
                    await marqueEcheancePayee('charge', idEcheance, datePrecedente ?? echeance.date_echeance);
                  } else {
                    await annulePaiement('charge', idEcheance);
                  }
                  await rafraichit();
                  afficheToast({ type: 'info', message: `Statut de « ${input.libelle} » rétabli.` });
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
      }
    } catch (err) {
      setErreurGlobale(err instanceof Error ? err.message : 'Enregistrement impossible.');
    } finally {
      setEnvoi(false);
    }
  }

  async function surSuppression(): Promise<void> {
    if (edition === null) return;
    try {
      const snapshot = await supprimeCharge(edition.id);
      await rafraichit();
      onFermer();
      afficheToast({
        type: 'succes',
        message: `Charge « ${edition.libelle} » supprimée.`,
        action: {
          label: 'Annuler',
          onClick: () => {
            void (async () => {
              try {
                await annuleSuppression(snapshot);
                await rafraichit();
                afficheToast({ type: 'info', message: `Charge « ${edition.libelle} » restaurée.` });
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
      setErreurGlobale(err instanceof Error ? err.message : 'Suppression impossible.');
      setConfirmSuppression(false);
    }
  }

  return (
    <>
      <Modal
        ouvert={ouvert}
        onFermer={onFermer}
        titre={edition === null ? 'Ajouter une charge' : 'Modifier la charge'}
        taille="lg"
        pied={
          <>
            {edition !== null && (
              <Button
                variante="destructif"
                iconeGauche={Trash2}
                onClick={() => setConfirmSuppression(true)}
                className="w-full md:mr-auto md:w-auto"
              >
                Supprimer
              </Button>
            )}
            <Button variante="ghost" onClick={onFermer} className="w-full md:w-auto">
              Annuler
            </Button>
            <Button
              variante="primaire"
              chargement={envoi}
              onClick={() => void surSoumission()}
              className="w-full md:w-auto"
            >
              {edition === null ? 'Ajouter' : 'Enregistrer'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {erreurGlobale !== null && <BandeauErreur message={erreurGlobale} />}

          <TextInput
            label="Libellé"
            value={libelle}
            onChange={(e) => setLibelle(e.target.value)}
            placeholder="Ex. : Loyer"
            erreur={erreurs.libelle}
            autoComplete="off"
          />

          <MontantInput
            label="Montant (€)"
            valeur={montant}
            onValeur={setMontant}
            erreur={erreurs.montant}
          />

          <CategorySelect
            type="depense"
            categories={donnees.categories}
            valeur={categorieId === '' ? null : categorieId}
            onValeur={setCategorieId}
            erreur={erreurs.categorie}
            onCategoriesChange={() => void rafraichit()}
          />

          <FrequenceInput
            label="Fréquence de prélèvement"
            valeur={frequence}
            onValeur={setFrequence}
          />

          <DateInput
            label="Date de début (jour de prélèvement)"
            valeur={dateDebut}
            onValeur={setDateDebut}
            erreur={erreurs.date}
            aide="Le jour de cette date devient le jour de prélèvement."
          />

          <DateInput
            label="Date de fin (facultative)"
            valeur={dateFin}
            onValeur={setDateFin}
            erreur={erreurs.dateFin}
            aide="Laissez vide pour une charge sans limite."
          />

          <SelectInput
            label="Moyen de paiement"
            value={moyenPaiement}
            onChange={(e) => setMoyenPaiement(e.target.value)}
            options={MOYENS_PAIEMENT.map((m) => ({ value: m, label: m }))}
            placeholder="Non renseigné"
          />

          <NoteInput
            label="Description (facultative)"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Détails utiles…"
          />

          <div>
            <div className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2">
              <span className="text-sm font-medium text-text-main">
                Payée pour ce mois-ci
                <span className="block text-xs text-text-muted">
                  Marque l’échéance du mois comme payée (§2.5).
                </span>
              </span>
              <Switch label="Payée pour ce mois-ci" coche={payeeCeMois} onCoche={setPayeeCeMois} />
            </div>
            {payeeCeMois && (
              <div className="mt-3">
                <DateInput
                  label="Date de paiement"
                  valeur={datePaiementMois}
                  onValeur={setDatePaiementMois}
                />
              </div>
            )}
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        ouvert={confirmSuppression}
        onFermer={() => setConfirmSuppression(false)}
        titre="Supprimer cette charge ?"
        description={
          edition === null
            ? ''
            : `« ${edition.libelle} » sera supprimée. Les échéances futures sont effacées ; l’historique payé est conservé. Vous pourrez annuler juste après.`
        }
        libelleConfirmer="Supprimer"
        dangereux
        onConfirmer={() => void surSuppression()}
      />

      {/* Confirmation du passage payée/à payer du mois avec impact chiffré */}
      <ConfirmImpact
        ouvert={confirmationStatut !== null}
        onFermer={() => setConfirmationStatut(null)}
        titre={payeeCeMois ? 'Marquer cette charge payée ?' : 'Repasser cette charge en à payer ?'}
        libelle={libelle}
        montant={montant ?? 0}
        impact={confirmationStatut?.impact ?? { soldeAvant: 0, soldeApres: 0, sansImpact: true }}
        libelleConfirmer={payeeCeMois ? 'Marquer payée' : 'Marquer à payer'}
        onConfirmer={() => {
          const c = confirmationStatut;
          if (c !== null && montant !== null && dateDebut !== '') {
            void enregistre(
              {
                libelle: libelle.trim(),
                montant,
                categorie_id: categorieId,
                frequence_unite: frequence.unite,
                frequence_valeur: frequence.valeur,
                date_debut: dateDebut,
                date_fin: dateFin === '' ? null : dateFin,
                actif: true,
                moyen_paiement: moyenPaiement === '' ? null : moyenPaiement,
                note: description.trim() === '' ? null : description.trim(),
              },
              true,
              c.statutPrecedentEch,
              c.datePrecedente,
            );
          }
        }}
      >
        <p className="text-sm text-text-muted">
          Échéance du mois en cours. Le changement pourra être annulé avec « Rétablir » juste après
          la validation.
        </p>
      </ConfirmImpact>
    </>
  );
}
