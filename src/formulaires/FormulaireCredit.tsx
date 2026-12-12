/**
 * Formulaire Crédit (SPEC-UI §2.7 / §4.6) — création/édition.
 * Calculs strictement délégués à src/engine/credits.ts (§5.1/§5.2) :
 * mensualité théorique affichée, modifiable par la mensualité bancaire réelle ;
 * le CRD et la durée restante affichés sont recalculés à chaque paiement.
 * Suppression §6.3 + toast « Annuler » (restauration à l'identique).
 */
import { useEffect, useState } from 'react';
import { Trash2, TriangleAlert } from 'lucide-react';
import { Button } from '../components/Button';
import { DateInput, MontantInput, TextInput, parseMontantSaisi } from '../components/Champs';
import { BandeauErreur } from '../components/ErrorState';
import { ConfirmDialog, Modal } from '../components/Modal';
import { useToast } from '../components/Toasts';
import { useDonnees } from '../donnees';
import { ajouteCredit, majCredit, supprimeCredit } from '../db/repositories';
import { annuleSuppression } from '../db/restaurations';
import { calculeCRD, calculeMensualite, dureeRestante } from '../engine/credits';
import { aujourdhui } from '../engine/dates';
import { formatMontant } from '../format';
import type { NouveauCredit } from '../db/repositories';
import type { Credit, DateISO } from '../types';
import {
  aDesErreurs,
  avertissementPremiereMensualite,
  valideSaisie,
  type ErreursSaisie,
} from './validation';

export interface FormulaireCreditProps {
  ouvert: boolean;
  edition: Credit | null;
  onFermer: () => void;
}

export function FormulaireCredit({ ouvert, edition, onFermer }: FormulaireCreditProps) {
  const { donnees, rafraichit } = useDonnees();
  const { afficheToast } = useToast();

  const [libelle, setLibelle] = useState('');
  const [capital, setCapital] = useState<number | null>(null);
  const [tauxTexte, setTauxTexte] = useState('0');
  const [dureeTexte, setDureeTexte] = useState('12');
  const [mensualite, setMensualite] = useState<number | null>(null);
  const [mensualiteModifiee, setMensualiteModifiee] = useState(false);
  const [premiereMensualite, setPremiereMensualite] = useState<number | null>(null);
  const [dateDebut, setDateDebut] = useState<DateISO | ''>(aujourdhui());

  const [erreurs, setErreurs] = useState<ErreursSaisie>({});
  const [erreurGlobale, setErreurGlobale] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [confirmSuppression, setConfirmSuppression] = useState(false);

  const tauxAnnuel = (parseMontantSaisi(tauxTexte) ?? 0) / 100;
  const dureeMois = Math.trunc(Number(dureeTexte.replace(',', '.')) || 0);
  const avertissement = avertissementPremiereMensualite(dureeMois, premiereMensualite);

  useEffect(() => {
    if (!ouvert) return;
    setLibelle(edition?.libelle ?? '');
    setCapital(edition?.capital_initial ?? null);
    setTauxTexte(String((edition?.taux_annuel ?? 0) * 100).replace('.', ','));
    setDureeTexte(String(edition?.duree_mois ?? 12));
    setMensualite(edition?.mensualite ?? null);
    setMensualiteModifiee(edition !== null);
    setPremiereMensualite(edition?.premiere_mensualite ?? null);
    setDateDebut(edition?.date_debut ?? aujourdhui());
    setErreurs({});
    setErreurGlobale(null);
    setEnvoi(false);
    setConfirmSuppression(false);
  }, [ouvert, edition]);

  // Mensualité par défaut = formule §5.1 (tant que l'utilisateur n'a pas saisi
  // la mensualité bancaire réelle).
  useEffect(() => {
    if (mensualiteModifiee) return;
    if (capital === null || capital <= 0 || dureeMois < 1 || tauxAnnuel < 0) return;
    try {
      setMensualite(calculeMensualite(capital, tauxAnnuel, dureeMois));
    } catch {
      // Valeurs encore incomplètes : on attend la saisie.
    }
  }, [capital, tauxAnnuel, dureeMois, mensualiteModifiee]);

  const nbPayees = edition === null
    ? 0
    : donnees.echeances_credits.filter((e) => e.credit_id === edition.id && e.statut === 'paye').length;

  async function surSoumission(): Promise<void> {
    setErreurGlobale(null);
    const e: ErreursSaisie = valideSaisie({ libelle, montant: capital, date: dateDebut, categorieId: 'x' });
    if (tauxAnnuel < 0) {
      e.taux = 'Le taux annuel ne peut pas être négatif.';
    }
    if (dureeMois < 1) {
      e.duree = 'Indiquez une durée d’au moins 1 mois.';
    }
    if (mensualite === null || mensualite <= 0) {
      e.mensualite = 'Indiquez une mensualité supérieure à 0.';
    }
    // Règle validée : un montant ≤ 0 est refusé ; renseigné avec durée 1, il est
    // simplement ignoré par le moteur (avertissement non bloquant affiché plus bas).
    if (premiereMensualite !== null && premiereMensualite <= 0) {
      e.premiereMensualite = 'Indiquez un montant supérieur à 0, ou laissez vide.';
    }
    setErreurs(e);
    if (aDesErreurs(e) || capital === null || mensualite === null || dateDebut === '') return;

    const input: NouveauCredit = {
      libelle: libelle.trim(),
      capital_initial: capital,
      taux_annuel: tauxAnnuel,
      duree_mois: dureeMois,
      mensualite,
      premiere_mensualite: premiereMensualite,
      date_debut: dateDebut,
      statut: edition?.statut ?? 'en_cours',
    };

    setEnvoi(true);
    try {
      if (edition === null) {
        await ajouteCredit(input);
        afficheToast({ type: 'succes', message: `Crédit « ${input.libelle} » ajouté.` });
      } else {
        await majCredit(edition.id, input);
        afficheToast({ type: 'succes', message: `Crédit « ${input.libelle} » modifié.` });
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
      const snapshot = await supprimeCredit(edition.id);
      await rafraichit();
      onFermer();
      afficheToast({
        type: 'succes',
        message: `Crédit « ${edition.libelle} » supprimé.`,
        action: {
          label: 'Annuler',
          onClick: () => {
            void (async () => {
              try {
                await annuleSuppression(snapshot);
                await rafraichit();
                afficheToast({ type: 'info', message: `Crédit « ${edition.libelle} » restauré.` });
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
        titre={edition === null ? 'Ajouter un crédit' : 'Modifier le crédit'}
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
            placeholder="Ex. : Prêt auto"
            erreur={erreurs.libelle}
            autoComplete="off"
          />

          <MontantInput
            label="Capital initial (€)"
            valeur={capital}
            onValeur={setCapital}
            erreur={erreurs.montant}
          />

          <TextInput
            label="Taux annuel (%)"
            type="text"
            inputMode="decimal"
            value={tauxTexte}
            onChange={(e) => setTauxTexte(e.target.value)}
            aide="Ex. : 3,5 pour 3,5 % par an. Laissez 0 pour un prêt sans intérêt."
            erreur={erreurs.taux}
          />

          <TextInput
            label="Durée (nombre de mensualités)"
            type="number"
            min={1}
            step={1}
            inputMode="numeric"
            value={dureeTexte}
            onChange={(e) => setDureeTexte(e.target.value)}
            erreur={erreurs.duree}
          />

          <MontantInput
            label="Mensualité (€)"
            valeur={mensualite}
            onValeur={(v) => {
              setMensualite(v);
              setMensualiteModifiee(true);
            }}
            erreur={erreurs.mensualite}
            aide={
              mensualiteModifiee
                ? 'Mensualité bancaire réelle (modifiée).'
                : 'Calculée d’après la formule §5.1 — modifiable avec votre mensualité bancaire.'
            }
          />

          <MontantInput
            label="Montant de la 1re mensualité (si différent)"
            valeur={premiereMensualite}
            onValeur={setPremiereMensualite}
            erreur={erreurs.premiereMensualite}
            aide="Laissez vide si la 1re mensualité est identique aux autres ; sinon indiquez le montant réel du 1er prélèvement (frais de dossier, mensualité partielle…)."
          />

          {avertissement !== null && (
            <p
              role="status"
              className="flex items-start gap-1.5 text-sm text-[var(--ton-avertissement)]"
            >
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {avertissement}
            </p>
          )}

          <DateInput
            label="Date de début (jour de prélèvement)"
            valeur={dateDebut}
            onValeur={setDateDebut}
            erreur={erreurs.date}
            aide="Le jour de cette date devient le jour des mensualités."
          />

          {edition !== null && (
            <div className="rounded-lg bg-neutral-100 p-3 text-sm text-text-main dark:bg-white/5">
              <p>
                Capital restant dû :{' '}
                <span className="tabular font-semibold">
                  {formatMontant(calculeCRD(edition, nbPayees))}
                </span>
              </p>
              <p>
                Durée restante :{' '}
                <span className="tabular font-semibold">
                  {dureeRestante(edition, nbPayees)} mois
                </span>
              </p>
            </div>
          )}
        </div>
      </Modal>

      <ConfirmDialog
        ouvert={confirmSuppression}
        onFermer={() => setConfirmSuppression(false)}
        titre="Supprimer ce crédit ?"
        description={
          edition === null
            ? ''
            : `« ${edition.libelle} » sera supprimé. Les mensualités futures sont effacées ; l’historique payé est conservé. Vous pourrez annuler juste après.`
        }
        libelleConfirmer="Supprimer"
        dangereux
        onConfirmer={() => void surSuppression()}
      />
    </>
  );
}
