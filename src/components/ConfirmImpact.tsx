/**
 * Confirmation de changement de statut payé/à payer avec impact chiffré
 * (mission « sécurisation ») : l'annonce « Votre solde passera de X € à Y € »
 * provient TOUJOURS du moteur (`simuleChangementStatut`/`simuleAjout`, D4) —
 * jamais d'une estimation. Bouton explicite + « Retour ».
 */
import type { ReactNode } from 'react';
import { formatDateAffichee, formatMontant } from '../format';
import type { ImpactStatut } from '../impactStatut';
import { ConfirmDialog } from './Modal';

export interface ConfirmImpactProps {
  ouvert: boolean;
  onFermer: () => void;
  /** Titre du dialog, ex. « Marquer cette dépense payée ? ». */
  titre: string;
  /** Nom de l'opération concernée. */
  libelle: string;
  /** Montant de l'opération (résumé visuel). */
  montant: number;
  impact: ImpactStatut;
  /** Bouton explicite : « Marquer payée » / « Marquer à payer »… */
  libelleConfirmer: string;
  onConfirmer: () => void;
  /** Note complémentaire (ex. D2 pour l'épargne). */
  note?: string;
  children?: ReactNode;
}

export function ConfirmImpact({
  ouvert,
  onFermer,
  titre,
  libelle,
  montant,
  impact,
  libelleConfirmer,
  onConfirmer,
  note,
  children,
}: ConfirmImpactProps) {
  const annonce =
    impact.dejaIncluse === true
      ? `Déjà incluse dans votre solde de référence (au ${
          impact.dateReference !== undefined ? formatDateAffichee(impact.dateReference) : '—'
        }) — votre solde ne changera pas.`
      : impact.sansImpact
        ? `Votre solde reste inchangé (${formatMontant(impact.soldeAvant)}).`
        : `Votre solde passera de ${formatMontant(impact.soldeAvant)} à ${formatMontant(impact.soldeApres)}.`;

  return (
    <ConfirmDialog
      ouvert={ouvert}
      onFermer={onFermer}
      titre={titre}
      description={annonce}
      libelleAnnuler="Retour"
      libelleConfirmer={libelleConfirmer}
      onConfirmer={onConfirmer}
    >
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-3 rounded-lg border border-border p-3">
          <p className="font-medium text-text-main">{libelle}</p>
          <p className="tabular font-semibold text-text-main">{formatMontant(montant)}</p>
        </div>
        {note !== undefined && <p className="text-sm text-text-muted">{note}</p>}
        {children}
      </div>
    </ConfirmDialog>
  );
}
