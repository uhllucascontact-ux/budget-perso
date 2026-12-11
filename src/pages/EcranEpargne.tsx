/**
 * Écran Épargne & objectifs (SPEC-UI §4.9) — synthèse E (§3.8), cartes
 * d'objectifs avec progression (§2.4), versements/retraits rapides (§1.11),
 * historique des mouvements. D2 : aucun mouvement ne touche le solde S.
 */
import { useMemo, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, Pencil, PiggyBank, Plus, Target } from 'lucide-react';
import { Button, IconButton } from '../components/Button';
import { Card } from '../components/Card';
import { Badge } from '../components/Badge';
import { EmptyState } from '../components/EmptyState';
import { ListRow } from '../components/ListRow';
import { PageHeader } from '../components/PageHeader';
import { ProgressBar } from '../components/ProgressBar';
import { useDonnees } from '../donnees';
import { useFormulaires } from '../formulaires';
import { calculeEpargne, calculeProgressionObjectif } from '../engine/dashboard';
import { formatDateAffichee, formatMontant, formatPourcent } from '../format';
import type { MouvementEpargne } from '../types';

export function EcranEpargne() {
  const { donnees } = useDonnees();
  const { ouvreObjectif, ouvreMouvement } = useFormulaires();
  const [afficherTousMouvements, setAfficherTousMouvements] = useState(false);

  const totalEpargne = calculeEpargne(donnees);
  const objectifGlobal = donnees.objectifs_epargne.reduce((s, o) => s + o.cible, 0);
  const tauxGlobal = objectifGlobal > 0 ? Math.min(1, totalEpargne / objectifGlobal) : 0;

  const mouvements = useMemo(
    () =>
      [...donnees.mouvements_epargne].sort((a, b) =>
        a.date_mouvement < b.date_mouvement ? 1 : a.date_mouvement > b.date_mouvement ? -1 : 0,
      ),
    [donnees.mouvements_epargne],
  );
  const mouvementsAffiches = afficherTousMouvements ? mouvements : mouvements.slice(0, 8);

  const libelleObjectif = useMemo(
    () => new Map(donnees.objectifs_epargne.map((o) => [o.id, o.libelle])),
    [donnees.objectifs_epargne],
  );

  return (
    <div className="animate-ecran">
      <PageHeader
        titre="Épargne"
        actions={
          <>
            <Button
              taille="sm"
              iconeGauche={Plus}
              onClick={() => ouvreObjectif()}
              className="hidden lg:inline-flex"
            >
              Nouvel objectif
            </Button>
            <IconButton
              icone={Plus}
              label="Ajouter un objectif"
              onClick={() => ouvreObjectif()}
              className="lg:hidden"
            />
          </>
        }
      />
      <main className="mx-auto max-w-[1120px] space-y-4 px-4 pb-24 lg:space-y-6 lg:px-8 lg:pb-8">
        {/* Synthèse (§4.9 bloc 2) */}
        <Card as="section">
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <p className="text-sm text-text-muted">
              Total épargné :{' '}
              <span className="tabular text-lg font-bold text-[var(--ton-positif)]">
                {formatMontant(totalEpargne)}
              </span>
            </p>
            <p className="text-sm text-text-muted">
              Objectif global :{' '}
              <span className="tabular font-medium text-text-main">{formatMontant(objectifGlobal)}</span>
            </p>
            <p className="text-sm text-text-muted">
              Taux : <span className="tabular font-medium text-text-main">{formatPourcent(tauxGlobal)}</span>
            </p>
          </div>
          {objectifGlobal > 0 && (
            <ProgressBar
              valeur={Math.max(0, totalEpargne)}
              maximum={objectifGlobal}
              label="Progression vers l’objectif global"
              className="mt-3"
            />
          )}
          <p className="mt-2 text-xs text-text-muted">
            D2 : l’épargne ne déplace jamais d’argent du compte bancaire — elle est déduite de votre
            argent dépensable (D = A − E).
          </p>
        </Card>

        {/* Cartes objectifs (§4.9 bloc 3) */}
        <section aria-label="Objectifs d’épargne" className="space-y-4">
          <h2 className="text-lg font-semibold text-text-main">Objectifs</h2>
          {donnees.objectifs_epargne.length === 0 ? (
            <EmptyState
              icone={Target}
              titre="Aucun objectif pour l’instant"
              description="Créez un objectif (vacances, fonds de sécurité…) et suivez votre progression."
              action={
                <Button variante="primaire" iconeGauche={Plus} onClick={() => ouvreObjectif()}>
                  Ajouter un objectif
                </Button>
              }
            />
          ) : (
            <ul className="space-y-4">
              {donnees.objectifs_epargne.map((objectif) => {
                const progression = calculeProgressionObjectif(objectif.id, donnees, objectif.cible);
                const epargne = progression * objectif.cible;
                const reste = Math.max(0, objectif.cible - epargne);
                const atteint = progression >= 1;
                return (
                  <li key={objectif.id}>
                    <Card as="article">
                      <div className="flex items-start gap-3">
                        <button
                          type="button"
                          onClick={() => ouvreObjectif(objectif)}
                          className="min-w-0 flex-1 rounded-lg text-left focus-visible:shadow-focus focus-visible:outline-none"
                        >
                          <p className="flex flex-wrap items-center gap-2">
                            <span className="text-base font-semibold text-text-main">{objectif.libelle}</span>
                            {atteint && <Badge ton="positif">Atteint</Badge>}
                          </p>
                          <p className="mt-1 text-sm text-text-muted">
                            <span className="tabular font-semibold text-text-main">
                              {formatMontant(epargne)}
                            </span>{' '}
                            / <span className="tabular">{formatMontant(objectif.cible)}</span>
                            {' · reste '}
                            <span className="tabular">{formatMontant(reste)}</span>
                          </p>
                          <ProgressBar
                            valeur={epargne}
                            maximum={objectif.cible}
                            label={`Progression de l’objectif ${objectif.libelle}`}
                            className="mt-2"
                          />
                          <p className="mt-1 text-xs text-text-muted">
                            {objectif.echeance_cible !== null
                              ? `Date souhaitée : ${formatDateAffichee(objectif.echeance_cible)}`
                              : 'Aucune date souhaitée'}
                          </p>
                        </button>
                        <div className="flex flex-col items-center gap-1">
                          <IconButton
                            icone={Pencil}
                            label={`Modifier l’objectif ${objectif.libelle}`}
                            onClick={() => ouvreObjectif(objectif)}
                            taille="sm"
                          />
                        </div>
                      </div>
                      <div className="mt-4 flex flex-col gap-2 border-t border-border pt-4 sm:flex-row">
                        <Button
                          variante="positif"
                          taille="sm"
                          iconeGauche={ArrowUpRight}
                          onClick={() => ouvreMouvement(null, objectif.id, 'versement')}
                          className="w-full sm:w-auto"
                        >
                          Verser
                        </Button>
                        <Button
                          variante="secondaire"
                          taille="sm"
                          iconeGauche={ArrowDownRight}
                          onClick={() => ouvreMouvement(null, objectif.id, 'retrait')}
                          className="w-full sm:w-auto"
                        >
                          Retirer
                        </Button>
                      </div>
                    </Card>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Historique (§4.9) */}
        <section aria-label="Historique des mouvements">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-lg font-semibold text-text-main">Historique des mouvements</h2>
            <Button
              variante="secondaire"
              taille="sm"
              iconeGauche={Plus}
              onClick={() => ouvreMouvement()}
            >
              Mouvement
            </Button>
          </div>
          {mouvements.length === 0 ? (
            <EmptyState
              icone={PiggyBank}
              titre="Aucun mouvement pour l’instant"
              description="Vos versements et retraits d’épargne apparaîtront ici."
            />
          ) : (
            <>
              <ul className="divide-y divide-neutral-100 dark:divide-white/5">
                {mouvementsAffiches.map((m: MouvementEpargne) => (
                  <li key={m.id}>
                    <ListRow
                      icone={m.type === 'versement' ? ArrowUpRight : ArrowDownRight}
                      ton={m.type === 'versement' ? 'positif' : 'negatif'}
                      titre={m.libelle ?? (m.type === 'versement' ? 'Versement' : 'Retrait')}
                      meta={`${formatDateAffichee(m.date_mouvement)}${
                        m.objectif_id !== null
                          ? ` · ${libelleObjectif.get(m.objectif_id) ?? 'Objectif supprimé'}`
                          : ' · Sans objectif'
                      }`}
                      montant={m.montant}
                      sens={m.type === 'versement' ? 'positif' : 'negatif'}
                      badge={{ texte: m.type === 'versement' ? 'Versement' : 'Retrait', ton: m.type === 'versement' ? 'positif' : 'neutre' }}
                      onClick={() => ouvreMouvement(m)}
                    />
                  </li>
                ))}
              </ul>
              {mouvements.length > mouvementsAffiches.length && (
                <Button
                  variante="ghost"
                  pleineLargeur
                  onClick={() => setAfficherTousMouvements(true)}
                  className="mt-3"
                >
                  Charger plus ({mouvements.length - mouvementsAffiches.length} restants)
                </Button>
              )}
            </>
          )}
        </section>
      </main>
    </div>
  );
}
