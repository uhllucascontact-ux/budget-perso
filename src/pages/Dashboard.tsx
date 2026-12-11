/**
 * Tableau de bord (SPEC-UI §4.2) — branché sur le moteur de calcul et la base
 * IndexedDB réels (aucun mock). Formules §3 de specs/MODELE-FINANCIER.md.
 */
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  CreditCard,
  Landmark,
  PiggyBank,
  Receipt,
  TrendingDown,
  TrendingUp,
  Wallet,
  WalletCards,
} from 'lucide-react';
import { Button, IconButton } from '../components/Button';
import { Card, KpiCard } from '../components/Card';
import { CourbePrevisions } from '../components/CourbePrevisions';
import { DonutDepenses } from '../components/DonutDepenses';
import { EmptyState } from '../components/EmptyState';
import { ListRow } from '../components/ListRow';
import { PageHeader } from '../components/PageHeader';
import type { Ton } from '../components/Badge';
import { useDonnees } from '../donnees';
import { calculeTableauDeBord } from '../engine/dashboard';
import { ajouteMoisAuMois, aujourdhui, compareDates, moisDe } from '../engine/dates';
import {
  formatDateAffichee,
  formatMontant,
  formatMontantSigne,
  formatMois,
} from '../format';
import type { DateISO, DonneesComplete, MoisISO } from '../types';

type NatureEcheance = 'revenu' | 'charge' | 'credit';

interface LigneEcheance {
  id: string;
  nature: NatureEcheance;
  libelle: string;
  date: DateISO;
  montant: number;
  enRetard: boolean;
}

/** Échéances encore dues (statut `en_attente`), les plus urgentes d'abord. */
function prochainesEcheances(donnees: DonneesComplete, aujourdHui: DateISO): LigneEcheance[] {
  const libellesRevenus = new Map(donnees.revenus.map((r) => [r.id, r.libelle]));
  const libellesCharges = new Map(donnees.charges.map((c) => [c.id, c.libelle]));
  const libellesCredits = new Map(donnees.credits.map((c) => [c.id, c.libelle]));

  const lignes: LigneEcheance[] = [];
  for (const e of donnees.echeances_revenus) {
    if (e.statut !== 'en_attente') continue;
    lignes.push({
      id: e.id,
      nature: 'revenu',
      libelle: libellesRevenus.get(e.revenu_id) ?? 'Revenu supprimé',
      date: e.date_echeance,
      montant: e.montant,
      enRetard: compareDates(e.date_echeance, aujourdHui) < 0,
    });
  }
  for (const e of donnees.echeances_charges) {
    if (e.statut !== 'en_attente') continue;
    lignes.push({
      id: e.id,
      nature: 'charge',
      libelle: libellesCharges.get(e.charge_id) ?? 'Charge supprimée',
      date: e.date_echeance,
      montant: e.montant,
      enRetard: compareDates(e.date_echeance, aujourdHui) < 0,
    });
  }
  for (const e of donnees.echeances_credits) {
    if (e.statut !== 'en_attente') continue;
    lignes.push({
      id: e.id,
      nature: 'credit',
      libelle: libellesCredits.get(e.credit_id) ?? 'Crédit supprimé',
      date: e.date_echeance,
      montant: e.mensualite,
      enRetard: compareDates(e.date_echeance, aujourdHui) < 0,
    });
  }
  return lignes.sort((a, b) => compareDates(a.date, b.date)).slice(0, 5);
}

const ICONE_NATURE = {
  revenu: TrendingUp,
  charge: Receipt,
  credit: CreditCard,
} as const;

const LIBELLE_NATURE: Record<NatureEcheance, string> = {
  revenu: 'Revenu à recevoir',
  charge: 'Charge',
  credit: 'Crédit',
};

export function Dashboard() {
  const { donnees } = useDonnees();
  const navigate = useNavigate();
  const [mois, setMois] = useState<MoisISO>(moisDe(aujourdhui()));

  const td = useMemo(() => calculeTableauDeBord(donnees, mois), [donnees, mois]);
  const echeances = useMemo(() => prochainesEcheances(donnees, aujourdhui()), [donnees]);

  const fluxMois = td.revenus_reels - td.sorties_payees_mois;
  const tonFlux: Ton = fluxMois > 0 ? 'positif' : fluxMois < 0 ? 'negatif' : 'neutre';
  const resteAPayer = td.charges_restant + td.credits_restant;

  return (
    <div className="animate-ecran">
      <PageHeader titre="Tableau de bord" />
      <main className="mx-auto max-w-[1120px] space-y-4 px-4 pb-24 lg:space-y-6 lg:px-8 lg:pb-8">
        {/* Sélecteur de période (§4.2 bloc 1) */}
        <div className="flex items-center justify-between gap-2">
          <IconButton
            icone={ChevronLeft}
            label="Mois précédent"
            onClick={() => setMois(ajouteMoisAuMois(mois, -1))}
          />
          <h2 className="min-w-40 text-center text-xl font-semibold capitalize text-text-main lg:text-2xl">
            {formatMois(mois)}
          </h2>
          <IconButton
            icone={ChevronRight}
            label="Mois suivant"
            onClick={() => setMois(ajouteMoisAuMois(mois, 1))}
          />
        </div>

        {/* Cartes KPI (§4.2 blocs 2-3) — formules §3 */}
        <section aria-label="Synthèse du mois" className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-5">
          <KpiCard
            grand
            icone={Wallet}
            libelle="Solde bancaire réel (S)"
            montant={td.solde}
            variation={{ texte: `Flux du mois : ${formatMontantSigne(fluxMois, tonFlux)}`, ton: tonFlux }}
            meta={`Mis à jour le ${formatDateAffichee(aujourdhui())}`}
          />
          <KpiCard
            icone={TrendingUp}
            libelle="Revenus du mois"
            montant={td.revenus_prevus}
            ton="positif"
            meta={`dont ${formatMontant(td.revenus_reels)} reçus · ${formatMontant(td.reste_a_recevoir)} à recevoir`}
          />
          <KpiCard
            icone={TrendingDown}
            libelle="Dépenses du mois"
            montant={td.depenses_prevues}
            meta={`dont ${formatMontant(td.depenses_payees)} payées · ${formatMontant(td.depenses_restant)} à payer`}
          />
          <KpiCard
            icone={Receipt}
            libelle="Charges fixes"
            montant={td.charges_prevues}
            meta={`dont ${formatMontant(td.charges_payees)} payées`}
          />
          <KpiCard
            icone={CircleAlert}
            libelle="Reste à payer"
            montant={resteAPayer}
            badge={{ texte: 'À payer', ton: 'warning' }}
            meta={`charges ${formatMontant(td.charges_restant)} · crédits ${formatMontant(td.credits_restant)}`}
          />
          <KpiCard
            icone={Landmark}
            libelle="Disponible après charges (A)"
            montant={td.disponible}
            meta="A = S − charges restantes − crédits restants"
          />
          <KpiCard
            icone={PiggyBank}
            libelle="Épargne (E)"
            montant={td.epargne}
            ton="positif"
            meta="Cumul des versements réalisés (ne bouge pas le compte)"
          />
          <KpiCard
            icone={WalletCards}
            libelle="Dépensable (D)"
            montant={td.depensable}
            meta="D = A − E"
          />
        </section>

        {/* Graphiques (§4.2 blocs 4 et 6) */}
        <section aria-label="Graphiques" className="grid gap-4 lg:grid-cols-2 lg:gap-6">
          <Card as="section">
            <h2 className="text-lg font-semibold text-text-main">Évolution du solde et prévisions</h2>
            <p className="mb-4 text-sm text-text-muted">
              Solde réel des 5 derniers mois et projection à 12 mois (§4.1)
            </p>
            <CourbePrevisions donnees={donnees} soldeCourant={td.solde} moisCourant={moisDe(aujourdhui())} />
          </Card>
          <Card as="section">
            <h2 className="text-lg font-semibold text-text-main">Répartition des dépenses</h2>
            <p className="mb-4 text-sm text-text-muted">{formatMois(mois)} · par catégorie</p>
            <DonutDepenses donnees={donnees} mois={mois} />
          </Card>
        </section>

        {/* Prochaines échéances (§4.2 bloc 5) */}
        <Card as="section">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-lg font-semibold text-text-main">Prochaines échéances</h2>
            <Button variante="ghost" taille="sm" iconeDroite={ArrowRight} onClick={() => navigate('/calendrier')}>
              Tout voir
            </Button>
          </div>
          {echeances.length === 0 ? (
            <EmptyState
              icone={CalendarDays}
              titre="Aucune échéance à venir"
              description="Ajoutez un revenu, une charge ou un crédit pour voir vos prochaines échéances."
              action={
                <Button variante="secondaire" taille="sm" onClick={() => navigate('/revenus')}>
                  Ajouter un revenu
                </Button>
              }
            />
          ) : (
            <ul className="divide-y divide-neutral-100 dark:divide-white/5">
              {echeances.map((ligne) => (
                <li key={`${ligne.nature}-${ligne.id}`}>
                  <ListRow
                    icone={ICONE_NATURE[ligne.nature]}
                    ton={ligne.nature === 'revenu' ? 'positif' : ligne.nature === 'credit' ? 'negatif' : 'warning'}
                    titre={ligne.libelle}
                    meta={`${formatDateAffichee(ligne.date)} · ${LIBELLE_NATURE[ligne.nature]}`}
                    montant={ligne.montant}
                    sens={ligne.nature === 'revenu' ? 'positif' : 'negatif'}
                    badge={
                      ligne.enRetard
                        ? { texte: 'En retard', ton: 'negatif' }
                        : ligne.nature === 'revenu'
                          ? { texte: 'À recevoir', ton: 'positif' }
                          : { texte: 'À payer', ton: 'warning' }
                    }
                  />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </main>
    </div>
  );
}
