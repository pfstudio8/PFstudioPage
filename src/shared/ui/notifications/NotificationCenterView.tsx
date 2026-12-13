import { useEffect } from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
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
    stripe: string;
    iconBg: string;
    iconColor: string;
    progressBar: string;
    actionBtn: string;
  }
> = {
  success: {
    stripe: 'bg-success',
    iconBg: 'bg-success-container',
    iconColor: 'text-success',
    progressBar: 'bg-success/55',
    actionBtn: 'bg-ink text-on-primary hover:bg-ink/90',
  },
  error: {
    stripe: 'bg-error',
    iconBg: 'bg-red-50',
    iconColor: 'text-error',
    progressBar: 'bg-error/55',
    actionBtn: 'bg-error text-white hover:bg-red-700',
  },
  warning: {
    stripe: 'bg-cmyk-yellow',
    iconBg: 'bg-amber-50',
    iconColor: 'text-amber-700',
    progressBar: 'bg-amber-500/60',
    actionBtn: 'bg-ink text-on-primary hover:bg-ink/90',
  },
  info: {
    stripe: 'bg-cmyk-cyan',
    iconBg: 'bg-sky-50',
    iconColor: 'text-[#0284C7]',
    progressBar: 'bg-cmyk-cyan/60',
    actionBtn: 'bg-primary text-on-primary hover:bg-primary-hover',
  },
};

function renderToneIcon(tone: NotificationTone) {
  switch (tone) {
    case 'success':
      return <CheckCircle2 className="w-[18px] h-[18px]" aria-hidden="true" />;
    case 'error':
      return <XCircle className="w-[18px] h-[18px]" aria-hidden="true" />;
    case 'warning':
      return <AlertTriangle className="w-[18px] h-[18px]" aria-hidden="true" />;
    default:
      return <Info className="w-[18px] h-[18px]" aria-hidden="true" />;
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
    } else if (item.actionHref && typeof window !== 'undefined') {
      window.location.assign(item.actionHref);
    }
    toast.dismiss(toastId);
  }

  return (
    <div
      role={isError ? 'alert' : 'status'}
      aria-live={isError ? 'assertive' : 'polite'}
      className="pf-toast-card relative w-[min(372px,calc(100vw-24px))] overflow-hidden rounded-xl bg-surface-lowest border border-outline-variant shadow-[0_14px_34px_-12px_rgba(15,19,26,0.18)] text-ink"
    >
      {/* Left Ink Registration Stripe */}
      <span
        aria-hidden="true"
        className={`absolute inset-y-0 left-0 w-[3.5px] ${styles.stripe}`}
      />

      <div className="pl-4 pr-3 py-3.5 flex items-start gap-3">
        <span
          className={`w-8 h-8 rounded-lg inline-flex items-center justify-center shrink-0 mt-0.5 ${styles.iconBg} ${styles.iconColor}`}
        >
          {renderToneIcon(item.tone)}
        </span>

        <div className="flex-1 min-w-0 flex flex-col gap-1">
          <p className="font-display text-[14px] font-bold text-ink leading-snug text-pretty">
            {item.title}
          </p>
          {item.message && (
            <p className="text-xs text-ink-muted leading-relaxed text-pretty break-words">
              {item.message}
            </p>
          )}
          {item.actionLabel && (item.onAction || item.actionHref) && (
            <div className="pt-1.5">
              <button
                type="button"
                onClick={handleActionClick}
                className={`inline-flex items-center justify-center min-h-[30px] px-3 rounded-full text-xs font-bold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${styles.actionBtn}`}
              >
                {item.actionLabel}
              </button>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => toast.dismiss(toastId)}
          aria-label="Cerrar notificación"
          className="w-7 h-7 rounded-lg inline-flex items-center justify-center shrink-0 text-ink-muted hover:text-ink hover:bg-surface-container transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Subtle Auto-Dismiss Registration Hairline */}
      <div className="h-[2px] w-full bg-surface-low overflow-hidden" aria-hidden="true">
        <div
          className={`h-full w-full pf-toast-progress ${styles.progressBar}`}
          style={{ animationDuration: `${item.durationMs}ms` }}
        />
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

    const denied = params.get('acceso_denegado');
    if (denied) {
      notifyWarning(
        'Acceso denegado por perfil',
        `Tu perfil no tiene habilitado el módulo “${denied}”.`,
      );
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
      gap={10}
      visibleToasts={3}
      offset={{ top: 76, right: 16 }}
      mobileOffset={{ top: 72, right: 12, left: 12 }}
      toastOptions={{
        unstyled: true,
      }}
    />
  );
}
