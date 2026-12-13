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
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        resolveConfirm(false, '');
      }
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [request]);

  if (!request) return null;

  const tone = request.tone ?? 'primary';
  const confirmBtnClass =
    tone === 'danger'
      ? 'bg-error text-white hover:bg-red-700'
      : tone === 'warning'
        ? 'bg-amber-600 text-white hover:bg-amber-700'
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
      className="fixed inset-0 z-[95] flex items-center justify-center p-4 bg-ink/50 backdrop-blur-xs animate-pf-loader-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pf-confirm-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) resolveConfirm(false, '');
      }}
    >
      <div className="w-full max-w-md rounded-3xl bg-surface-lowest border border-outline-variant shadow-2xl overflow-hidden animate-toast-enter">
        <div className="h-1 w-full cmyk-bar" aria-hidden="true" />
        <div className="p-6 flex flex-col gap-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <span
                className={`w-10 h-10 rounded-2xl inline-flex items-center justify-center shrink-0 ${
                  tone === 'danger'
                    ? 'bg-red-100 text-error'
                    : tone === 'warning'
                      ? 'bg-amber-100 text-amber-700'
                      : 'bg-primary-container text-primary'
                }`}
              >
                {tone === 'danger' ? (
                  <ShieldAlert className="w-5 h-5" aria-hidden="true" />
                ) : (
                  <AlertTriangle className="w-5 h-5" aria-hidden="true" />
                )}
              </span>
              <h2 id="pf-confirm-title" className="font-display text-lg font-extrabold text-ink">
                {request.title}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => resolveConfirm(false, '')}
              aria-label="Cerrar"
              className="w-8 h-8 rounded-full inline-flex items-center justify-center text-ink-muted hover:bg-surface-container cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <p className="text-sm text-ink-muted leading-relaxed">{request.message}</p>

          {request.requireReason && (
            <div className="flex flex-col gap-1.5">
              <label htmlFor="pf-confirm-reason" className="text-xs font-bold text-ink">
                {request.reasonLabel || 'Motivo'}
              </label>
              <textarea
                id="pf-confirm-reason"
                rows={3}
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value);
                  setError('');
                }}
                placeholder={request.reasonPlaceholder || 'Escribí el motivo de esta acción...'}
                className="w-full rounded-xl border border-outline-variant bg-surface-low/65 px-3 py-2 text-sm text-ink placeholder:text-outline focus:bg-surface-lowest focus:border-primary focus:outline-none"
              />
              {error && <p className="text-xs font-semibold text-error">{error}</p>}
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => resolveConfirm(false, '')}
              className="px-4 py-2.5 rounded-full border border-outline-variant bg-surface-lowest text-sm font-bold text-ink hover:bg-surface-container transition-colors cursor-pointer"
            >
              {request.cancelLabel || 'Cancelar'}
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              className={`px-5 py-2.5 rounded-full text-sm font-bold transition-colors shadow-xs cursor-pointer ${confirmBtnClass}`}
            >
              {request.confirmLabel || 'Confirmar'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
