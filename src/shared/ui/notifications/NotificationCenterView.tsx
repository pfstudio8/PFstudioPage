import { useEffect } from 'react';
import { AlertTriangle, Check, Info, X } from 'lucide-react';
import { Toaster, toast } from 'sonner';
import {
  PF_FLASH_TOAST_KEY,
  PF_NOTIFY_EVENT,
  notify,
  notifyInfo,
  notifyWarning,
  type AppNotification,
  type NotificationTone,
} from './notification.controller';

const TONE_STYLES: Record<
  NotificationTone,
  {
    iconWrap: string;
    cardRing: string;
    actionBtn: string;
  }
> = {
  success: {
    iconWrap: 'bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200/80',
    cardRing: 'border-emerald-200/70',
    actionBtn: 'bg-ink text-on-primary hover:bg-primary',
  },
  error: {
    iconWrap: 'bg-rose-50 text-rose-600 ring-1 ring-rose-200/80',
    cardRing: 'border-rose-200/80',
    actionBtn: 'bg-rose-600 text-white hover:bg-rose-700',
  },
  warning: {
    iconWrap: 'bg-amber-50 text-amber-600 ring-1 ring-amber-200/80',
    cardRing: 'border-amber-200/80',
    actionBtn: 'bg-ink text-on-primary hover:bg-primary',
  },
  info: {
    iconWrap: 'bg-sky-50 text-sky-600 ring-1 ring-sky-200/80',
    cardRing: 'border-ink/[0.08]',
    actionBtn: 'bg-ink text-on-primary hover:bg-primary',
  },
};

function renderToneIcon(tone: NotificationTone) {
  switch (tone) {
    case 'success':
      return <Check className="w-3.5 h-3.5 stroke-[2.6]" aria-hidden="true" />;
    case 'error':
      return <X className="w-3.5 h-3.5 stroke-[2.6]" aria-hidden="true" />;
    case 'warning':
      return <AlertTriangle className="w-3.5 h-3.5 stroke-[2.3]" aria-hidden="true" />;
    default:
      return <Info className="w-3.5 h-3.5 stroke-[2.3]" aria-hidden="true" />;
  }
}

function StudioToastCard({
  toastId,
  item,
}: {
  toastId: string | number;
  item: AppNotification;
}) {
  const styles = TONE_STYLES[item.tone] ?? TONE_STYLES.info;
  const isError = item.tone === 'error';

  function handleActionClick() {
    if (item.onAction) {
      item.onAction();
    }
    toast.dismiss(toastId);
  }

  return (
    <div
      role={isError ? 'alert' : 'status'}
      aria-live={isError ? 'assertive' : 'polite'}
      className={`pf-toast-card group relative w-[min(372px,calc(100vw-24px))] rounded-2xl bg-surface-lowest/96 backdrop-blur-xl text-ink border ${styles.cardRing} shadow-[0_12px_28px_-12px_rgba(14,16,20,0.16),0_2px_6px_-2px_rgba(14,16,20,0.06)] animate-toast-enter`}
    >
      <div className="px-3 py-2.5 flex items-center gap-2.5">
        <span
          className={`w-6 h-6 rounded-full inline-flex items-center justify-center shrink-0 ${styles.iconWrap}`}
        >
          {renderToneIcon(item.tone)}
        </span>

        <div className="flex-1 min-w-0 flex flex-col gap-0.5">
          <p className="font-display text-[12.5px] font-semibold tracking-[-0.01em] text-ink leading-tight text-pretty">
            {item.title}
          </p>
          {item.message && (
            <p className="text-[11.5px] text-ink-muted leading-[1.4] text-pretty break-words">
              {item.message}
            </p>
          )}
        </div>

        {item.actionLabel && item.onAction && (
          <button
            type="button"
            onClick={handleActionClick}
            className={`inline-flex items-center justify-center min-h-[28px] px-2.5 rounded-full text-[11px] font-semibold whitespace-nowrap shrink-0 active:scale-[0.96] transition-[background-color,transform] duration-150 ease-[var(--ease-out)] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${styles.actionBtn}`}
          >
            {item.actionLabel}
          </button>
        )}

        <button
          type="button"
          onClick={() => toast.dismiss(toastId)}
          aria-label="Cerrar notificación"
          className="w-7 h-7 rounded-full inline-flex items-center justify-center shrink-0 text-ink-muted/60 hover:text-ink hover:bg-surface-low active:scale-[0.94] transition-[color,background-color,transform] duration-150 ease-[var(--ease-out)] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

function emitToSonner(item: AppNotification) {
  toast.custom((toastId) => <StudioToastCard toastId={toastId} item={item} />, {
    duration: item.durationMs,
  });
}

export default function NotificationCenterView() {
  useEffect(() => {
    if (typeof window === 'undefined') return;

    window.__PF_SONNER_EMIT__ = emitToSonner;
    window.__PF_SONNER_DISMISS__ = (id) => toast.dismiss(id);

    // Flush any notifications emitted by sibling islands before Toaster mounted
    if (Array.isArray(window.__PF_SONNER_QUEUE__) && window.__PF_SONNER_QUEUE__.length > 0) {
      const pending = window.__PF_SONNER_QUEUE__.splice(0, window.__PF_SONNER_QUEUE__.length);
      for (const item of pending) {
        emitToSonner(item);
      }
    }

    const handleEvent = (e: Event) => {
      const detail = (e as CustomEvent<AppNotification>).detail;
      if (detail) {
        emitToSonner(detail);
      }
    };
    window.addEventListener(PF_NOTIFY_EVENT, handleEvent);

    // Globally surface URL-driven notifications (?acceso_denegado=... / ?sesion_cerrada=1)
    const params = new URLSearchParams(window.location.search);
    let urlMutated = false;

    const ALLOWED_MODULE_CODES = new Set([
      'dashboard',
      'usuarios',
      'perfiles',
      'tablas_maestras',
      'transacciones',
      'mis_pedidos',
    ]);
    const denied = params.get('acceso_denegado');
    if (denied) {
      if (ALLOWED_MODULE_CODES.has(denied)) {
        notifyWarning(
          'Acceso denegado por perfil',
          `Tu perfil no tiene habilitado el módulo “${denied}”.`,
        );
      }
      params.delete('acceso_denegado');
      urlMutated = true;
    }

    const loggedOut = params.get('sesion_cerrada');
    if (loggedOut === '1') {
      notifyInfo('Sesión cerrada', 'Cerraste sesión correctamente.');
      params.delete('sesion_cerrada');
      urlMutated = true;
    }

    if (urlMutated) {
      const nextUrl =
        window.location.pathname +
        (params.toString() ? `?${params.toString()}` : '') +
        window.location.hash;
      window.history.replaceState({}, '', nextUrl);
    }

    // Consume any cross-navigation flash toast (e.g. login -> /panel or logout -> /acceso)
    try {
      const rawFlash = window.sessionStorage?.getItem(PF_FLASH_TOAST_KEY);
      if (rawFlash) {
        window.sessionStorage.removeItem(PF_FLASH_TOAST_KEY);
        const parsed = JSON.parse(rawFlash) as {
          tone?: NotificationTone;
          title?: string;
          message?: string;
          durationMs?: number;
        };
        if (parsed?.title) {
          notify({
            tone: parsed.tone || 'info',
            title: parsed.title,
            message: parsed.message,
            durationMs: parsed.durationMs,
          });
        }
      }
    } catch {
      // Ignore storage errors
    }

    return () => {
      window.removeEventListener(PF_NOTIFY_EVENT, handleEvent);
      if (window.__PF_SONNER_EMIT__ === emitToSonner) {
        delete window.__PF_SONNER_EMIT__;
      }
    };
  }, []);

  return (
    <Toaster
      position="top-right"
      expand={false}
      gap={6}
      visibleToasts={2}
      offset={{ top: 72, right: 16 }}
      mobileOffset={{ top: 68, right: 12, left: 12 }}
      toastOptions={{
        unstyled: true,
      }}
    />
  );
}
