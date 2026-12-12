/**
 * Règle de datage des paiements (mission « règle de datage du solde ») :
 * la date de paiement par défaut d'une opération payée est LA DATE DE
 * L'OPÉRATION (jamais « aujourd'hui ») ; elle se resynchronise quand la date
 * de l'opération change, sauf saisie explicite de l'utilisateur (paiement
 * tardif réel, §3.1).
 */
import type { DateISO } from '../types';

/**
 * Date de paiement initiale d'un formulaire :
 * `saisieUtilisateur` (date de paiement déjà enregistrée) si elle existe,
 * sinon la date de l'opération.
 */
export function datePaiementParDefaut(
  dateOperation: DateISO,
  saisieUtilisateur: DateISO | null | undefined,
): DateISO {
  return saisieUtilisateur ?? dateOperation;
}

/**
 * Date de paiement à afficher après un changement de la date de l'opération :
 * resynchronisée sur celle-ci, sauf si l'utilisateur a explicitement saisi une
 * date de paiement (`touchee = true` — y compris une date antérieure ou
 * postérieure réelle).
 */
export function resynchroniseDatePaiement(options: {
  dateOperation: DateISO;
  datePaiement: DateISO | '';
  touchee: boolean;
}): DateISO | '' {
  if (options.touchee) return options.datePaiement;
  return options.dateOperation;
}

/** Date de paiement envoyée à la persistance (jamais vide pour un payé). */
export function datePaiementSoumise(
  datePaiement: DateISO | '',
  dateOperation: DateISO,
): DateISO {
  return datePaiement === '' ? dateOperation : datePaiement;
}
