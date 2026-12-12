/**
 * Formulaire Revenu (SPEC-UI §2.7 / §4.3) — création et édition.
 * - Ponctuel ou récurrent (§2.1) : jour ancre = jour de la date de début ;
 *   les échéances sont matérialisées par le repository (horizon 12 mois).
 * - Statut « Reçu » / « À recevoir » + date de paiement (§2.5).
 */
import { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { Button } from '../components/Button';
import {
  DateInput,
  FrequenceInput,
  MontantInput,
  NoteInput,
  SegmentedControl,
  TextInput,
  type Frequence,
} from '../components/Champs';
import { CategorySelect } from '../components/CategorySelect';
import { ConfirmImpact } from '../components/ConfirmImpact';
import { BandeauErreur } from '../components/ErrorState';
import { ConfirmDialog, Modal } from '../components/Modal';
import { useToast } from '../components/Toasts';
import { useDonnees } from '../donnees';
import { ajouteRevenu, majRevenu, supprimeRevenu } from '../db/repositories';
import { annuleSuppression } from '../db/restaurations';
import { aujourdhui } from '../engine/dates';
import { simuleAjout, simuleChangementStatut, type ImpactStatut } from '../impactStatut';
import type { NouveauRevenu } from '../db/repositories';
import type { DateISO, Id, Revenu, StatutMouvement } from '../types';
import { aDesErreurs, estDateValide, valideSaisie, type ErreursSaisie } from './validation';
import { datePaiementParDefaut, datePaiementSoumise, resynchroniseDatePaiement } from './datation';

export interface FormulaireRevenuProps {
  ouvert: boolean;
  edition: Revenu | null;
  onFermer: () => void;
}

export function FormulaireRevenu({ ouvert, edition, onFermer }: FormulaireRevenuProps) {
  const { donnees, rafraichit } = useDonnees();
  const { afficheToast } = useToast();

  const [libelle, setLibelle] = useState('');
  const [montant, setMontant] = useState<number | null>(null);
  const [dateDebut, setDateDebut] = useState<DateISO | ''>(aujourdhui());
  const [categorieId, setCategorieId] = useState<Id>('');
  const [recurrent, setRecurrent] = useState(false);
  const [frequence, setFrequence] = useState<Frequence>({ unite: 'mois', valeur: 1 });
  const [dateFin, setDateFin] = useState<DateISO | ''>('');
  const [statut, setStatut] = useState<StatutMouvement>('prevu');
  const [datePaiement, setDatePaiement] = useState<DateISO | ''>(aujourdhui());
  const [datePaiementTouchee, setDatePaiementTouchee] = useState(false);
  const [description, setDescription] = useState('');

  const [erreurs, setErreurs] = useState<ErreursSaisie>({});
  const [erreurGlobale, setErreurGlobale] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [confirmSuppression, setConfirmSuppression] = useState(false);
  const [confirmationStatut, setConfirmationStatut] = useState<{
    impact: ImpactStatut;
    input: NouveauRevenu;
    statutPrecedent: StatutMouvement;
    datePrecedente: DateISO | null;
  } | null>(null);

  // Pré-remplissage à l'ouverture (création = valeurs par défaut).
  useEffect(() => {
    if (!ouvert) return;
    setLibelle(edition?.libelle ?? '');
    setMontant(edition?.montant ?? null);
    setDateDebut(edition?.date_debut ?? aujourdhui());
    setCategorieId(edition?.categorie_id ?? '');
    setRecurrent(edition?.est_recurrent ?? false);
    setFrequence({
      unite: edition?.frequence_unite ?? 'mois',
      valeur: edition?.frequence_valeur ?? 1,
    });
    setDateFin(edition?.date_fin ?? '');
    setStatut(edition?.statut ?? 'prevu');
    setDatePaiement(datePaiementParDefaut(edition?.date_debut ?? aujourdhui(), edition?.date_paiement));
    setDatePaiementTouchee(edition?.date_paiement != null);
    setDescription(edition?.note ?? '');
    setErreurs({});
    setErreurGlobale(null);
    setEnvoi(false);
    setConfirmSuppression(false);
  }, [ouvert, edition]);

  // La date de paiement suit la date de l'opération tant que l'utilisateur
  // n'a pas saisi explicitement la sienne (paiement tardif réel, §3.1).
  useEffect(() => {
    setDatePaiement((actuelle) =>
      resynchroniseDatePaiement({
        dateOperation: dateDebut === '' ? aujourdhui() : dateDebut,
        datePaiement: actuelle,
        touchee: datePaiementTouchee,
      }),
    );
  }, [dateDebut, datePaiementTouchee]);

  async function surSoumission(): Promise<void> {
    setErreurGlobale(null);
    const e: ErreursSaisie = valideSaisie({ libelle, montant, date: dateDebut, categorieId });
    if (statut === 'paye' && datePaiement !== '' && !estDateValide(datePaiement)) {
      e.datePaiement = 'Indiquez une date de paiement valide.';
    }
    if (recurrent && dateFin !== '' && !estDateValide(dateFin)) {
      e.dateFin = 'Indiquez une date de fin valide.';
    }
    setErreurs(e);
    if (aDesErreurs(e) || montant === null || dateDebut === '') return;

    const input: NouveauRevenu = {
      libelle: libelle.trim(),
      montant,
      categorie_id: categorieId,
      est_recurrent: recurrent,
      frequence_unite: recurrent ? frequence.unite : null,
      frequence_valeur: recurrent ? frequence.valeur : null,
      date_debut: dateDebut,
      date_fin: recurrent && dateFin !== '' ? dateFin : null,
      statut,
      date_paiement: statut === 'paye' ? datePaiementSoumise(datePaiement, dateDebut) : null,
      est_exceptionnel: edition?.est_exceptionnel ?? false,
      note: description.trim() === '' ? null : description.trim(),
    };

    // Tout passage à reçu/à recevoir est confirmé avec l'impact chiffré réel.
    const changementStatut = edition === null ? input.statut === 'paye' : edition.statut !== input.statut;
    if (changementStatut) {
      const impact =
        edition === null
          ? simuleAjout(donnees, {
              type: 'revenu',
              montant: input.montant,
              date: input.date_debut,
              versPaye: input.statut === 'paye',
              datePaiement: input.date_paiement ?? input.date_debut,
            })
          : simuleChangementStatut(
              donnees,
              { type: 'revenu', estEcheance: false, idSource: edition.id },
              input.statut === 'paye',
              input.date_paiement ?? input.date_debut,
            );
      setConfirmationStatut({
        impact,
        input,
        statutPrecedent: edition?.statut ?? 'prevu',
        datePrecedente: edition?.date_paiement ?? null,
      });
      return;
    }
    await enregistre(input, false, 'prevu', null);
  }

  async function enregistre(
    input: NouveauRevenu,
    avecRetablir: boolean,
    statutPrecedent: StatutMouvement,
    datePrecedente: DateISO | null,
  ): Promise<void> {
    setEnvoi(true);
    try {
      if (edition === null) {
        await ajouteRevenu(input);
        afficheToast({ type: 'succes', message: `Revenu « ${input.libelle} » ajouté.` });
      } else {
        await majRevenu(edition.id, input);
        afficheToast({ type: 'succes', message: `Revenu « ${input.libelle} » modifié.` });
      }
      await rafraichit();
      onFermer();
      if (avecRetablir) {
        const idCible = edition?.id;
        afficheToast({
          type: 'info',
          message: `Statut de « ${input.libelle} » confirmé.`,
          action: {
            label: 'Rétablir',
            onClick: () => {
              void (async () => {
                try {
                  if (idCible !== undefined) {
                    await majRevenu(idCible, { statut: statutPrecedent, date_paiement: datePrecedente });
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
      // Le repository dépose l'instantané (corbeille du Journal, §3.2) ; le
      // « Annuler » suit exactement le chemin de « Restaurer » (§3.8).
      const snapshot = await supprimeRevenu(edition.id);
      await rafraichit();
      onFermer();
      afficheToast({
        type: 'succes',
        message: `Revenu « ${edition.libelle} » supprimé.`,
        action: {
          label: 'Annuler',
          onClick: () => {
            void (async () => {
              try {
                await annuleSuppression(snapshot);
                await rafraichit();
                afficheToast({ type: 'info', message: `Revenu « ${edition.libelle} » restauré.` });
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
        titre={edition === null ? 'Ajouter un revenu' : 'Modifier le revenu'}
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
            placeholder="Ex. : Salaire de décembre"
            erreur={erreurs.libelle}
            autoComplete="off"
          />

          <MontantInput
            label="Montant (€)"
            valeur={montant}
            onValeur={setMontant}
            erreur={erreurs.montant}
          />

          <DateInput
            label={recurrent ? 'Date de début' : 'Date'}
            valeur={dateDebut}
            onValeur={setDateDebut}
            erreur={erreurs.date}
            aide={recurrent ? 'Le jour de cette date devient le jour de prélèvement de la récurrence.' : undefined}
          />

          <CategorySelect
            type="revenu"
            categories={donnees.categories}
            valeur={categorieId === '' ? null : categorieId}
            onValeur={setCategorieId}
            erreur={erreurs.categorie}
            onCategoriesChange={() => void rafraichit()}
          />

          <div>
            <span className="mb-1.5 block text-sm font-medium text-text-main">Type</span>
            <SegmentedControl<'ponctuel' | 'recurrent'>
              label="Type de revenu"
              valeur={recurrent ? 'recurrent' : 'ponctuel'}
              onValeur={(v) => setRecurrent(v === 'recurrent')}
              options={[
                { value: 'ponctuel', label: 'Ponctuel' },
                { value: 'recurrent', label: 'Récurrent' },
              ]}
            />
          </div>

          {recurrent && (
            <>
              <FrequenceInput label="Fréquence" valeur={frequence} onValeur={setFrequence} />
              <DateInput
                label="Date de fin (facultatif)"
                valeur={dateFin}
                onValeur={setDateFin}
                erreur={erreurs.dateFin}
                aide="Laissez vide pour une récurrence sans limite."
              />
            </>
          )}

          <div>
            <span className="mb-1.5 block text-sm font-medium text-text-main">Statut</span>
            <SegmentedControl<StatutMouvement>
              label="Statut du revenu"
              valeur={statut}
              onValeur={(v) => {
                setStatut(v);
                if (v === 'paye' && datePaiement === '') setDatePaiement(dateDebut === '' ? aujourdhui() : dateDebut);
              }}
              options={[
                { value: 'prevu', label: 'À recevoir' },
                { value: 'paye', label: 'Reçu' },
              ]}
            />
          </div>

          {statut === 'paye' && (
            <DateInput
              label="Date de paiement"
              valeur={datePaiement}
              onValeur={(v) => {
                setDatePaiement(v);
                setDatePaiementTouchee(true);
              }}
              erreur={erreurs.datePaiement}
            />
          )}

          <NoteInput
            label="Description (facultative)"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Détails utiles…"
          />
        </div>
      </Modal>

      <ConfirmDialog
        ouvert={confirmSuppression}
        onFermer={() => setConfirmSuppression(false)}
        titre="Supprimer ce revenu ?"
        description={
          edition === null
            ? ''
            : `« ${edition.libelle} » sera supprimé. Les échéances futures non payées sont effacées ; l’historique payé est conservé. Vous pourrez annuler juste après.`
        }
        libelleConfirmer="Supprimer"
        dangereux
        onConfirmer={() => void surSuppression()}
      />

      {/* Confirmation du passage reçu/à recevoir avec impact chiffré (moteur) */}
      <ConfirmImpact
        ouvert={confirmationStatut !== null}
        onFermer={() => setConfirmationStatut(null)}
        titre={confirmationStatut?.input.statut === 'paye' ? 'Marquer ce revenu reçu ?' : 'Repasser ce revenu en à recevoir ?'}
        libelle={confirmationStatut?.input.libelle ?? ''}
        montant={confirmationStatut?.input.montant ?? 0}
        impact={confirmationStatut?.impact ?? { soldeAvant: 0, soldeApres: 0, sansImpact: true }}
        libelleConfirmer={confirmationStatut?.input.statut === 'paye' ? 'Marquer reçu' : 'Marquer à recevoir'}
        onConfirmer={() => {
          const c = confirmationStatut;
          if (c !== null) void enregistre(c.input, true, c.statutPrecedent, c.datePrecedente);
        }}
      >
        <p className="text-sm text-text-muted">
          Le changement pourra être annulé avec « Rétablir » juste après la validation.
        </p>
      </ConfirmImpact>
    </>
  );
}
