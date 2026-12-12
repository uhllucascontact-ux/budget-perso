/**
 * Formulaire Dépense (SPEC-UI §2.7 / §4.4) — création et édition.
 * Une dépense = un mouvement (§1.5) : pas de récurrence, la modification d'une
 * ligne passée suit les règles §6.2 (gestion directe, jamais de doublon).
 */
import { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { Button } from '../components/Button';
import {
  DateInput,
  MontantInput,
  NoteInput,
  SegmentedControl,
  TextInput,
} from '../components/Champs';
import { CategorySelect } from '../components/CategorySelect';
import { ConfirmImpact } from '../components/ConfirmImpact';
import { BandeauErreur } from '../components/ErrorState';
import { ConfirmDialog, Modal } from '../components/Modal';
import { useToast } from '../components/Toasts';
import { useDonnees } from '../donnees';
import { ajouteDepense, majDepense, supprimeDepense } from '../db/repositories';
import { annuleSuppression } from '../db/restaurations';
import { aujourdhui } from '../engine/dates';
import { simuleAjout, simuleChangementStatut, type ImpactStatut } from '../impactStatut';
import type { NouvelleDepense } from '../db/repositories';
import type { DateISO, Depense, Id, StatutMouvement } from '../types';
import { aDesErreurs, estDateValide, valideSaisie, type ErreursSaisie } from './validation';
import { datePaiementParDefaut, datePaiementSoumise, resynchroniseDatePaiement } from './datation';

export interface FormulaireDepenseProps {
  ouvert: boolean;
  edition: Depense | null;
  onFermer: () => void;
}

export function FormulaireDepense({ ouvert, edition, onFermer }: FormulaireDepenseProps) {
  const { donnees, rafraichit } = useDonnees();
  const { afficheToast } = useToast();

  const [libelle, setLibelle] = useState('');
  const [montant, setMontant] = useState<number | null>(null);
  const [dateDepense, setDateDepense] = useState<DateISO | ''>(aujourdhui());
  const [categorieId, setCategorieId] = useState<Id>('');
  const [statut, setStatut] = useState<StatutMouvement>('prevu');
  const [datePaiement, setDatePaiement] = useState<DateISO | ''>(aujourdhui());
  const [datePaiementTouchee, setDatePaiementTouchee] = useState(false);
  const [note, setNote] = useState('');

  const [erreurs, setErreurs] = useState<ErreursSaisie>({});
  const [erreurGlobale, setErreurGlobale] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [confirmSuppression, setConfirmSuppression] = useState(false);
  const [confirmationStatut, setConfirmationStatut] = useState<{
    impact: ImpactStatut;
    input: NouvelleDepense;
    statutPrecedent: StatutMouvement;
    datePrecedente: DateISO | null;
  } | null>(null);

  useEffect(() => {
    if (!ouvert) return;
    setLibelle(edition?.libelle ?? '');
    setMontant(edition?.montant ?? null);
    setDateDepense(edition?.date_depense ?? aujourdhui());
    setCategorieId(edition?.categorie_id ?? '');
    setStatut(edition?.statut ?? 'prevu');
    setDatePaiement(datePaiementParDefaut(edition?.date_depense ?? aujourdhui(), edition?.date_paiement));
    setDatePaiementTouchee(edition?.date_paiement != null);
    setNote(edition?.note ?? '');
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
        dateOperation: dateDepense === '' ? aujourdhui() : dateDepense,
        datePaiement: actuelle,
        touchee: datePaiementTouchee,
      }),
    );
  }, [dateDepense, datePaiementTouchee]);

  async function surSoumission(): Promise<void> {
    setErreurGlobale(null);
    const e: ErreursSaisie = valideSaisie({ libelle, montant, date: dateDepense, categorieId });
    if (statut === 'paye' && datePaiement !== '' && !estDateValide(datePaiement)) {
      e.datePaiement = 'Indiquez une date de paiement valide.';
    }
    setErreurs(e);
    if (aDesErreurs(e) || montant === null || dateDepense === '') return;

    const input: NouvelleDepense = {
      libelle: libelle.trim(),
      montant,
      categorie_id: categorieId,
      date_depense: dateDepense,
      statut,
      date_paiement: statut === 'paye' ? datePaiementSoumise(datePaiement, dateDepense) : null,
      note: note.trim() === '' ? null : note.trim(),
    };

    // Tout passage à payé/à payer est confirmé avec l'impact chiffré réel.
    const changementStatut = edition === null ? input.statut === 'paye' : edition.statut !== input.statut;
    if (changementStatut) {
      const impact =
        edition === null
          ? simuleAjout(donnees, {
              type: 'depense',
              montant: input.montant,
              date: input.date_depense,
              versPaye: input.statut === 'paye',
              datePaiement: input.date_paiement ?? input.date_depense,
            })
          : simuleChangementStatut(
              donnees,
              { type: 'depense', estEcheance: false, idSource: edition.id },
              input.statut === 'paye',
              input.date_paiement ?? input.date_depense,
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
    input: NouvelleDepense,
    avecRetablir: boolean,
    statutPrecedent: StatutMouvement,
    datePrecedente: DateISO | null,
  ): Promise<void> {
    setEnvoi(true);
    try {
      if (edition === null) {
        await ajouteDepense(input);
        afficheToast({ type: 'succes', message: `Dépense « ${input.libelle} » ajoutée.` });
      } else {
        await majDepense(edition.id, input);
        afficheToast({ type: 'succes', message: `Dépense « ${input.libelle} » modifiée.` });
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
                    await majDepense(idCible, { statut: statutPrecedent, date_paiement: datePrecedente });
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
      const snapshot = await supprimeDepense(edition.id);
      await rafraichit();
      onFermer();
      afficheToast({
        type: 'succes',
        message: `Dépense « ${edition.libelle} » supprimée.`,
        action: {
          label: 'Annuler',
          onClick: () => {
            void (async () => {
              try {
                await annuleSuppression(snapshot);
                await rafraichit();
                afficheToast({ type: 'info', message: `Dépense « ${edition.libelle} » restaurée.` });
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
        titre={edition === null ? 'Ajouter une dépense' : 'Modifier la dépense'}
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
            placeholder="Ex. : Courses du week-end"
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
            label="Date"
            valeur={dateDepense}
            onValeur={setDateDepense}
            erreur={erreurs.date}
          />

          <CategorySelect
            type="depense"
            categories={donnees.categories}
            valeur={categorieId === '' ? null : categorieId}
            onValeur={setCategorieId}
            erreur={erreurs.categorie}
            onCategoriesChange={() => void rafraichit()}
          />

          <div>
            <span className="mb-1.5 block text-sm font-medium text-text-main">Statut</span>
            <SegmentedControl<StatutMouvement>
              label="Statut de la dépense"
              valeur={statut}
              onValeur={(v) => {
                setStatut(v);
                if (v === 'paye' && datePaiement === '') {
                  setDatePaiement(dateDepense === '' ? aujourdhui() : dateDepense);
                }
              }}
              options={[
                { value: 'prevu', label: 'À payer' },
                { value: 'paye', label: 'Payée' },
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
            label="Note (facultative)"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Détails utiles…"
          />
        </div>
      </Modal>

      <ConfirmDialog
        ouvert={confirmSuppression}
        onFermer={() => setConfirmSuppression(false)}
        titre="Supprimer cette dépense ?"
        description={
          edition === null
            ? ''
            : `« ${edition.libelle} » sera supprimée définitivement. Vous pourrez annuler juste après.`
        }
        libelleConfirmer="Supprimer"
        dangereux
        onConfirmer={() => void surSuppression()}
      />

      {/* Confirmation du passage payé/à payer avec impact chiffré (moteur) */}
      <ConfirmImpact
        ouvert={confirmationStatut !== null}
        onFermer={() => setConfirmationStatut(null)}
        titre={confirmationStatut?.input.statut === 'paye' ? 'Marquer cette dépense payée ?' : 'Repasser cette dépense en à payer ?'}
        libelle={confirmationStatut?.input.libelle ?? ''}
        montant={confirmationStatut?.input.montant ?? 0}
        impact={confirmationStatut?.impact ?? { soldeAvant: 0, soldeApres: 0, sansImpact: true }}
        libelleConfirmer={confirmationStatut?.input.statut === 'paye' ? 'Marquer payée' : 'Marquer à payer'}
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
