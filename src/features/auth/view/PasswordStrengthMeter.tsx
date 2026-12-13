import { CheckCircle2, Circle } from 'lucide-react';
import type { PasswordStrength } from '../model/password.model';

interface PasswordStrengthMeterProps {
  strength: PasswordStrength;
  passwordLength: number;
}

const SEGMENTS = [1, 2, 3, 4] as const;

export default function PasswordStrengthMeter({
  strength,
  passwordLength,
}: PasswordStrengthMeterProps) {
  const activeBarClass = strength.score >= 3 ? 'bg-success' : 'bg-primary';

  return (
    <div className="flex flex-col gap-2 w-full">
      <div className="flex items-center justify-between gap-2">
        <div
          className="flex-1 grid grid-cols-4 gap-1.5"
          role="progressbar"
          aria-label="Medidor de seguridad de contraseña"
          aria-valuemin={0}
          aria-valuemax={4}
          aria-valuenow={strength.score}
        >
          {SEGMENTS.map((step) => {
            const active = strength.score >= step;
            return (
              <div
                key={step}
                className={`h-1.5 rounded-full transition-colors duration-150 ${
                  active ? activeBarClass : 'bg-surface-high'
                }`}
              />
            );
          })}
        </div>
        {passwordLength > 0 && (
          <span
            aria-live="polite"
            className={`text-xs font-bold shrink-0 tabular-nums ${
              strength.score >= 3 ? 'text-success' : 'text-primary'
            }`}
          >
            {strength.label}
          </span>
        )}
      </div>

      <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-1 pt-0.5">
        {strength.checks.map((check) => (
          <li
            key={check.id}
            className={`flex items-center gap-1.5 text-xs font-medium transition-colors duration-150 ${
              check.met ? 'text-success' : 'text-ink-muted'
            }`}
          >
            {check.met ? (
              <CheckCircle2 className="w-3.5 h-3.5 text-success shrink-0" aria-hidden="true" />
            ) : (
              <Circle className="w-3.5 h-3.5 text-outline shrink-0" aria-hidden="true" />
            )}
            <span>{check.label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
