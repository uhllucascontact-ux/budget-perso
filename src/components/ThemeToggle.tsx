/**
 * Bascule de thème clair/sombre (SPEC-UI §1.2, §4.10).
 */
import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../theme';
import { IconButton } from './Button';

export function ThemeToggle({ className = '' }: { className?: string }) {
  const { themeEffectif, basculeTheme } = useTheme();
  const sombre = themeEffectif === 'sombre';
  return (
    <IconButton
      icone={sombre ? Sun : Moon}
      label={sombre ? 'Activer le thème clair' : 'Activer le thème sombre'}
      onClick={basculeTheme}
      className={className}
    />
  );
}
