/**
 * Écran Statistiques (SPEC-UI §4.8) — barres prévu/payé par mois (§3.3), donut
 * par catégorie, courbes solde (réel + prévisions §4.1) et épargne cumulée,
 * totaux annuels et variations mois par mois. Tous les montants viennent des
 * agrégats moteur via `logiqueStats.ts`.
 */
import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Card } from '../components/Card';
import { SelectInput } from '../components/Champs';
import { CourbePrevisions } from '../components/CourbePrevisions';
import { DonutDepenses } from '../components/DonutDepenses';
import { PageHeader } from '../components/PageHeader';
import { Badge } from '../components/Badge';
import { useDonnees } from '../donnees';
import { useReducedMotion, useTheme } from '../theme';
import { COULEURS_BARRES, jetonsGraphique } from '../couleurs';
import { aujourdhui, moisDe } from '../engine/dates';
import { calculeTableauDeBord } from '../engine/dashboard';
import { formatMontant, formatMontantCourt, formatMois, formatMoisCourt, formatPourcent } from '../format';
import {
  agregatsParMois,
  anneesDisponibles,
  epargneCumuleeParMois,
  epargneRealiseeAnnee,
  totauxAnnuels,
  variationsSorties,
} from './logiqueStats';

interface PointBarres {
  mois: string;
  revenus_prevus: number;
  revenus_payes: number;
  depenses_prevues: number;
  depenses_payees: number;
}

const LEGENDE_BARRES: Array<{ cle: keyof PointBarres; label: string; couleur: string }> = [
  { cle: 'revenus_prevus', label: 'Revenus prévus', couleur: COULEURS_BARRES.revenus_prevus },
  { cle: 'revenus_payes', label: 'Revenus reçus', couleur: COULEURS_BARRES.revenus_payes },
  { cle: 'depenses_prevues', label: 'Dépenses prévues', couleur: COULEURS_BARRES.depenses_prevues },
  { cle: 'depenses_payees', label: 'Dépenses payées', couleur: COULEURS_BARRES.depenses_payees },
];

export function EcranStats() {
  const { donnees } = useDonnees();
  const { themeEffectif } = useTheme();
  const animationReduite = useReducedMotion();
  const jetons = jetonsGraphique(themeEffectif === 'sombre');

  const annees = useMemo(() => anneesDisponibles(donnees, aujourdhui()), [donnees]);
  const [annee, setAnnee] = useState<number>(Number(moisDe(aujourdhui()).slice(0, 4)));

  const agregats = useMemo(() => agregatsParMois(donnees, annee), [donnees, annee]);
  const totaux = useMemo(() => totauxAnnuels(agregats), [agregats]);
  const variations = useMemo(() => variationsSorties(agregats), [agregats]);
  const epargneParMois = useMemo(() => epargneCumuleeParMois(donnees, annee), [donnees, annee]);
  const epargneAnnee = epargneRealiseeAnnee(donnees, annee);
  const soldeCourant = calculeTableauDeBord(donnees, moisDe(aujourdhui())).solde;

  const donneesBarres = useMemo<PointBarres[]>(
    () =>
      agregats.map((a) => ({
        mois: formatMoisCourt(a.mois),
        revenus_prevus: a.revenus_prevus,
        revenus_payes: a.revenus_payes,
        depenses_prevues: a.depenses_prevues,
        depenses_payees: a.depenses_payees,
      })),
    [agregats],
  );

  return (
    <div className="animate-ecran">
      <PageHeader titre="Statistiques" />
      <main className="mx-auto max-w-[1120px] space-y-4 px-4 pb-24 lg:space-y-6 lg:px-8 lg:pb-8">
        {/* Période (hors en-tête : le titre reste lisible à 360 px) */}
        <section aria-label="Période analysée" className="w-36">
          <SelectInput
            label="Année"
            value={String(annee)}
            onChange={(e) => setAnnee(Number(e.target.value))}
            options={annees.map((a) => ({ value: String(a), label: String(a) }))}
          />
        </section>
        {/* Barres prévu / payé par mois (§3.3) */}
        <Card as="section">
          <h2 className="text-lg font-semibold text-text-main">
            Revenus et dépenses {annee} — prévu vs payé
          </h2>
          <p className="mb-4 text-sm text-text-muted">
            Convention §3.3 : teinte claire = prévu, teinte soutenue = payé.
          </p>
          <div className="h-[180px] w-full lg:h-[280px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={donneesBarres} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={jetons.grille} vertical={false} />
                <XAxis
                  dataKey="mois"
                  tick={{ fontSize: 12, fill: jetons.texte }}
                  axisLine={false}
                  tickLine={false}
                  minTickGap={16}
                />
                <YAxis
                  tickFormatter={(v: unknown) => formatMontantCourt(Number(v))}
                  tick={{ fontSize: 12, fill: jetons.texte }}
                  axisLine={false}
                  tickLine={false}
                  width={56}
                />
                <Tooltip
                  formatter={(valeur: unknown, nom: unknown) => {
                    const entree = LEGENDE_BARRES.find((l) => l.cle === nom);
                    return [formatMontant(Number(valeur)), entree?.label ?? String(nom)];
                  }}
                  labelFormatter={(libelle: unknown) => String(libelle)}
                  contentStyle={{
                    background: jetons.tooltipFond,
                    color: jetons.tooltipTexte,
                    border: 'none',
                    borderRadius: 8,
                    fontSize: 14,
                  }}
                  labelStyle={{ color: jetons.tooltipTexte }}
                  itemStyle={{ color: jetons.tooltipTexte }}
                />
                {LEGENDE_BARRES.map((l) => (
                  <Bar
                    key={l.cle}
                    dataKey={l.cle}
                    name={l.cle}
                    fill={l.couleur}
                    radius={[4, 4, 0, 0]}
                    isAnimationActive={!animationReduite}
                    animationDuration={600}
                  />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
          {/* Légende-liste (mobile : composant principal, §3.1) */}
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-text-muted">
            {LEGENDE_BARRES.map((l) => (
              <span key={l.cle} className="inline-flex items-center gap-2">
                <span className="size-2.5 rounded-full" style={{ background: l.couleur }} aria-hidden="true" />
                {l.label}
              </span>
            ))}
          </div>
        </Card>

        <section aria-label="Graphiques détaillés" className="grid gap-4 lg:grid-cols-2 lg:gap-6">
          {/* Donut répartition des dépenses */}
          <Card as="section">
            <h2 className="text-lg font-semibold text-text-main">Répartition des dépenses</h2>
            <p className="mb-4 text-sm text-text-muted">Par catégorie, {annee}</p>
            <DonutDepenses donnees={donnees} annee={annee} />
          </Card>

          {/* Courbe d'évolution de l'épargne */}
          <Card as="section">
            <h2 className="text-lg font-semibold text-text-main">Évolution de l’épargne</h2>
            <p className="mb-4 text-sm text-text-muted">
              Épargne cumulée (E) à la fin de chaque mois · {formatMontant(epargneAnnee)} constitués en {annee}
            </p>
            <div className="h-[180px] w-full lg:h-[240px]">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={epargneParMois} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={jetons.grille} vertical={false} />
                  <XAxis
                    dataKey={(p: { mois: string }) => formatMoisCourt(p.mois)}
                    tick={{ fontSize: 12, fill: jetons.texte }}
                    axisLine={false}
                    tickLine={false}
                    minTickGap={16}
                  />
                  <YAxis
                    tickFormatter={(v: unknown) => formatMontantCourt(Number(v))}
                    tick={{ fontSize: 12, fill: jetons.texte }}
                    axisLine={false}
                    tickLine={false}
                    width={56}
                  />
                  <Tooltip
                    formatter={(valeur: unknown) => formatMontant(Number(valeur))}
                    labelFormatter={(_libelle: unknown, payload: unknown) => {
                      const p = Array.isArray(payload) ? payload[0] : undefined;
                      const point = p !== undefined && p !== null ? (p as { payload?: { mois?: string } }).payload : undefined;
                      return point?.mois !== undefined ? formatMois(point.mois) : '';
                    }}
                    contentStyle={{
                      background: jetons.tooltipFond,
                      color: jetons.tooltipTexte,
                      border: 'none',
                      borderRadius: 8,
                      fontSize: 14,
                    }}
                    labelStyle={{ color: jetons.tooltipTexte }}
                    itemStyle={{ color: jetons.tooltipTexte }}
                  />
                  <Line
                    type="monotone"
                    dataKey="epargne"
                    name="Épargne"
                    stroke={COULEURS_BARRES.epargne}
                    strokeWidth={2.5}
                    dot={false}
                    activeDot={{ r: 4 }}
                    isAnimationActive={!animationReduite}
                    animationDuration={600}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Card>
        </section>

        {/* Courbe solde réel + prévisions (§4.1) */}
        <Card as="section">
          <h2 className="text-lg font-semibold text-text-main">Évolution du solde et prévisions</h2>
          <p className="mb-4 text-sm text-text-muted">
            Solde réel des 5 derniers mois et projection à 12 mois (§4.1)
          </p>
          <CourbePrevisions donnees={donnees} soldeCourant={soldeCourant} moisCourant={moisDe(aujourdhui())} />
        </Card>

        {/* Totaux annuels (§4.8 bloc 6) — tableau desktop, liste mobile */}
        <Card as="section">
          <h2 className="text-lg font-semibold text-text-main">Totaux {annee}</h2>
          <table className="mt-3 hidden w-full text-sm lg:table">
            <thead>
              <tr className="border-b border-border text-left text-xs uppercase text-text-muted">
                <th className="py-2 font-semibold">Poste</th>
                <th className="py-2 text-right font-semibold">Prévu</th>
                <th className="py-2 text-right font-semibold">Réalisé</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 dark:divide-white/5">
              <LigneTotaux poste="Revenus" prevu={totaux.revenus_prevus} realise={totaux.revenus_payes} />
              <LigneTotaux poste="Dépenses" prevu={totaux.depenses_prevues} realise={totaux.depenses_payees} />
              <LigneTotaux poste="Charges fixes" prevu={totaux.charges_prevues} realise={totaux.charges_prevues} />
              <LigneTotaux poste="Crédits" prevu={totaux.credits_prevus} realise={totaux.credits_prevus} />
              <tr>
                <td className="py-2 font-medium text-text-main">Épargne constituée</td>
                <td className="py-2 text-right text-text-muted">—</td>
                <td className="tabular py-2 text-right font-semibold text-text-main">
                  {formatMontant(epargneAnnee)}
                </td>
              </tr>
            </tbody>
          </table>
          {/* Version mobile : lignes label/valeur (pas de tableau, §6.2) */}
          <dl className="mt-3 space-y-2 text-sm lg:hidden">
            <LigneTotauxMobile poste="Revenus" prevu={totaux.revenus_prevus} realise={totaux.revenus_payes} />
            <LigneTotauxMobile poste="Dépenses" prevu={totaux.depenses_prevues} realise={totaux.depenses_payees} />
            <LigneTotauxMobile poste="Charges fixes" prevu={totaux.charges_prevues} realise={totaux.charges_prevues} />
            <LigneTotauxMobile poste="Crédits" prevu={totaux.credits_prevus} realise={totaux.credits_prevus} />
            <div className="flex items-baseline justify-between gap-2">
              <dt className="text-text-muted">Épargne constituée</dt>
              <dd className="tabular font-semibold text-text-main">{formatMontant(epargneAnnee)}</dd>
            </div>
          </dl>
        </Card>

        {/* Comparaison mois par mois (§4.8) */}
        <Card as="section">
          <h2 className="text-lg font-semibold text-text-main">Comparaison mois par mois</h2>
          <p className="mb-3 text-sm text-text-muted">Variation % des sorties prévues (dépenses + charges + crédits).</p>
          <ul className="divide-y divide-neutral-100 dark:divide-white/5">
            {variations.map((v) => (
              <li key={v.mois} className="flex items-center justify-between gap-2 py-2 text-sm">
                <span className="text-text-main">{formatMois(v.mois)}</span>
                {v.variation === null ? (
                  <span className="text-text-muted">—</span>
                ) : (
                  <span className="flex items-center gap-2">
                    <span
                      className={[
                        'tabular font-semibold',
                        v.variation > 0
                          ? 'text-[var(--ton-negatif)]'
                          : v.variation < 0
                            ? 'text-[var(--ton-positif)]'
                            : 'text-text-muted',
                      ].join(' ')}
                    >
                      {v.variation > 0 ? '+' : v.variation < 0 ? '−' : ''}
                      {formatPourcent(Math.abs(v.variation) / 100, 1)}
                    </span>
                    <Badge ton={v.variation > 0 ? 'negatif' : v.variation < 0 ? 'positif' : 'neutre'}>
                      {v.variation > 0 ? 'En hausse' : v.variation < 0 ? 'En baisse' : 'Stable'}
                    </Badge>
                  </span>
                )}
              </li>
            ))}
          </ul>
        </Card>
      </main>
    </div>
  );
}

function LigneTotaux({ poste, prevu, realise }: { poste: string; prevu: number; realise: number }) {
  return (
    <tr>
      <td className="py-2 font-medium text-text-main">{poste}</td>
      <td className="tabular py-2 text-right text-text-muted">{formatMontant(prevu)}</td>
      <td className="tabular py-2 text-right font-semibold text-text-main">{formatMontant(realise)}</td>
    </tr>
  );
}

function LigneTotauxMobile({ poste, prevu, realise }: { poste: string; prevu: number; realise: number }) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <dt className="text-text-muted">{poste}</dt>
      <dd className="text-right">
        <span className="tabular font-semibold text-text-main">{formatMontant(realise)}</span>
        <span className="tabular ml-2 text-xs text-text-muted">prév. {formatMontant(prevu)}</span>
      </dd>
    </div>
  );
}
