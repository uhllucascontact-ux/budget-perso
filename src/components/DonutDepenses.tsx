/**
 * Donut de répartition des dépenses du mois par catégorie (SPEC-UI §3.4).
 * Le donut est toujours accompagné de sa légende-liste (mobile : la liste est
 * le composant principal). Part < 5 % regroupée en « Autres ».
 */
import { useMemo } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import type { DateISO, DonneesComplete, MoisISO } from '../types';
import { estDansMois, parseDate } from '../engine/dates';
import { sommeMontants } from '../engine/money';
import { formatMontant, formatMois, formatPourcent } from '../format';
import { COULEUR_AUTRES, couleurCategorie, jetonsGraphique } from '../couleurs';
import { useReducedMotion, useTheme } from '../theme';

const SEUIL_GROUPEMENT = 0.05;

interface PartCategorie {
  nom: string;
  valeur: number;
  couleur: string;
  estAutres: boolean;
}

export interface DonutDepensesProps {
  donnees: DonneesComplete;
  /** Période : un mois précis… */
  mois?: MoisISO;
  /** …ou une année civile entière. */
  annee?: number;
}

export function DonutDepenses({ donnees, mois, annee }: DonutDepensesProps) {
  const { themeEffectif } = useTheme();
  const animationReduite = useReducedMotion();
  const jetons = jetonsGraphique(themeEffectif === 'sombre');

  const dansPeriode = (d: DateISO): boolean =>
    annee !== undefined ? parseDate(d).an === annee : mois !== undefined && estDansMois(d, mois);
  const libellePeriode = annee !== undefined ? `de l’année ${annee}` : mois !== undefined ? `de ${formatMois(mois)}` : '';

  const { parts, total } = useMemo<{ parts: PartCategorie[]; total: number }>(() => {
    const nomCategorie = new Map(donnees.categories.map((c) => [c.id, c.nom]));
    const totaux = new Map<string, number>();
    for (const d of donnees.depenses) {
      if (!dansPeriode(d.date_depense)) continue;
      totaux.set(d.categorie_id, (totaux.get(d.categorie_id) ?? 0) + d.montant);
    }
    const totalMois = sommeMontants([...totaux.values()]);
    const triees = [...totaux.entries()]
      .map(([id, valeur]) => ({ nom: nomCategorie.get(id) ?? 'Sans catégorie', valeur }))
      .sort((a, b) => b.valeur - a.valeur);

    const seuil = totalMois * SEUIL_GROUPEMENT;
    let totalAutres = 0;
    const principales: Array<{ nom: string; valeur: number }> = [];
    for (const ligne of triees) {
      if (ligne.valeur < seuil) {
        totalAutres += ligne.valeur;
      } else {
        principales.push(ligne);
      }
    }
    const avecCouleurs: PartCategorie[] = principales.map((l, i) => ({
      ...l,
      couleur: couleurCategorie(i),
      estAutres: false,
    }));
    if (totalAutres > 0) {
      avecCouleurs.push({ nom: 'Autres', valeur: totalAutres, couleur: COULEUR_AUTRES, estAutres: true });
    }
    return { parts: avecCouleurs, total: totalMois };
  }, [donnees, mois, annee]);

  if (total <= 0) {
    return (
      <p className="flex h-[180px] items-center justify-center text-sm text-text-muted lg:h-[240px]">
        Aucune dépense enregistrée {libellePeriode !== '' ? libellePeriode : 'sur la période'}.
      </p>
    );
  }

  const resumeTexte =
    `Répartition des dépenses : ${parts
      .map((p) => `${p.nom} ${formatPourcent(p.valeur / total)}`)
      .join(', ')}.`;

  return (
    <figure role="img" aria-label={resumeTexte} className="m-0">
      <div className="relative mx-auto h-[160px] w-full max-w-[220px] lg:h-[240px] lg:max-w-[280px]">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={parts}
              dataKey="valeur"
              nameKey="nom"
              innerRadius="60%"
              outerRadius="85%"
              paddingAngle={1}
              stroke={jetons.surface}
              strokeWidth={2}
              isAnimationActive={!animationReduite}
              animationDuration={600}
            >
              {parts.map((p) => (
                <Cell key={p.nom} fill={p.couleur} />
              ))}
            </Pie>
            <Tooltip
              formatter={(valeur: unknown) => formatMontant(Number(valeur))}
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
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="tabular text-2xl font-bold text-text-main">{formatMontant(total)}</span>
          <span className="text-xs text-text-muted">dépenses {libellePeriode !== '' ? libellePeriode : ''}</span>
        </div>
      </div>

      {/* Légende-liste : composant principal sur mobile (§3.4) */}
      <figcaption className="mt-4 space-y-2">
        {parts.map((p) => (
          <div key={p.nom} className="flex items-center gap-2 text-sm">
            <span
              className="size-2.5 shrink-0 rounded-full"
              style={{ background: p.couleur }}
              aria-hidden="true"
            />
            <span className="flex-1 truncate text-text-main">{p.nom}</span>
            <span className="tabular text-text-muted">{formatMontant(p.valeur)}</span>
            <span className="tabular w-12 text-right text-text-muted">
              {formatPourcent(p.valeur / total)}
            </span>
          </div>
        ))}
      </figcaption>
    </figure>
  );
}
