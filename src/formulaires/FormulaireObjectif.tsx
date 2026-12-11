/**
 * Formulaire Objectif d'épargne (SPEC-UI §2.7 / §4.9) — création/édition.
 * Le « montant déjà économisé » de la création devient un premier versement
 * réalisé (§1.11) : l'épargne ne déplace jamais d'argent du compte (D2).
 */
import { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { Button } from '../components/Button';
import { DateInput, MontantInput, TextInput } from '../components/Champs';
import { BandeauErreur } from '../components/ErrorState';
import { ConfirmDialog, Modal } from '../components/Modal';
import { useToast } from '../components/Toasts';
import { useDonnees } from '../donnees';
import {
  ajouteMouvementEpargne,
  ajouteObjectif,
  majObjectif,
  supprimeObjectif,
} from '../db/repositories';
import { restaureObjectif } from '../db/restaurations';
import { aujourdhui } from '../engine/dates';
import type { DateISO, ObjectifEpargne } from '../types';
import { aDesErreurs, estDateValide, type ErreursSaisie } from './validation';

export interface FormulaireObjectifProps {
  ouvert: boolean;
  edition: ObjectifEpargne | null;
  onFermer: () => void;
}

export function FormulaireObjectif({ ouvert, edition, onFermer }: FormulaireObjectifProps) {
  const { donnees, rafraichit } = useDonnees();
  const { afficheToast } = useToast();

  const [libelle, setLibelle] = useState('');
  const [cible, setCible] = useState<number | null>(null);
  const [dejaEconomise, setDejaEconomise] = useState<number | null>(null);
  const [echeanceCible, setEcheanceCible] = useState<DateISO | ''>('');

  const [erreurs, setErreurs] = useState<ErreursSaisie>({});
  const [erreurGlobale, setErreurGlobale] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [confirmSuppression, setConfirmSuppression] = useState(false);

  useEffect(() => {
    if (!ouvert) return;
    setLibelle(edition?.libelle ?? '');
    setCible(edition?.cible ?? null);
    setDejaEconomise(null);
    setEcheanceCible(edition?.echeance_cible ?? '');
    setErreurs({});
    setErreurGlobale(null);
    setEnvoi(false);
    setConfirmSuppression(false);
  }, [ouvert, edition]);

  async function surSoumission(): Promise<void> {
    setErreurGlobale(null);
    const e: ErreursSaisie = {};
    if (libelle.trim() === '') {
      e.libelle = 'Indiquez un nom d’objectif.';
    }
    if (cible === null || Number.isNaN(cible)) {
      e.montant = 'Indiquez un montant cible (exemple : 1000,00).';
    } else if (cible <= 0) {
      e.montant = 'Le montant cible doit être supérieur à 0.';
    }
    if (echeanceCible !== '' && !estDateValide(echeanceCible)) {
      e.dateFin = 'Indiquez une date souhaitée valide.';
    }
    if (dejaEconomise !== null && dejaEconomise < 0) {
      e.dejaEconomise = 'Le montant déjà économisé ne peut pas être négatif.';
    }
    setErreurs(e);
    if (aDesErreurs(e) || cible === null) return;

    setEnvoi(true);
    try {
      if (edition === null) {
        const objectif = await ajouteObjectif({
          libelle: libelle.trim(),
          cible,
          echeance_cible: echeanceCible === '' ? null : echeanceCible,
        });
        if (dejaEconomise !== null && dejaEconomise > 0) {
          await ajouteMouvementEpargne({
            objectif_id: objectif.id,
            type: 'versement',
            montant: dejaEconomise,
            date_mouvement: aujourdhui(),
            statut: 'realise',
            libelle: 'Épargne déjà constituée',
          });
        }
        afficheToast({ type: 'succes', message: `Objectif « ${objectif.libelle} » créé.` });
      } else {
        await majObjectif(edition.id, {
          libelle: libelle.trim(),
          cible,
          echeance_cible: echeanceCible === '' ? null : echeanceCible,
        });
        afficheToast({ type: 'succes', message: `Objectif « ${libelle.trim()} » modifié.` });
      }
      await rafraichit();
      onFermer();
    } catch (err) {
      setErreurGlobale(err instanceof Error ? err.message : 'Enregistrement impossible.');
    } finally {
      setEnvoi(false);
    }
  }

  async function surSuppression(): Promise<void> {
    if (edition === null) return;
    // Les mouvements sont conservés mais détachés (§6.3) ; l'annulation
    // restaure l'objectif et rétablit leurs liens.
    const mouvements = donnees.mouvements_epargne.filter((m) => m.objectif_id === edition.id);
    try {
      await supprimeObjectif(edition.id);
      await rafraichit();
      onFermer();
      afficheToast({
        type: 'succes',
        message: `Objectif « ${edition.libelle} » supprimé.`,
        action: {
          label: 'Annuler',
          onClick: () => {
            void (async () => {
              try {
                await restaureObjectif(edition, mouvements);
                await rafraichit();
                afficheToast({ type: 'info', message: `Objectif « ${edition.libelle} » restauré.` });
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
        titre={edition === null ? 'Ajouter un objectif' : 'Modifier l’objectif'}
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
            label="Nom de l’objectif"
            value={libelle}
            onChange={(e) => setLibelle(e.target.value)}
            placeholder="Ex. : Vacances d’été"
            erreur={erreurs.libelle}
            autoComplete="off"
          />

          <MontantInput
            label="Montant cible (€)"
            valeur={cible}
            onValeur={setCible}
            erreur={erreurs.montant}
            aide="La somme que vous voulez atteindre."
          />

          {edition === null && (
            <MontantInput
              label="Montant déjà économisé (€)"
              valeur={dejaEconomise}
              onValeur={setDejaEconomise}
              erreur={erreurs.dejaEconomise}
              aide="Facultatif : enregistré comme premier versement sur l’objectif."
            />
          )}

          <DateInput
            label="Date souhaitée (facultative)"
            valeur={echeanceCible}
            onValeur={setEcheanceCible}
            erreur={erreurs.dateFin}
            aide="Quand vous aimeriez atteindre votre cible."
          />
        </div>
      </Modal>

      <ConfirmDialog
        ouvert={confirmSuppression}
        onFermer={() => setConfirmSuppression(false)}
        titre="Supprimer cet objectif ?"
        description={
          edition === null
            ? ''
            : `« ${edition.libelle} » sera supprimé. Ses mouvements d’épargne sont conservés mais rattachés à aucun objectif. Vous pourrez annuler juste après.`
        }
        libelleConfirmer="Supprimer"
        dangereux
        onConfirmer={() => void surSuppression()}
      />
    </>
  );
}
