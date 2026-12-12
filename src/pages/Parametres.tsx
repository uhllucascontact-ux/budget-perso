/**
 * Paramètres (SPEC-UI §4.10) — apparence, export JSON/CSV (§6.4), import JSON
 * avec aperçu et confirmation, rappel de sauvegarde. Tout reste local.
 */
import { useRef, useState, type ChangeEvent } from 'react';
import {
  Download,
  FileJson,
  FileSpreadsheet,
  Info,
  Palette,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Upload,
} from 'lucide-react';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { SegmentedControl } from '../components/Champs';
import { BandeauErreur } from '../components/ErrorState';
import { ConfirmDialog } from '../components/Modal';
import { PageHeader } from '../components/PageHeader';
import { useToast } from '../components/Toasts';
import { useDonnees } from '../donnees';
import { remplaceTout } from '../db/repositories';
import { listeSuppressions, remplaceSuppressions } from '../db/restaurations';
import { messageEtatMiseAJour, resoutEtatMiseAJour } from '../miseAJour';
import { DATE_BUILD, formateDateBuild, VERSION_APPLI } from '../version';
import { exporteCSV, exporteJSONTexte, importeJSON } from '../engine/exportImport';
import { aujourdhui } from '../engine/dates';
import type { DonneesComplete, Suppression } from '../types';
import { useTheme, type ModeTheme } from '../theme';

const CLE_DERNIERE_SAUVEGARDE = 'budgetperso-derniere-sauvegarde';

/** Date de build formatée en français (jj/mm/aaaa), vide hors build Vite. */
const DATE_BUILD_FR = formateDateBuild(DATE_BUILD);

function telechargeFichier(nom: string, contenu: string, type: string): void {
  const blob = new Blob([contenu], { type: `${type};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const lien = document.createElement('a');
  lien.href = url;
  lien.download = nom;
  document.body.appendChild(lien);
  lien.click();
  lien.remove();
  URL.revokeObjectURL(url);
}

function litDerniereSauvegarde(): string | null {
  try {
    return localStorage.getItem(CLE_DERNIERE_SAUVEGARDE);
  } catch {
    return null;
  }
}

function enregistreDerniereSauvegarde(): void {
  try {
    localStorage.setItem(CLE_DERNIERE_SAUVEGARDE, new Date().toISOString());
  } catch {
    // Persistance indisponible : le rappel reste sans date.
  }
}

function formatHorodatage(iso: string | null): string {
  if (iso === null) return 'jamais';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'jamais';
  return d.toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });
}

export function Parametres() {
  const { donnees, rafraichit } = useDonnees();
  const { afficheToast } = useToast();
  const { mode, setMode } = useTheme();

  const inputFichierRef = useRef<HTMLInputElement | null>(null);
  const [erreursImport, setErreursImport] = useState<string[]>([]);
  const [apercu, setApercu] = useState<DonneesComplete | null>(null);
  const [apercuSuppressions, setApercuSuppressions] = useState<Suppression[]>([]);
  const [nomFichierImport, setNomFichierImport] = useState('');
  const [confirmImport, setConfirmImport] = useState(false);
  const [derniereSauvegarde, setDerniereSauvegarde] = useState<string | null>(litDerniereSauvegarde);
  const [verifEnCours, setVerifEnCours] = useState(false);
  const rechargementArmeRef = useRef(false);

  /** Force la recherche d'une nouvelle version du service worker. */
  async function verifieMiseAJour(): Promise<void> {
    setVerifEnCours(true);
    const annonce = (c: Parameters<typeof resoutEtatMiseAJour>[0]): void => {
      const { type, message } = messageEtatMiseAJour(resoutEtatMiseAJour(c));
      afficheToast({ type, message });
    };
    try {
      const sw = navigator.serviceWorker;
      const registration = sw !== undefined ? await sw.getRegistration() : undefined;
      if (registration === undefined || registration === null) {
        annonce({ serviceWorkerDisponible: false, enLigne: navigator.onLine, miseAJourDetectee: false });
        return;
      }
      // Le clic EST la demande de l'utilisateur : le rechargement est armé AVANT
      // registration.update(), sinon un « controllerchange » survenu pendant
      // l'await serait perdu (rechargement non déterministe). Avec skipWaiting()
      // dans le SW, le nouveau service worker prend le contrôle dès son
      // activation : le rechargement est la preuve que la mise à jour s'applique.
      // Aucun controller (page non contrôlée) : rien à recharger. L'écouteur est
      // armé une seule fois (les clics répétés ne l'empilent pas).
      if (sw.controller !== null && !rechargementArmeRef.current) {
        rechargementArmeRef.current = true;
        sw.addEventListener('controllerchange', () => window.location.reload(), { once: true });
      }
      // Détection par updatefound + statechange : « installed » avec un
      // controller existant = nouvelle version. Jamais registration.waiting :
      // skipWaiting() le laisse toujours à null.
      let detectee = false;
      const surInstallation = (): void => {
        const nouveau = registration.installing;
        if (nouveau === null) return;
        nouveau.addEventListener('statechange', () => {
          if (nouveau.state === 'installed' && sw.controller !== null) detectee = true;
        });
      };
      registration.addEventListener('updatefound', surInstallation);
      try {
        await registration.update();
      } catch {
        registration.removeEventListener('updatefound', surInstallation);
        annonce({
          serviceWorkerDisponible: true,
          enLigne: navigator.onLine,
          miseAJourDetectee: false,
          echec: true,
        });
        return;
      }
      registration.removeEventListener('updatefound', surInstallation);
      // Laisser un éventuel nouveau service worker atteindre « installed ».
      await new Promise((r) => setTimeout(r, 300));
      // Filet : installation plus lente que le délai de grâce. Jamais
      // registration.waiting (toujours null avec skipWaiting()).
      if (sw.controller !== null && registration.installing !== null) detectee = true;
      annonce({ serviceWorkerDisponible: true, enLigne: navigator.onLine, miseAJourDetectee: detectee });
    } catch {
      annonce({
        serviceWorkerDisponible: true,
        enLigne: navigator.onLine,
        miseAJourDetectee: false,
        echec: true,
      });
    } finally {
      setVerifEnCours(false);
    }
  }

  function surExportJSON(): void {
    void (async () => {
      telechargeFichier(
        `budgetperso-sauvegarde-${aujourdhui()}.json`,
        exporteJSONTexte(donnees, await listeSuppressions()),
        'application/json',
      );
      enregistreDerniereSauvegarde();
      setDerniereSauvegarde(litDerniereSauvegarde());
      afficheToast({ type: 'succes', message: 'Sauvegarde JSON téléchargée.' });
    })();
  }

  function surExportCSV(): void {
    telechargeFichier(
      `budgetperso-mouvements-${aujourdhui()}.csv`,
      exporteCSV(donnees),
      'text/csv',
    );
    afficheToast({ type: 'succes', message: 'Export CSV téléchargé (consultation).' });
  }

  async function surFichierImport(e: ChangeEvent<HTMLInputElement>): Promise<void> {
    const fichier = e.target.files?.[0];
    e.target.value = '';
    if (fichier === undefined) return;
    setErreursImport([]);
    setApercu(null);
    try {
      const texte = await fichier.text();
      const resultat = importeJSON(texte);
      if (!resultat.ok) {
        setErreursImport(resultat.erreurs);
        afficheToast({ type: 'erreur', message: 'Import impossible : le fichier n’est pas valide.' });
        return;
      }
      setApercu(resultat.donnees);
      setApercuSuppressions(resultat.suppressions);
      setNomFichierImport(fichier.name);
      setConfirmImport(true);
    } catch (err) {
      setErreursImport([err instanceof Error ? err.message : 'Lecture du fichier impossible.']);
    }
  }

  async function surConfirmationImport(): Promise<void> {
    if (apercu === null) return;
    try {
      await remplaceTout(apercu);
      await remplaceSuppressions(apercuSuppressions);
      await rafraichit();
      setApercu(null);
      setApercuSuppressions([]);
      afficheToast({ type: 'succes', message: 'Données importées avec succès.' });
    } catch (err) {
      setErreursImport([err instanceof Error ? err.message : 'Écriture dans la base locale impossible.']);
      afficheToast({ type: 'erreur', message: 'Import impossible : les données n’ont pas été remplacées.' });
    }
  }

  return (
    <div className="animate-ecran">
      <PageHeader titre="Paramètres" />
      <main className="mx-auto max-w-[1120px] space-y-4 px-4 pb-24 lg:space-y-6 lg:px-8 lg:pb-8">
        {/* Apparence (§4.10.2) */}
        <Card as="section">
          <h2 className="flex items-center gap-2 text-lg font-semibold text-text-main">
            <Palette className="size-5 text-primary-500" aria-hidden="true" />
            Apparence
          </h2>
          <p className="mt-1 text-sm text-text-muted">
            Choisissez le thème de l’application. « Système » suit les réglages de votre appareil.
          </p>
          <div className="mt-4">
            <SegmentedControl<ModeTheme>
              label="Thème de l’application"
              valeur={mode}
              onValeur={setMode}
              options={[
                { value: 'clair', label: 'Clair' },
                { value: 'sombre', label: 'Sombre' },
                { value: 'systeme', label: 'Système' },
              ]}
            />
          </div>
        </Card>

        {/* Données (§4.10.5) */}
        <Card as="section">
          <h2 className="flex items-center gap-2 text-lg font-semibold text-text-main">
            <Download className="size-5 text-primary-500" aria-hidden="true" />
            Données
          </h2>
          <p className="mt-1 text-sm text-text-muted">
            Exportez vos données en JSON (sauvegarde ré-importable) ou en CSV (consultation).
            L’import JSON remplace intégralement les données actuelles après confirmation.
          </p>

          {erreursImport.length > 0 && (
            <div className="mt-4">
              <BandeauErreur
                message={
                  erreursImport.length === 1
                    ? erreursImport[0]
                    : `Fichier refusé (${erreursImport.length} problèmes) : ${erreursImport.slice(0, 3).join(' · ')}${erreursImport.length > 3 ? ' …' : ''}`
                }
              />
            </div>
          )}

          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <Button variante="primaire" iconeGauche={FileJson} onClick={surExportJSON}>
              Exporter en JSON
            </Button>
            <Button variante="secondaire" iconeGauche={FileSpreadsheet} onClick={surExportCSV}>
              Exporter en CSV
            </Button>
            <Button variante="secondaire" iconeGauche={Upload} onClick={() => inputFichierRef.current?.click()}>
              Importer une sauvegarde JSON
            </Button>
            <input
              ref={inputFichierRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              aria-label="Fichier de sauvegarde JSON à importer"
              onChange={(e) => void surFichierImport(e)}
            />
          </div>
        </Card>

        {/* Rappel de sauvegarde */}
        <Card as="section">
          <h2 className="flex items-center gap-2 text-lg font-semibold text-text-main">
            <ShieldCheck className="size-5 text-[var(--ton-positif)]" aria-hidden="true" />
            Sauvegarde
          </h2>
          <p className="mt-1 text-sm text-text-muted">
            Vos données sont enregistrées uniquement dans ce navigateur. Un changement d’appareil,
            une réinitialisation du navigateur ou un nettoyage du stockage local peut les effacer :
            exportez régulièrement une sauvegarde JSON et conservez-la en lieu sûr.
          </p>
          <p className="mt-3 text-sm font-medium text-text-main">
            Dernière sauvegarde exportée :{' '}
            <span className="tabular text-text-muted">{formatHorodatage(derniereSauvegarde)}</span>
          </p>
          <div className="mt-3">
            <Button variante="secondaire" taille="sm" iconeGauche={Download} onClick={surExportJSON}>
              Exporter une sauvegarde maintenant
            </Button>
          </div>
        </Card>

        {/* Application — version et vérification de mise à jour (SPEC-MAJ-UI) */}
        <Card as="section">
          <h2 className="flex items-center gap-2 text-lg font-semibold text-text-main">
            <Smartphone className="size-5 text-primary-500" aria-hidden="true" />
            Application
          </h2>
          <p className="mt-1 text-sm text-text-muted">
            Vérifiez qu’une nouvelle version de l’application est disponible.
          </p>
          <p className="mt-3 text-sm font-medium text-text-main">
            Version installée :{' '}
            <span className="tabular text-text-muted">
              {VERSION_APPLI}
              {DATE_BUILD_FR ? ` · construite le ${DATE_BUILD_FR}` : ''}
            </span>
          </p>
          <div className="mt-3">
            <Button
              variante="secondaire"
              taille="md"
              iconeGauche={RefreshCw}
              chargement={verifEnCours}
              className="w-full sm:w-auto"
              onClick={() => void verifieMiseAJour()}
            >
              Vérifier les mises à jour
            </Button>
          </div>
        </Card>

        {/* À propos */}
        <Card as="section">
          <h2 className="flex items-center gap-2 text-lg font-semibold text-text-main">
            <Info className="size-5 text-primary-500" aria-hidden="true" />
            À propos
          </h2>
          <ul className="mt-2 space-y-1 text-sm text-text-muted">
            <li>Application 100 % locale : aucune donnée n’est envoyée sur un serveur.</li>
            <li>Format de sauvegarde : JSON (restituable à l’identique) · Export CSV de consultation.</li>
          </ul>
        </Card>
      </main>

      {/* Aperçu + confirmation d'import (§4.10.5) */}
      <ConfirmDialog
        ouvert={confirmImport && apercu !== null}
        onFermer={() => {
          setConfirmImport(false);
          setApercu(null);
        }}
        titre="Remplacer les données actuelles ?"
        description={`Fichier « ${nomFichierImport} ». Cette opération remplace définitivement toutes les données actuelles.`}
        libelleConfirmer="Importer et remplacer"
        dangereux
        onConfirmer={() => void surConfirmationImport()}
      >
        {apercu !== null && (
          <ul className="space-y-1 text-sm text-text-main">
            <li>Compte : {apercu.compte !== null ? apercu.compte.nom : 'aucun'}</li>
            <li>Catégories : <span className="tabular">{apercu.categories.length}</span></li>
            <li>Revenus : <span className="tabular">{apercu.revenus.length}</span> · échéances : <span className="tabular">{apercu.echeances_revenus.length}</span></li>
            <li>Dépenses : <span className="tabular">{apercu.depenses.length}</span></li>
            <li>Charges : <span className="tabular">{apercu.charges.length}</span> · échéances : <span className="tabular">{apercu.echeances_charges.length}</span></li>
            <li>Crédits : <span className="tabular">{apercu.credits.length}</span> · mensualités : <span className="tabular">{apercu.echeances_credits.length}</span></li>
            <li>Objectifs d’épargne : <span className="tabular">{apercu.objectifs_epargne.length}</span> · mouvements : <span className="tabular">{apercu.mouvements_epargne.length}</span></li>
          </ul>
        )}
      </ConfirmDialog>
    </div>
  );
}
