/**
 * Premier lancement (specs/MODELE-FINANCIER §1.1) — saisie du solde initial.
 * Architecture sans compte : aucun écran de connexion/inscription.
 */
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Wallet } from 'lucide-react';
import { Button } from '../components/Button';
import { DateInput, MontantInput, TextInput } from '../components/Champs';
import { BandeauErreur } from '../components/ErrorState';
import { useToast } from '../components/Toasts';
import { useDonnees } from '../donnees';
import { initialiseCompte } from '../db/repositories';
import { aujourdhui } from '../engine/dates';

export function PremierLancement() {
  const { rafraichit } = useDonnees();
  const { afficheToast } = useToast();
  const navigate = useNavigate();

  const [solde, setSolde] = useState<number | null>(null);
  const [soldeTouche, setSoldeTouche] = useState(false);
  const [dateReference, setDateReference] = useState<string>(aujourdhui());
  const [nom, setNom] = useState('');
  const [erreurChamp, setErreurChamp] = useState<string | undefined>(undefined);
  const [erreurGlobale, setErreurGlobale] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);

  async function surSoumission(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErreurGlobale(null);

    if (solde === null || Number.isNaN(solde)) {
      setSoldeTouche(true);
      setErreurChamp('Indiquez votre solde initial en euros (0 si votre compte est vide).');
      return;
    }
    if (dateReference === '' || !/^\d{4}-\d{2}-\d{2}$/.test(dateReference)) {
      setErreurGlobale('Date de référence invalide : utilisez le sélecteur de date (format jj/mm/aaaa).');
      return;
    }
    setErreurChamp(undefined);
    setEnvoi(true);
    try {
      await initialiseCompte({
        solde_initial: solde,
        date_reference: dateReference,
        nom: nom.trim() === '' ? undefined : nom.trim(),
      });
      await rafraichit();
      afficheToast({ type: 'succes', message: 'Compte créé : votre tableau de bord est prêt.' });
      navigate('/');
    } catch (err) {
      setErreurGlobale(err instanceof Error ? err.message : 'Impossible de créer le compte.');
    } finally {
      setEnvoi(false);
    }
  }

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <h1 className="mb-6 text-center text-2xl font-bold text-text-main">
          Budget<span className="text-primary-500">Perso</span>
        </h1>

        <form
          onSubmit={(e) => void surSoumission(e)}
          className="space-y-4 rounded-xl border border-border bg-surface p-6 shadow-sm dark:shadow-none"
        >
          <div className="flex items-center gap-3">
            <span className="inline-flex size-10 items-center justify-center rounded-full bg-primary-100 text-primary-600">
              <Wallet className="size-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-lg font-semibold text-text-main">Bienvenue !</h2>
              <p className="text-sm text-text-muted">Commençons par votre solde actuel.</p>
            </div>
          </div>

          {erreurGlobale !== null && <BandeauErreur message={erreurGlobale} />}

          <MontantInput
            label="Solde du compte au jour de la date de référence (€)"
            valeur={solde}
            onValeur={(v) => {
              setSolde(v);
              if (soldeTouche) {
                setErreurChamp(v === null ? 'Indiquez votre solde initial en euros (0 si votre compte est vide).' : undefined);
              }
            }}
            aide="Solde de votre compte à cette date — les opérations effectuées jusqu’à cette date sont déjà incluses dans ce montant."
            erreur={erreurChamp}
          />

          <DateInput
            label="Date de référence"
            valeur={dateReference}
            onValeur={setDateReference}
            aide="Le solde ci-dessus est celui affiché par votre banque à cette date ; seules les opérations strictement postérieures impacteront votre solde."
          />

          <TextInput
            label="Nom du compte (facultatif)"
            value={nom}
            onChange={(e) => setNom(e.target.value)}
            placeholder="Compte principal"
            autoComplete="off"
          />

          <Button type="submit" pleineLargeur taille="lg" chargement={envoi}>
            Commencer
          </Button>

          <p className="text-center text-xs text-text-muted">
            Vos données restent sur cet appareil : aucune inscription, aucune requête réseau.
          </p>
        </form>
      </div>
    </main>
  );
}
