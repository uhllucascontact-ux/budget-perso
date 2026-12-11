/**
 * Formulaire Mouvement d'épargne (SPEC-UI §2.7 / §4.9) — versement/retrait.
 * D2 : un mouvement d'épargne ne modifie jamais le solde bancaire S (le moteur
 * l'exclut de §3.1) ; il bouge E (§3.8) et donc D = A − E (§3.9).
 */
import { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { Button } from '../components/Button';
import { DateInput, MontantInput, NoteInput, SegmentedControl, SelectInput } from '../components/Champs';
import { BandeauErreur } from '../components/ErrorState';
import { ConfirmDialog, Modal } from '../components/Modal';
import { useToast } from '../components/Toasts';
import { useDonnees } from '../donnees';
import { ajouteMouvementEpargne, majMouvementEpargne, supprimeMouvementEpargne } from '../db/repositories';
import { annuleSuppression } from '../db/restaurations';
import { aujourdhui } from '../engine/dates';
import type { DateISO, MouvementEpargne } from '../types';
import { aDesErreurs, valideSaisie, type ErreursSaisie } from './validation';

export interface FormulaireMouvementEpargneProps {
  ouvert: boolean;
  edition: MouvementEpargne | null;
  /** Objectif pré-sélectionné (boutons « Verser » / « Retirer » d'une carte). */
  objectifInitial?: string | null;
  typeInitial?: 'versement' | 'retrait';
  onFermer: () => void;
}

export function FormulaireMouvementEpargne({
  ouvert,
  edition,
  objectifInitial = null,
  typeInitial = 'versement',
  onFermer,
}: FormulaireMouvementEpargneProps) {
  const { donnees, rafraichit } = useDonnees();
  const { afficheToast } = useToast();

  const [type, setType] = useState<'versement' | 'retrait'>('versement');
  const [objectifId, setObjectifId] = useState('');
  const [montant, setMontant] = useState<number | null>(null);
  const [dateMouvement, setDateMouvement] = useState<DateISO | ''>(aujourdhui());
  const [note, setNote] = useState('');

  const [erreurs, setErreurs] = useState<ErreursSaisie>({});
  const [erreurGlobale, setErreurGlobale] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [confirmSuppression, setConfirmSuppression] = useState(false);

  useEffect(() => {
    if (!ouvert) return;
    setType(edition?.type ?? typeInitial);
    setObjectifId(edition?.objectif_id ?? objectifInitial ?? '');
    setMontant(edition?.montant ?? null);
    setDateMouvement(edition?.date_mouvement ?? aujourdhui());
    setNote(edition?.libelle ?? '');
    setErreurs({});
    setErreurGlobale(null);
    setEnvoi(false);
    setConfirmSuppression(false);
  }, [ouvert, edition, objectifInitial, typeInitial]);

  async function surSoumission(): Promise<void> {
    setErreurGlobale(null);
    const e: ErreursSaisie = valideSaisie({
      libelle: type === 'versement' ? 'Versement' : 'Retrait',
      montant,
      date: dateMouvement,
      categorieId: 'x',
    });
    setErreurs(e);
    if (aDesErreurs(e) || montant === null || dateMouvement === '') return;

    setEnvoi(true);
    try {
      if (edition === null) {
        await ajouteMouvementEpargne({
          objectif_id: objectifId === '' ? null : objectifId,
          type,
          montant,
          date_mouvement: dateMouvement,
          statut: 'realise',
          libelle: note.trim() === '' ? null : note.trim(),
        });
        afficheToast({
          type: 'succes',
          message: `${type === 'versement' ? 'Versement' : 'Retrait'} de ${montant.toFixed(2).replace('.', ',')} € enregistré.`,
        });
      } else {
        await majMouvementEpargne(edition.id, {
          objectif_id: objectifId === '' ? null : objectifId,
          type,
          montant,
          date_mouvement: dateMouvement,
          libelle: note.trim() === '' ? null : note.trim(),
        });
        afficheToast({ type: 'succes', message: 'Mouvement d’épargne modifié.' });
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
    try {
      const snapshot = await supprimeMouvementEpargne(edition.id);
      await rafraichit();
      onFermer();
      afficheToast({
        type: 'succes',
        message: 'Mouvement d’épargne supprimé.',
        action: {
          label: 'Annuler',
          onClick: () => {
            void (async () => {
              try {
                await annuleSuppression(snapshot);
                await rafraichit();
                afficheToast({ type: 'info', message: 'Mouvement d’épargne restauré.' });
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
        titre={edition === null ? 'Enregistrer un mouvement' : 'Modifier le mouvement'}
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
              Enregistrer
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {erreurGlobale !== null && <BandeauErreur message={erreurGlobale} />}

          <div>
            <span className="mb-1.5 block text-sm font-medium text-text-main">Type</span>
            <SegmentedControl<'versement' | 'retrait'>
              label="Type de mouvement"
              valeur={type}
              onValeur={setType}
              options={[
                { value: 'versement', label: 'Versement' },
                { value: 'retrait', label: 'Retrait' },
              ]}
            />
          </div>

          <SelectInput
            label="Objectif (facultatif)"
            value={objectifId}
            onChange={(e) => setObjectifId(e.target.value)}
            options={donnees.objectifs_epargne.map((o) => ({ value: o.id, label: o.libelle }))}
            placeholder="Aucun objectif"
          />

          <MontantInput
            label="Montant (€)"
            valeur={montant}
            onValeur={setMontant}
            erreur={erreurs.montant}
          />

          <DateInput
            label="Date"
            valeur={dateMouvement}
            onValeur={setDateMouvement}
            erreur={erreurs.date}
          />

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
        titre="Supprimer ce mouvement ?"
        description="Ce mouvement d’épargne sera supprimé. Vous pourrez annuler juste après."
        libelleConfirmer="Supprimer"
        dangereux
        onConfirmer={() => void surSuppression()}
      />
    </>
  );
}
