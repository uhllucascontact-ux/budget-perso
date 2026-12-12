/**
 * Courbe solde / prévisions (SPEC-UI §3.2 / §4.1).
 * Historique : solde réel à la fin des 5 derniers mois + aujourd'hui.
 * Prévisions : projection §4.1 (calculs du moteur, jamais d'extrapolation).
 */
import { useMemo } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { DateISO, DonneesComplete, MoisISO } from '../types';
import {
  ajouteMoisAuMois,
  compareDates,
  dernierJourDuMoisISO,
} from '../engine/dates';
import { calculePrevisions } from '../engine/previsions';
import { sommeMontants } from '../engine/money';
import {
  formatMontant,
  formatMontantCourt,
  formatMois,
  formatMoisCourt,
} from '../format';
import { COULEUR_PRINCIPALE, jetonsGraphique } from '../couleurs';
import { useReducedMotion, useTheme } from '../theme';

const NB_MOIS_HISTORIQUE = 5;
const HORIZON = 12;

interface PointCourbe {
  cle: MoisISO;
  libelle: string;
  libelleLong: string;
  solde: number | null;
  prevision: number | null;
}

function dateEffective(dateMouvement: DateISO, datePaiement: DateISO | null): DateISO {
  return datePaiement ?? dateMouvement;
}

/** Solde réel à une date (§3.1) : mouvements payés strictement après `date_reference`. */
function soldeAu(donnees: DonneesComplete, date: DateISO): number {
  const soldeInitial = donnees.compte?.solde_initial ?? 0;
  const reference = donnees.compte?.date_reference ?? '0000-01-01';
  const dansBornes = (d: DateISO): boolean =>
    compareDates(d, reference) > 0 && compareDates(d, date) <= 0;

  const fluxAvecDates: Array<{ date: DateISO; montant: number }> = [];
  for (const r of donnees.revenus) {
    if (r.statut === 'paye') {
      fluxAvecDates.push({ date: dateEffective(r.date_debut, r.date_paiement), montant: r.montant });
    }
  }
  for (const e of donnees.echeances_revenus) {
    if (e.statut === 'paye') {
      fluxAvecDates.push({ date: dateEffective(e.date_echeance, e.date_paiement), montant: e.montant });
    }
  }
  for (const d of donnees.depenses) {
    if (d.statut === 'paye') {
      fluxAvecDates.push({ date: dateEffective(d.date_depense, d.date_paiement), montant: -d.montant });
    }
  }
  for (const e of donnees.echeances_charges) {
    if (e.statut === 'paye') {
      fluxAvecDates.push({ date: dateEffective(e.date_echeance, e.date_paiement), montant: -e.montant });
    }
  }
  for (const e of donnees.echeances_credits) {
    if (e.statut === 'paye') {
      fluxAvecDates.push({ date: dateEffective(e.date_echeance, e.date_paiement), montant: -e.mensualite });
    }
  }
  return sommeMontants([
    soldeInitial,
    ...fluxAvecDates.filter((f) => dansBornes(f.date)).map((f) => f.montant),
  ]);
}

export interface CourbePrevisionsProps {
  donnees: DonneesComplete;
  /** Solde réel S au moment du calcul (§4.1). */
  soldeCourant: number;
  /** Mois en cours (origine de la projection). */
  moisCourant: MoisISO;
}

export function CourbePrevisions({ donnees, soldeCourant, moisCourant }: CourbePrevisionsProps) {
  const { themeEffectif } = useTheme();
  const animationReduite = useReducedMotion();
  const jetons = jetonsGraphique(themeEffectif === 'sombre');

  const points = useMemo<PointCourbe[]>(() => {
    const historique: PointCourbe[] = [];
    for (let k = NB_MOIS_HISTORIQUE; k >= 1; k--) {
      const mois = ajouteMoisAuMois(moisCourant, -k);
      historique.push({
        cle: mois,
        libelle: formatMoisCourt(mois),
        libelleLong: formatMois(mois),
        solde: soldeAu(donnees, dernierJourDuMoisISO(mois)),
        prevision: null,
      });
    }
    const courant: PointCourbe = {
      cle: moisCourant,
      libelle: formatMoisCourt(moisCourant),
      libelleLong: formatMois(moisCourant),
      solde: soldeCourant,
      prevision: soldeCourant,
    };
    const previsions = calculePrevisions(donnees, {
      soldeCourant,
      moisCourant,
      horizon: HORIZON,
    }).map<PointCourbe>((l) => ({
      cle: l.mois,
      libelle: formatMoisCourt(l.mois),
      libelleLong: formatMois(l.mois),
      solde: null,
      prevision: l.solde_fin,
    }));
    return [...historique, courant, ...previsions];
  }, [donnees, soldeCourant, moisCourant]);

  const projectionFinale = points[points.length - 1]?.prevision ?? soldeCourant;
  const resumeTexte =
    `Évolution du solde : ${formatMontant(soldeCourant)} aujourd'hui, ` +
    `projection à ${HORIZON} mois : ${formatMontant(projectionFinale)}.`;

  return (
    <figure role="img" aria-label={resumeTexte} className="m-0">
      <div className="h-[180px] w-full lg:h-[280px]">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={points} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke={jetons.grille} vertical={false} />
            <XAxis
              dataKey="libelle"
              tick={{ fontSize: 12, fill: jetons.texte }}
              axisLine={false}
              tickLine={false}
              minTickGap={24}
            />
            <YAxis
              tickFormatter={(v: unknown) => formatMontantCourt(Number(v))}
              tick={{ fontSize: 12, fill: jetons.texte }}
              axisLine={false}
              tickLine={false}
              width={56}
            />
            <Tooltip
              formatter={(valeur: unknown, nom: unknown) => [
                formatMontant(Number(valeur)),
                nom === 'solde' ? 'Solde' : 'Prévisions',
              ]}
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
            <Line
              type="monotone"
              dataKey="solde"
              name="Solde"
              stroke={COULEUR_PRINCIPALE}
              strokeWidth={2.5}
              dot={false}
              activeDot={{ r: 4 }}
              isAnimationActive={!animationReduite}
              animationDuration={600}
              connectNulls={false}
            />
            <Line
              type="monotone"
              dataKey="prevision"
              name="Prévisions"
              stroke={COULEUR_PRINCIPALE}
              strokeWidth={2.5}
              strokeDasharray="6 4"
              opacity={0.7}
              dot={false}
              activeDot={{ r: 4 }}
              isAnimationActive={!animationReduite}
              animationDuration={600}
              connectNulls={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>

      {/* Légende personnalisée (§3.1) */}
      <figcaption className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-text-muted">
        <span className="inline-flex items-center gap-2">
          <span className="h-0.5 w-4 rounded-full" style={{ background: COULEUR_PRINCIPALE }} aria-hidden="true" />
          Solde réel
        </span>
        <span className="inline-flex items-center gap-2">
          <span
            className="h-0.5 w-4 rounded-full opacity-70"
            style={{ background: `repeating-linear-gradient(90deg, ${COULEUR_PRINCIPALE} 0 4px, transparent 4px 8px)` }}
            aria-hidden="true"
          />
          Prévisions (12 mois)
        </span>
      </figcaption>
      <p className="sr-only">{resumeTexte}</p>
    </figure>
  );
}
