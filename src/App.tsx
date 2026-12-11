/**
 * Assemblage de l'application — HashRouter (compatible GitHub Pages futur),
 * providers (thème, données locales, toasts), gate de premier lancement et
 * layout Sidebar desktop / BottomNav mobile.
 */
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ErrorState } from './components/ErrorState';
import { ChargementPage } from './components/Skeleton';
import { ToastProvider } from './components/Toasts';
import { DonneesProvider, useDonnees } from './donnees';
import { FormulairesProvider } from './formulaires';
import { BottomNav } from './layout/BottomNav';
import { Sidebar } from './layout/Sidebar';
import { Dashboard } from './pages/Dashboard';
import { EcranCalendrier } from './pages/EcranCalendrier';
import { EcranCharges } from './pages/EcranCharges';
import { EcranCredits } from './pages/EcranCredits';
import { EcranEpargne } from './pages/EcranEpargne';
import { EcranJournal } from './pages/EcranJournal';
import { EcranOperations } from './pages/EcranOperations';
import { EcranStats } from './pages/EcranStats';
import { Parametres } from './pages/Parametres';
import { PremierLancement } from './pages/PremierLancement';
import { ThemeProvider } from './theme';

function Application() {
  const { donnees, chargement, erreur, rafraichit } = useDonnees();

  if (chargement) {
    return <ChargementPage libelle="Chargement de vos données…" />;
  }

  if (erreur !== null) {
    return (
      <main className="flex min-h-dvh items-center justify-center p-4">
        <ErrorState
          titre="Impossible de lire vos données locales"
          detail={erreur}
          onReessayer={() => void rafraichit()}
        />
      </main>
    );
  }

  // Premier lancement : `comptes` est vide (§1.1) — saisie du solde initial.
  if (donnees.compte === null) {
    return <PremierLancement />;
  }

  return (
    <div className="min-h-dvh">
      <Sidebar />
      <div className="lg:pl-60">
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/revenus" element={<EcranOperations nature="revenu" />} />
          <Route path="/depenses" element={<EcranOperations nature="depense" />} />
          <Route path="/charges" element={<EcranCharges />} />
          <Route path="/credits" element={<EcranCredits />} />
          <Route path="/calendrier" element={<EcranCalendrier />} />
          <Route path="/journal" element={<EcranJournal />} />
          <Route path="/stats" element={<EcranStats />} />
          <Route path="/epargne" element={<EcranEpargne />} />
          <Route path="/parametres" element={<Parametres />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </div>
      <BottomNav />
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <DonneesProvider>
        <ToastProvider>
          <FormulairesProvider>
            <HashRouter>
              <Application />
            </HashRouter>
          </FormulairesProvider>
        </ToastProvider>
      </DonneesProvider>
    </ThemeProvider>
  );
}
