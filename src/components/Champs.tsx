/**
 * Champs de formulaire (SPEC-UI §2.2).
 * Structure commune : label visible → champ (44 px, 16 px) → aide → erreur
 * (`aria-invalid` + `aria-describedby`). Saisie montant au format FR (virgule).
 */
import {
  useEffect,
  useId,
  useRef,
  useState,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { AlertCircle } from 'lucide-react';
import type { DateISO, FrequenceUnite } from '../types';

const CLASSES_CHAMP =
  'h-11 w-full rounded-lg border border-border bg-surface px-3 text-base text-text-main ' +
  'placeholder:text-neutral-400 focus:border-primary-500 focus:shadow-focus focus:outline-none ' +
  'disabled:cursor-not-allowed disabled:bg-neutral-100 disabled:text-neutral-400';

function MessageErreur({ id, message }: { id: string; message: string }) {
  return (
    <p id={id} className="mt-1 flex items-center gap-1 text-sm text-negative-500">
      <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
      {message}
    </p>
  );
}

interface ChampBaseProps {
  label: string;
  aide?: ReactNode;
  erreur?: string;
  className?: string;
}

function Champ({
  label,
  aide,
  erreur,
  className = '',
  id,
  children,
}: ChampBaseProps & { id: string; children: (ids: { aideId: string; erreurId: string; describedBy: string | undefined }) => ReactNode }) {
  const aideId = `${id}-aide`;
  const erreurId = `${id}-erreur`;
  const describedBy = [aide !== undefined ? aideId : null, erreur !== undefined ? erreurId : null]
    .filter((v): v is string => v !== null)
    .join(' ');
  return (
    <div className={['flex flex-col', className].join(' ')}>
      <label htmlFor={id} className="mb-1.5 text-sm font-medium text-text-main">
        {label}
      </label>
      {children({ aideId, erreurId, describedBy: describedBy === '' ? undefined : describedBy })}
      {aide !== undefined && (
        <p id={aideId} className="mt-1 text-sm text-text-muted">
          {aide}
        </p>
      )}
      {erreur !== undefined && <MessageErreur id={erreurId} message={erreur} />}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Texte
// ---------------------------------------------------------------------------

export interface TextInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id'>, ChampBaseProps {}

export function TextInput({ label, aide, erreur, className, ...props }: TextInputProps) {
  const id = useId();
  return (
    <Champ label={label} aide={aide} erreur={erreur} className={className} id={id}>
      {({ describedBy }) => (
        <input
          id={id}
          className={CLASSES_CHAMP}
          aria-invalid={erreur !== undefined ? 'true' : undefined}
          aria-describedby={describedBy}
          {...props}
        />
      )}
    </Champ>
  );
}

export function NoteInput({
  label = 'Note',
  aide,
  erreur,
  className,
  rows = 3,
  ...props
}: ChampBaseProps & { rows?: number } & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'id' | 'rows'>) {
  const id = useId();
  return (
    <Champ label={label} aide={aide} erreur={erreur} className={className} id={id}>
      {({ describedBy }) => (
        <textarea
          id={id}
          rows={rows}
          className={`${CLASSES_CHAMP} h-auto py-2`}
          aria-invalid={erreur !== undefined ? 'true' : undefined}
          aria-describedby={describedBy}
          {...props}
        />
      )}
    </Champ>
  );
}

// ---------------------------------------------------------------------------
// Montant (format FR : virgule décimale)
// ---------------------------------------------------------------------------

/** « 1234,5 » → 1234.5 ; « » → null ; texte invalide → null. */
export function parseMontantSaisi(texte: string): number | null {
  const normalise = texte.trim().replace(/\s/g, '').replace(',', '.');
  if (normalise === '') return null;
  if (!/^-?\d+(\.\d+)?$/.test(normalise)) return null;
  return Number(normalise);
}

export interface MontantInputProps extends ChampBaseProps {
  valeur: number | null;
  onValeur: (valeur: number | null) => void;
  placeholder?: string;
  disabled?: boolean;
}

export function MontantInput({
  label = 'Montant (€)',
  aide,
  erreur,
  className,
  valeur,
  onValeur,
  placeholder = '0,00',
  disabled = false,
}: MontantInputProps) {
  const id = useId();
  const champRef = useRef<HTMLInputElement | null>(null);
  const [texte, setTexte] = useState<string>(valeur === null ? '' : String(valeur).replace('.', ','));

  // Resynchronisation quand la valeur change en externe (pré-remplissage à
  // l'édition), sans perturber la saisie en cours (champ focalisé).
  useEffect(() => {
    const champ = champRef.current;
    if (champ !== null && document.activeElement === champ) return;
    setTexte(valeur === null ? '' : String(valeur).replace('.', ','));
  }, [valeur]);

  return (
    <Champ label={label} aide={aide} erreur={erreur} className={className} id={id}>
      {({ describedBy }) => (
        <div className="relative">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-base text-text-muted"
          >
            €
          </span>
          <input
            id={id}
            ref={champRef}
            type="text"
            inputMode="decimal"
            autoComplete="off"
            disabled={disabled}
            placeholder={placeholder}
            value={texte}
            onChange={(e) => {
              const brut = e.target.value;
              setTexte(brut);
              onValeur(parseMontantSaisi(brut));
            }}
            onBlur={() => {
              const v = parseMontantSaisi(texte);
              if (v !== null) setTexte(String(v).replace('.', ','));
            }}
            className={`${CLASSES_CHAMP} tabular pl-8 text-right`}
            aria-invalid={erreur !== undefined ? 'true' : undefined}
            aria-describedby={describedBy}
          />
        </div>
      )}
    </Champ>
  );
}

// ---------------------------------------------------------------------------
// Date (format d'affichage jj/mm/aaaa, saisie native)
// ---------------------------------------------------------------------------

export interface DateInputProps extends ChampBaseProps {
  valeur: DateISO | '';
  onValeur: (valeur: DateISO | '') => void;
  disabled?: boolean;
}

export function DateInput({ label, aide, erreur, className, valeur, onValeur, disabled = false }: DateInputProps) {
  const id = useId();
  return (
    <Champ
      label={label}
      aide={aide ?? 'Format : jj/mm/aaaa'}
      erreur={erreur}
      className={className}
      id={id}
    >
      {({ describedBy }) => (
        <input
          id={id}
          type="date"
          disabled={disabled}
          value={valeur}
          onChange={(e) => onValeur(e.target.value)}
          className={`${CLASSES_CHAMP} tabular`}
          aria-invalid={erreur !== undefined ? 'true' : undefined}
          aria-describedby={describedBy}
        />
      )}
    </Champ>
  );
}

// ---------------------------------------------------------------------------
// Liste déroulante
// ---------------------------------------------------------------------------

export interface OptionSelect {
  value: string;
  label: string;
}

export interface SelectInputProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'id'>, ChampBaseProps {
  options: OptionSelect[];
  placeholder?: string;
}

export function SelectInput({ label, aide, erreur, className, options, placeholder, ...props }: SelectInputProps) {
  const id = useId();
  return (
    <Champ label={label} aide={aide} erreur={erreur} className={className} id={id}>
      {({ describedBy }) => (
        <select
          id={id}
          className={CLASSES_CHAMP}
          aria-invalid={erreur !== undefined ? 'true' : undefined}
          aria-describedby={describedBy}
          {...props}
        >
          {placeholder !== undefined && <option value="">{placeholder}</option>}
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      )}
    </Champ>
  );
}

// ---------------------------------------------------------------------------
// Fréquence (SPEC-UI §2.2 : presets + personnalisée)
// ---------------------------------------------------------------------------

export interface Frequence {
  unite: FrequenceUnite;
  valeur: number;
}

const PRESETS: Array<{ cle: string; label: string; freq: Frequence }> = [
  { cle: 'hebdo', label: 'Hebdomadaire', freq: { unite: 'semaines', valeur: 1 } },
  { cle: 'mensuelle', label: 'Mensuelle', freq: { unite: 'mois', valeur: 1 } },
  { cle: 'trimestrielle', label: 'Trimestrielle', freq: { unite: 'mois', valeur: 3 } },
  { cle: 'semestrielle', label: 'Semestrielle', freq: { unite: 'mois', valeur: 6 } },
  { cle: 'annuelle', label: 'Annuelle', freq: { unite: 'mois', valeur: 12 } },
];

function cleDeFrequence(f: Frequence): string {
  const preset = PRESETS.find((p) => p.freq.unite === f.unite && p.freq.valeur === f.valeur);
  return preset === undefined ? 'perso' : preset.cle;
}

export function FrequenceInput({
  label = 'Fréquence',
  aide,
  erreur,
  className,
  valeur,
  onValeur,
}: ChampBaseProps & { valeur: Frequence; onValeur: (f: Frequence) => void }) {
  const id = useId();
  const [personnalisee, setPersonnalisee] = useState(cleDeFrequence(valeur) === 'perso');
  const options: OptionSelect[] = [
    ...PRESETS.map((p) => ({ value: p.cle, label: p.label })),
    { value: 'perso', label: 'Personnalisée' },
  ];
  return (
    <Champ label={label} aide={aide} erreur={erreur} className={className} id={id}>
      {({ describedBy }) => (
        <div className="flex items-end gap-2">
          <select
            id={id}
            className={CLASSES_CHAMP}
            value={cleDeFrequence(valeur)}
            aria-describedby={describedBy}
            onChange={(e) => {
              const cle = e.target.value;
              setPersonnalisee(cle === 'perso');
              const preset = PRESETS.find((p) => p.cle === cle);
              if (preset !== undefined) onValeur(preset.freq);
            }}
          >
            {options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          {personnalisee && (
            <div className="flex items-end gap-2">
              <label className="flex flex-col">
                <span className="mb-1.5 text-sm font-medium text-text-main">Tous les</span>
                <input
                  type="number"
                  min={1}
                  step={1}
                  value={valeur.valeur}
                  onChange={(e) => onValeur({ ...valeur, valeur: Math.max(1, Math.trunc(Number(e.target.value) || 1)) })}
                  className={`${CLASSES_CHAMP} tabular w-20`}
                />
              </label>
              <SelectInput
                label="Unité"
                className="w-36"
                value={valeur.unite}
                onChange={(e) => onValeur({ ...valeur, unite: e.target.value as FrequenceUnite })}
                options={[
                  { value: 'jours', label: 'Jours' },
                  { value: 'semaines', label: 'Semaines' },
                  { value: 'mois', label: 'Mois' },
                ]}
              />
            </div>
          )}
        </div>
      )}
    </Champ>
  );
}

// ---------------------------------------------------------------------------
// Contrôle segmenté (statuts §2.2) et interrupteur
// ---------------------------------------------------------------------------

export interface OptionSegment<T extends string> {
  value: T;
  label: string;
}

export function SegmentedControl<T extends string>({
  label,
  options,
  valeur,
  onValeur,
  className = '',
}: {
  label: string;
  options: Array<OptionSegment<T>>;
  valeur: T;
  onValeur: (v: T) => void;
  className?: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className={['flex gap-2', className].join(' ')}>
      {options.map((o) => {
        const actif = o.value === valeur;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={actif}
            onClick={() => onValeur(o.value)}
            className={[
              'min-h-11 flex-1 rounded-lg px-3 text-sm font-medium transition-colors duration-150',
              'focus-visible:shadow-focus focus-visible:outline-none active:scale-[0.98]',
              actif
                ? 'bg-primary-500 text-white'
                : 'bg-neutral-100 text-neutral-700 dark:bg-white/5 dark:text-text-main',
            ].join(' ')}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function Switch({
  label,
  coche,
  onCoche,
  className = '',
}: {
  label: string;
  coche: boolean;
  onCoche: (v: boolean) => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={coche}
      aria-label={label}
      onClick={() => onCoche(!coche)}
      className={[
        'inline-flex h-11 w-11 items-center justify-center rounded-lg focus-visible:shadow-focus focus-visible:outline-none',
        className,
      ].join(' ')}
    >
      <span
        className={[
          'flex h-6 w-11 items-center rounded-full px-0.5 transition-colors duration-150',
          coche ? 'bg-primary-500' : 'bg-neutral-300',
        ].join(' ')}
      >
        <span
          className={[
            'size-5 rounded-full bg-white shadow-sm transition-transform duration-150',
            coche ? 'translate-x-5' : 'translate-x-0',
          ].join(' ')}
        />
      </span>
    </button>
  );
}
