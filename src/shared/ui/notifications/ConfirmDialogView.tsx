import { useEffect, useState } from 'react';
import { AlertTriangle, ShieldAlert, X } from 'lucide-react';
import { resolveConfirm, useConfirmDialogState } from './confirm.controller';

export default function ConfirmDialogView() {
  const { request } = useConfirmDialogState();
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    setReason('');
    setError('');
  }, [request]);

  useEffect(() => {
    if (!request) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        resolveConfirm(false, '');
      }
    }
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [request]);

  if (!request) return null;

  const tone = request.tone ?? 'primary';
  const confirmBtnClass =
    tone === 'danger'
      ? 'bg-error text-white hover:bg-red-700'
      : 'bg-primary text-on-primary hover:bg-primary-hover';

  function handleConfirm() {
    if (request?.requireReason && reason.trim().length < 3) {
      setError('Ingresá un motivo de al menos 3 caracteres para continuar.');
      return;
    }
    resolveConfirm(true, reason.trim());
  }

  return (
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center p-4 bg-ink/50 backdrop-blur-xs overscroll-contain animate-pf-loader-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pf-confirm-title"
      aria-describedby="pf-confirm-desc"
      onClick={(e) => {
        if (e.target === e.currentTarget) resolveConfirm(false, '');
      }}
    >
      <div className="w-full max-w-md rounded-2xl bg-surface-lowest border border-outline-variant shadow-[0_24px_60px_-16px_rgba(14,16,20,0.28)] overflow-hidden animate-toast-enter">
        <div className="h-[2px] w-full cmyk-bar" aria-hidden="true" />
        <div className="p-6 flex flex-col gap-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span
                className={`w-10 h-10 rounded-xl inline-flex items-center justify-center shrink-0 ${
                  tone === 'danger'
                    ? 'bg-red-50 text-error border border-red-200'
                    : 'bg-primary-container text-primary'
                }`}
              >
                {tone === 'danger' ? (
                  <ShieldAlert className="w-5 h-5" aria-hidden="true" />
                ) : (
                  <AlertTriangle className="w-5 h-5" aria-hidden="true" />
                )}
              </span>
              <h2
                id="pf-confirm-title"
                className="font-display text-lg font-extrabold text-ink leading-snug text-balance"
              >
                {request.title}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => resolveConfirm(false, '')}
              aria-label="Cerrar diálogo"
              className="w-9 h-9 rounded-lg inline-flex items-center justify-center shrink-0 text-ink-muted hover:text-ink hover:bg-surface-container active:scale-[0.95] transition-[color,background-color,transform] duration-150 ease-[var(--ease-out)] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <p id="pf-confirm-desc" className="text-sm text-ink-muted leading-relaxed text-pretty">
            {request.message}
          </p>

          {request.requireReason && (
            <div className="flex flex-col gap-1.5">
              <label htmlFor="pf-confirm-reason" className="text-xs font-bold text-ink">
                {request.reasonLabel || 'Motivo'}
              </label>
              <textarea
                id="pf-confirm-reason"
                name="reason"
                rows={3}
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value);
                  setError('');
                }}
                placeholder={request.reasonPlaceholder || 'Escribí el motivo de esta acción…'}
                className="w-full rounded-xl border border-outline-variant bg-surface px-3 py-2 text-sm text-ink placeholder:text-outline transition-colors focus-visible:bg-surface-lowest focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              />
              {error && (
                <p role="alert" className="text-xs font-semibold text-error">
                  {error}
                </p>
              )}
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-outline-variant/70">
            <button
              type="button"
              onClick={() => resolveConfirm(false, '')}
              className="min-h-[42px] px-4 py-2 rounded-full border border-outline-variant bg-surface-lowest text-sm font-semibold text-ink hover:border-ink active:scale-[0.97] transition-[border-color,transform] duration-150 ease-[var(--ease-out)] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              className={`min-h-[42px] px-5 py-2 rounded-full text-sm font-semibold active:scale-[0.97] transition-[background-color,transform] duration-150 ease-[var(--ease-out)] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${confirmBtnClass}`}
            >
              {request.confirmLabel || 'Confirmar'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
