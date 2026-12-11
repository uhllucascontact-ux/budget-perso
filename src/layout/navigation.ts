/**
 * Entrées de navigation (SPEC-UI §5.1) — partagées sidebar desktop et feuille « Plus ».
 */
import {
  CalendarDays,
  ChartColumn,
  CreditCard,
  History,
  LayoutDashboard,
  PiggyBank,
  Receipt,
  Settings,
  TrendingDown,
  TrendingUp,
  type LucideIcon,
} from 'lucide-react';

export interface EntreeNavigation {
  chemin: string;
  libelle: string;
  icone: LucideIcon;
}

export const ENTREES_NAVIGATION: readonly EntreeNavigation[] = [
  { chemin: '/', libelle: 'Tableau de bord', icone: LayoutDashboard },
  { chemin: '/revenus', libelle: 'Revenus', icone: TrendingUp },
  { chemin: '/depenses', libelle: 'Dépenses', icone: TrendingDown },
  { chemin: '/charges', libelle: 'Charges', icone: Receipt },
  { chemin: '/credits', libelle: 'Crédits', icone: CreditCard },
  { chemin: '/calendrier', libelle: 'Calendrier', icone: CalendarDays },
  { chemin: '/journal', libelle: 'Journal', icone: History },
  { chemin: '/stats', libelle: 'Statistiques', icone: ChartColumn },
  { chemin: '/epargne', libelle: 'Épargne', icone: PiggyBank },
  { chemin: '/parametres', libelle: 'Paramètres', icone: Settings },
];
