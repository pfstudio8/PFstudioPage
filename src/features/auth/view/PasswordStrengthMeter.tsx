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
  const activeBarClass = strength.score >= 3 ? 'bg-auth-tertiary' : 'bg-auth-primary';

  return (
    <div className="flex flex-col gap-1.5 w-full font-auth-body">
      <div className="flex items-center justify-between gap-2">
        <div
          className="flex-1 grid grid-cols-4 gap-1"
          role="progressbar"
          aria-label="Medidor de fuerza de contraseña"
          aria-valuemin={0}
          aria-valuemax={4}
          aria-valuenow={strength.score}
        >
          {SEGMENTS.map((step) => {
            const active = strength.score >= step;
            return (
              <div
                key={step}
                className={`h-1 rounded-full transition-colors duration-150 ${
                  active ? activeBarClass : 'bg-auth-outline-variant/60'
                }`}
              />
            );
          })}
        </div>
        {passwordLength > 0 && (
          <span
            className={`text-[11px] font-semibold shrink-0 ${
              strength.score >= 3 ? 'text-auth-tertiary' : 'text-auth-primary'
            }`}
          >
            {strength.label}
          </span>
        )}
      </div>

      <ul className="flex flex-col gap-1 pt-0.5">
        {strength.checks.map((check) => (
          <li
            key={check.id}
            className={`flex items-center gap-1.5 text-xs font-medium transition-colors duration-150 ${
              check.met ? 'text-auth-tertiary' : 'text-auth-ink-muted'
            }`}
          >
            {check.met ? (
              <CheckCircle2 className="w-[15px] h-[15px] text-auth-tertiary shrink-0" aria-hidden="true" />
            ) : (
              <Circle className="w-[15px] h-[15px] text-auth-outline shrink-0" aria-hidden="true" />
            )}
            <span>{check.label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
