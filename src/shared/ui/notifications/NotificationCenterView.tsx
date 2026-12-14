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
    progressBar: string;
    actionBtn: string;
  }
> = {
  success: {
    iconWrap: 'bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-400/25',
    progressBar: 'bg-emerald-400/60',
    actionBtn: 'bg-white text-ink hover:bg-white/90',
  },
  error: {
    iconWrap: 'bg-rose-500/15 text-rose-400 ring-1 ring-rose-400/25',
    progressBar: 'bg-rose-400/65',
    actionBtn: 'bg-rose-500 text-white hover:bg-rose-400',
  },
  warning: {
    iconWrap: 'bg-amber-400/15 text-amber-300 ring-1 ring-amber-300/25',
    progressBar: 'bg-amber-300/60',
    actionBtn: 'bg-white text-ink hover:bg-white/90',
  },
  info: {
    iconWrap: 'bg-sky-400/15 text-sky-300 ring-1 ring-sky-300/25',
    progressBar: 'bg-sky-300/60',
    actionBtn: 'bg-white text-ink hover:bg-white/90',
  },
};

function renderToneIcon(tone: NotificationTone) {
  switch (tone) {
    case 'success':
      return <Check className="w-3.5 h-3.5 stroke-[2.5]" aria-hidden="true" />;
    case 'error':
      return <X className="w-3.5 h-3.5 stroke-[2.5]" aria-hidden="true" />;
    case 'warning':
      return <AlertTriangle className="w-3.5 h-3.5 stroke-[2.25]" aria-hidden="true" />;
    default:
      return <Info className="w-3.5 h-3.5 stroke-[2.25]" aria-hidden="true" />;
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
      className="pf-toast-card group relative w-[min(360px,calc(100vw-24px))] overflow-hidden rounded-xl bg-[#111318]/96 backdrop-blur-md text-white ring-1 ring-white/10 shadow-[0_18px_40px_-12px_rgba(14,16,20,0.45),0_4px_12px_-2px_rgba(14,16,20,0.22)] animate-toast-enter"
    >
      <div className="px-3.5 py-3 flex items-start gap-3">
        <span
          className={`w-6 h-6 rounded-full inline-flex items-center justify-center shrink-0 mt-0.5 ${styles.iconWrap}`}
        >
          {renderToneIcon(item.tone)}
        </span>

        <div className="flex-1 min-w-0 flex flex-col gap-0.5">
          <p className="font-display text-[13.5px] font-semibold tracking-[-0.01em] text-white leading-snug text-pretty">
            {item.title}
          </p>
          {item.message && (
            <p className="text-[12.5px] text-white/68 leading-relaxed text-pretty break-words">
              {item.message}
            </p>
          )}
          {item.actionLabel && item.onAction && (
            <div className="pt-2">
              <button
                type="button"
                onClick={handleActionClick}
                className={`inline-flex items-center justify-center min-h-[28px] px-3 rounded-md text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${styles.actionBtn}`}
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
          className="w-6 h-6 rounded-md inline-flex items-center justify-center shrink-0 text-white/45 hover:text-white hover:bg-white/10 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>

      {/* Whisper-thin auto-dismiss hairline */}
      <div className="h-[1.5px] w-full bg-white/[0.06] overflow-hidden" aria-hidden="true">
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
      gap={8}
      visibleToasts={3}
      offset={{ top: 76, right: 20 }}
      mobileOffset={{ top: 72, right: 12, left: 12 }}
      toastOptions={{
        unstyled: true,
      }}
    />
  );
}
