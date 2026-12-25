import type { KeyboardEvent, ReactNode } from 'react';
import { AlertTriangle, Eye, EyeOff, Lock } from 'lucide-react';

interface PasswordFieldProps {
  id: string;
  name?: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  visible: boolean;
  onToggleVisible: () => void;
  placeholder?: string;
  autoComplete?: string;
  capsLockOn?: boolean;
  onKeyCheck?: (e: KeyboardEvent<HTMLInputElement>) => void;
  labelAction?: ReactNode;
  statusHint?: ReactNode;
  hasError?: boolean;
  compact?: boolean;
  tabIndex?: number;
}

export default function PasswordField({
  id,
  name,
  label,
  value,
  onChange,
  visible,
  onToggleVisible,
  placeholder = 'Ingresá tu contraseña…',
  autoComplete,
  capsLockOn = false,
  onKeyCheck,
  labelAction,
  statusHint,
  hasError = false,
  compact = false,
  tabIndex,
}: PasswordFieldProps) {
  return (
    <div className="password-field flex flex-col gap-1.5 w-full">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-[13px] font-medium text-ink">
          {label}
        </label>
        {labelAction}
      </div>

      <div
        className={`password-control flex items-center ${
          compact ? 'h-10' : 'h-11'
        } rounded-xl border bg-surface transition-[border-color,background-color,box-shadow] duration-150 focus-within:bg-surface-lowest ${
          hasError
            ? 'border-error focus-within:border-error focus-within:ring-2 focus-within:ring-error/15'
            : 'border-ink/[0.09] hover:border-ink/25 focus-within:border-ink focus-within:ring-2 focus-within:ring-primary/15'
        }`}
      >
        <span className="pl-3.5 text-ink-muted shrink-0" aria-hidden="true">
          <Lock className="w-4 h-4" />
        </span>

        <input
          id={id}
          name={name ?? id}
          type={visible ? 'text' : 'password'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyUp={onKeyCheck}
          onKeyDown={onKeyCheck}
          placeholder={placeholder}
          autoComplete={autoComplete}
          required
          spellCheck={false}
          aria-invalid={hasError || undefined}
          tabIndex={tabIndex}
          className="flex-1 min-w-0 h-full px-3 bg-transparent text-sm text-ink placeholder:text-outline focus-visible:outline-none"
        />

        <button
          type="button"
          onClick={onToggleVisible}
          tabIndex={tabIndex}
          aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
          aria-pressed={visible}
          className="mr-1.5 inline-flex items-center justify-center w-8 h-8 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-low transition-colors duration-150 cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          {visible ? (
            <EyeOff className="w-4 h-4" aria-hidden="true" />
          ) : (
            <Eye className="w-4 h-4" aria-hidden="true" />
          )}
        </button>
      </div>

      {capsLockOn && (
        <div
          role="status"
          aria-live="polite"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 mt-0.5"
        >
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Tenés Bloq Mayús activado</span>
        </div>
      )}

      {statusHint}
    </div>
  );
}
