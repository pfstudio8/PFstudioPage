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
          compact ? 'h-10' : 'h-[46px]'
        } rounded-[11px] border bg-surface-lowest shadow-[0_1px_2px_rgba(16,25,48,0.03)] transition-[border-color,box-shadow] duration-150 ${
          hasError
            ? 'border-error focus-within:border-error focus-within:ring-3 focus-within:ring-error/12'
            : 'border-outline-variant hover:border-outline/75 focus-within:border-primary focus-within:ring-3 focus-within:ring-primary/11'
        }`}
      >
        <span className="pl-3.5 text-[#8896AE] shrink-0 transition-colors" aria-hidden="true">
          <Lock className="w-4 h-4" strokeWidth={1.65} />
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
          className="flex-1 min-w-0 h-full px-3 bg-transparent text-[14.5px] text-ink placeholder:text-[#66748E] focus-visible:outline-none"
        />

        <button
          type="button"
          onClick={onToggleVisible}
          tabIndex={tabIndex}
          aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
          aria-pressed={visible}
          className="mr-1 inline-flex items-center justify-center w-9 h-9 rounded-lg text-[#7A88A1] hover:text-ink hover:bg-surface-low active:scale-[0.94] transition-[color,background-color,transform] duration-150 ease-[var(--ease-out)] cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          {visible ? (
            <EyeOff className="w-4 h-4" strokeWidth={1.7} aria-hidden="true" />
          ) : (
            <Eye className="w-4 h-4" strokeWidth={1.7} aria-hidden="true" />
          )}
        </button>
      </div>

      {capsLockOn && (
        <div
          role="status"
          aria-live="polite"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200/80 rounded-lg px-2.5 py-1 mt-0.5 self-start"
        >
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Bloq Mayús activado</span>
        </div>
      )}

      {statusHint}
    </div>
  );
}
