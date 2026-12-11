/**
 * Écran Calendrier financier (SPEC-UI §4.7) — grille mensuelle alimentée par
 * les vraies tables d'échéances (sans double comptage §2.7), code couleur par
 * type et statut, journées à fortes charges (§4.3), détail par jour et
 * prochaines échéances tous types confondus.
 */
import { useMemo, useState } from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  PiggyBank,
  Receipt,
  TriangleAlert,
  TrendingDown,
  TrendingUp,
  X,
  type LucideIcon,
} from 'lucide-react';
import { IconButton } from '../components/Button';
import { Card } from '../components/Card';
import { Badge, type Ton } from '../components/Badge';
import { EmptyState } from '../components/EmptyState';
import { ListRow } from '../components/ListRow';
import { PageHeader } from '../components/PageHeader';
import { useDonnees } from '../donnees';
import { COULEUR_TYPE } from '../couleurs';
import type { DateISO } from '../types';
import {
  ajouteMoisAuMois,
  aujourdhui,
  dernierJourDuMoisISO,
  moisDe,
  parseDate,
  premierJourDuMois,
} from '../engine/dates';
import { formatDateAffichee, formatMois } from '../format';
import {
  joursFortes,
  mouvementsDuJour,
  mouvementsParJour,
  prochainesMouvements,
  type MouvementJour,
  type TypeMouvementJour,
} from './logiqueCalendrier';

const ICONE_TYPE: Record<TypeMouvementJour, LucideIcon> = {
  revenu: TrendingUp,
  depense: TrendingDown,
  charge: Receipt,
  credit: CreditCard,
  epargne: PiggyBank,
};

const LIBELLE_TYPE_COURT: Record<TypeMouvementJour, string> = {
  revenu: 'Revenu',
  depense: 'Dépense',
  charge: 'Charge',
  credit: 'Crédit',
  epargne: 'Épargne',
};

const TON_TYPE: Record<TypeMouvementJour, Ton> = {
  revenu: 'positif',
  depense: 'negatif',
  charge: 'warning',
  credit: 'prevu',
  epargne: 'info',
};

const JOURS_SEMAINE = ['Lu', 'Ma', 'Me', 'Je', 'Ve', 'Sa', 'Di'];

/** Lundi = 0 … dimanche = 6. */
function jourDeSemaine(jour: DateISO): number {
  const { an, mois, jour: j } = parseDate(jour);
  return (new Date(Date.UTC(an, mois - 1, j)).getUTCDay() + 6) % 7;
}

export function EcranCalendrier() {
  const { donnees } = useDonnees();
  const [moisAffiche, setMoisAffiche] = useState(moisDe(aujourdhui()));
  const [jourSelectionne, setJourSelectionne] = useState<string | null>(null);

  const debutMois = premierJourDuMois(moisAffiche);
  const finMois = dernierJourDuMoisISO(moisAffiche);
  const nbJours = parseDate(finMois).jour;
  const decalage = jourDeSemaine(debutMois);

  const parJour = useMemo(
    () => mouvementsParJour(donnees, debutMois, finMois),
    [donnees, debutMois, finMois],
  );
  const joursFortesDuMois = useMemo(
    () => joursFortes(donnees, { debut: debutMois, fin: finMois, moisCourant: moisAffiche }),
    [donnees, debutMois, finMois, moisAffiche],
  );
  const prochaines = useMemo(
    () => prochainesMouvements(donnees, aujourdhui(), 15),
    [donnees],
  );

  const details = jourSelectionne === null ? [] : mouvementsDuJour(donnees, jourSelectionne);

  return (
    <div className="animate-ecran">
      <PageHeader titre="Calendrier" />
      <main className="mx-auto max-w-[1120px] space-y-4 px-4 pb-24 lg:space-y-6 lg:px-8 lg:pb-8">
        {/* Navigation mensuelle */}
        <div className="flex items-center justify-between gap-2">
          <IconButton
            icone={ChevronLeft}
            label="Mois précédent"
            onClick={() => {
              setMoisAffiche(ajouteMoisAuMois(moisAffiche, -1));
              setJourSelectionne(null);
            }}
          />
          <h2 className="min-w-40 text-center text-xl font-semibold capitalize text-text-main lg:text-2xl">
            {formatMois(moisAffiche)}
          </h2>
          <IconButton
            icone={ChevronRight}
            label="Mois suivant"
            onClick={() => {
              setMoisAffiche(ajouteMoisAuMois(moisAffiche, 1));
              setJourSelectionne(null);
            }}
          />
        </div>

        {/* Grille mensuelle (§4.7 — compacte à 360 px) */}
        <Card as="section" className="!p-2 lg:!p-4">
          <div className="grid grid-cols-7 gap-1" role="grid" aria-label={`Calendrier de ${formatMois(moisAffiche)}`}>
            {JOURS_SEMAINE.map((j) => (
              <div key={j} className="py-1 text-center text-xs font-semibold uppercase text-text-muted">
                {j}
              </div>
            ))}
            {Array.from({ length: decalage }, (_, i) => (
              <div key={`vide-${i}`} aria-hidden="true" />
            ))}
            {Array.from({ length: nbJours }, (_, i) => {
              const jour = `${moisAffiche}-${String(i + 1).padStart(2, '0')}`;
              const mouvements = parJour.get(jour) ?? [];
              const fort = joursFortesDuMois.has(jour);
              const aujourdhuiJour = jour === aujourdhui();
              const selectionne = jour === jourSelectionne;
              return (
                <button
                  key={jour}
                  type="button"
                  aria-label={`${formatDateAffichee(jour)} : ${mouvements.length} mouvement(s)${fort ? ', journée à forte charge' : ''}`}
                  aria-pressed={selectionne}
                  onClick={() => setJourSelectionne(selectionne ? null : jour)}
                  className={[
                    'flex min-h-12 flex-col items-center justify-start gap-0.5 rounded-lg border-2 px-0.5 py-1',
                    'transition-colors duration-150 focus-visible:shadow-focus focus-visible:outline-none lg:min-h-16',
                    selectionne
                      ? 'border-primary-500 bg-primary-50 dark:bg-primary-500/15'
                      : fort
                        ? 'border-[var(--ton-avertissement)] bg-warning-100/40'
                        : aujourdhuiJour
                          ? 'border-primary-500'
                          : 'border-transparent hover:bg-black/5 dark:hover:bg-white/5',
                  ].join(' ')}
                >
                  <span
                    className={[
                      'tabular text-xs font-medium lg:text-sm',
                      aujourdhuiJour ? 'text-primary-500' : 'text-text-main',
                    ].join(' ')}
                  >
                    {i + 1}
                  </span>
                  <span className="flex flex-wrap items-center justify-center gap-0.5">
                    {mouvements.slice(0, 3).map((m) => (
                      <span
                        key={m.id}
                        aria-hidden="true"
                        className="size-2 rounded-full lg:size-2.5"
                        style={
                          m.statut === 'paye'
                            ? { backgroundColor: COULEUR_TYPE[m.type] }
                            : {
                                backgroundColor: 'transparent',
                                boxShadow: `inset 0 0 0 1.5px ${COULEUR_TYPE[m.type]}`,
                              }
                        }
                      />
                    ))}
                    {mouvements.length > 3 && (
                      <span className="text-[10px] text-text-muted lg:text-xs">+{mouvements.length - 3}</span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Légende (§4.7) */}
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border pt-3 text-xs text-text-muted">
            {(Object.keys(ICONE_TYPE) as TypeMouvementJour[]).map((type) => (
              <span key={type} className="inline-flex items-center gap-1">
                <span className="size-2.5 rounded-full" style={{ backgroundColor: COULEUR_TYPE[type] }} aria-hidden="true" />
                {LIBELLE_TYPE_COURT[type]}
              </span>
            ))}
            <span className="inline-flex items-center gap-1">
              <span className="size-2.5 rounded-full bg-transparent ring-1 ring-inset ring-neutral-400" aria-hidden="true" />
              À payer / prévu
            </span>
            <span className="inline-flex items-center gap-1">
              <TriangleAlert className="size-3.5 text-[var(--ton-avertissement)]" aria-hidden="true" />
              Journée à forte charge (§4.3)
            </span>
          </div>
        </Card>

        {/* Détail du jour sélectionné */}
        {jourSelectionne !== null && (
          <div aria-live="polite">
            <Card as="section">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-lg font-semibold text-text-main">
                {formatDateAffichee(jourSelectionne)}
                {joursFortesDuMois.has(jourSelectionne) && (
                  <Badge ton="warning" className="ml-2">
                    Forte charge
                  </Badge>
                )}
              </h2>
              <IconButton
                icone={X}
                label="Fermer le détail"
                onClick={() => setJourSelectionne(null)}
                taille="sm"
              />
            </div>
            {details.length === 0 ? (
              <p className="py-4 text-sm text-text-muted">Aucun mouvement prévu ce jour-là.</p>
            ) : (
              <ul className="divide-y divide-neutral-100 dark:divide-white/5">
                {details.map((m) => (
                  <li key={m.id}>
                    <ListRow
                      icone={ICONE_TYPE[m.type]}
                      ton={TON_TYPE[m.type]}
                      titre={m.libelle}
                      meta={LIBELLE_TYPE_COURT[m.type]}
                      montant={m.montant}
                      sens={m.sens === 'entree' ? 'positif' : m.sens === 'sortie' ? 'negatif' : 'neutre'}
                      badge={badgeStatut(m)}
                    />
                  </li>
                ))}
              </ul>
            )}
            </Card>
          </div>
        )}

        {/* Prochaines échéances (§4.7) */}
        <Card as="section">
          <h2 className="mb-3 text-lg font-semibold text-text-main">Prochaines échéances</h2>
          {prochaines.length === 0 ? (
            <EmptyState
              icone={CalendarDays}
              titre="Aucune échéance à venir"
              description="Vos revenus, charges, crédits et dépenses prévus apparaîtront ici."
            />
          ) : (
            <ul className="divide-y divide-neutral-100 dark:divide-white/5">
              {prochaines.map((m) => (
                <li key={m.id}>
                  <ListRow
                    icone={ICONE_TYPE[m.type]}
                    ton={TON_TYPE[m.type]}
                    titre={m.libelle}
                    meta={`${formatDateAffichee(m.date)} · ${LIBELLE_TYPE_COURT[m.type]}`}
                    montant={m.montant}
                    sens={m.sens === 'entree' ? 'positif' : m.sens === 'sortie' ? 'negatif' : 'neutre'}
                    badge={badgeStatut(m)}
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

function badgeStatut(m: MouvementJour): { texte: string; ton: Ton } {
  if (m.statut === 'paye') return { texte: 'Payé', ton: 'positif' };
  if (m.type === 'revenu') return { texte: 'À recevoir', ton: 'prevu' };
  if (m.type === 'epargne') return { texte: 'Prévu', ton: 'info' };
  return { texte: 'À payer', ton: 'warning' };
}
