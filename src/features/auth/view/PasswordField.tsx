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
    <div className="flex flex-col gap-1.5 w-full">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-[13px] font-semibold text-ink">
          {label}
        </label>
        {labelAction}
      </div>

      <div
        className={`flex items-center ${
          compact ? 'h-11' : 'h-12'
        } rounded-xl border bg-surface transition-colors duration-150 focus-within:bg-surface-lowest focus-within:ring-2 ${
          hasError
            ? 'border-error focus-within:border-error focus-within:ring-error/20'
            : 'border-outline-variant hover:border-outline focus-within:border-primary focus-within:ring-primary/20'
        }`}
      >
        <span className="pl-3.5 text-ink-muted shrink-0" aria-hidden="true">
          <Lock className="w-[18px] h-[18px]" />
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
          className="mr-1.5 inline-flex items-center justify-center w-9 h-9 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-container transition-colors duration-150 cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          {visible ? (
            <EyeOff className="w-[18px] h-[18px]" aria-hidden="true" />
          ) : (
            <Eye className="w-[18px] h-[18px]" aria-hidden="true" />
          )}
        </button>
      </div>

      {capsLockOn && (
        <div
          role="status"
          aria-live="polite"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 mt-0.5"
        >
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Tenés Bloq Mayús activado</span>
        </div>
      )}

      {statusHint}
    </div>
  );
}
