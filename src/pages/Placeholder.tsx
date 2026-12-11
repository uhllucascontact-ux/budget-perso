/**
 * Écran placeholder — les écrans métier arrivent aux missions B et C.
 * État vide conforme SPEC-UI §2.9.
 */
import { useNavigate } from 'react-router-dom';
import type { LucideIcon } from 'lucide-react';
import { ArrowRight } from 'lucide-react';
import { Button } from '../components/Button';
import { EmptyState } from '../components/EmptyState';
import { PageHeader } from '../components/PageHeader';

export interface PlaceholderProps {
  titre: string;
  icone: LucideIcon;
  description: string;
}

export function Placeholder({ titre, icone, description }: PlaceholderProps) {
  const navigate = useNavigate();
  return (
    <div className="animate-ecran">
      <PageHeader titre={titre} sousTitre="Bientôt disponible" />
      <main className="mx-auto max-w-[1120px] px-4 pb-24 lg:px-8 lg:pb-8">
        <EmptyState
          icone={icone}
          titre={`${titre} — bientôt disponible`}
          description={description}
          action={
            <Button variante="primaire" iconeDroite={ArrowRight} onClick={() => navigate('/')}>
              Retour au tableau de bord
            </Button>
          }
        />
      </main>
    </div>
  );
}
