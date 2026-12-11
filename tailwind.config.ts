import type { Config } from 'tailwindcss';

// Configuration Tailwind — mapping direct des jetons SPEC-UI §1.9.
// Les surfaces/thèmes sombres passent par les variables CSS --surface/--bg/--border/
// --text-main/--text-muted (définies dans src/index.css), cf. SPEC-UI §1.2 et §10.
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        primary: {
          50: '#EEF4FF',
          100: '#DCE7FF',
          200: '#BCD0FF',
          300: '#8FAEFF',
          400: '#5B85F7',
          500: '#3B63E0',
          600: '#2E4FC7',
          700: '#253FA3',
          800: '#1F3482',
        },
        positive: { 100: '#DCFCE7', 500: '#16A34A', 600: '#15803D' },
        negative: { 100: '#FEE2E2', 500: '#DC2626', 600: '#B91C1C' },
        warning: { 100: '#FEF3C7', 500: '#D97706' },
        info: { 100: '#CFFAFE', 500: '#0891B2' },
        neutral: {
          0: '#FFFFFF',
          50: '#F8FAFC',
          100: '#F1F5F9',
          200: '#E2E8F0',
          300: '#CBD5E1',
          400: '#94A3B8',
          500: '#64748B',
          600: '#475569',
          700: '#334155',
          800: '#1E293B',
          900: '#0F172A',
        },
        cat: {
          1: '#3B63E0',
          2: '#16A34A',
          3: '#D97706',
          4: '#7C3AED',
          5: '#0891B2',
          6: '#DB2777',
          7: '#65A30D',
          8: '#EA580C',
        },
        surface: 'var(--surface)',
        bg: 'var(--bg)',
        border: 'var(--border)',
        'text-main': 'var(--text-main)',
        'text-muted': 'var(--text-muted)',
      },
      boxShadow: {
        focus: '0 0 0 3px rgba(59,99,224,0.35)',
      },
      borderRadius: {
        xl: '12px',
        '2xl': '16px',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', '"Segoe UI"', 'Roboto', 'sans-serif'],
      },
      screens: {
        xs: '400px',
        sm: '640px',
        md: '768px',
        lg: '1024px',
        xl: '1280px',
        '2xl': '1536px',
      },
    },
  },
  plugins: [],
} satisfies Config;
