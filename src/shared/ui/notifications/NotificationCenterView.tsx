import { useEffect } from 'react';
import { AlertTriangle, ArrowRight, Check, CircleAlert, Info, X } from 'lucide-react';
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

const TONES = {
  success: { Icon: Check, color: 'bg-emerald-100 text-emerald-800' },
  error: { Icon: CircleAlert, color: 'bg-rose-100 text-rose-700' },
  warning: { Icon: AlertTriangle, color: 'bg-amber-100 text-amber-800' },
  info: { Icon: Info, color: 'bg-primary-container text-primary' },
};

function StudioToastCard({ toastId, item }: { toastId: string | number; item: AppNotification }) {
  const { Icon, color } = TONES[item.tone] ?? TONES.info;

  return (
    <div
      role={item.tone === 'error' ? 'alert' : 'status'}
      className="pf-toast-card flex items-start gap-3 p-3.5 w-[min(356px,calc(100vw-24px))] rounded-[20px] text-ink bg-white border border-ink/10 shadow-[0_12px_40px_-10px_#12255442,0_2px_8px_#12255408]"
    >
      <div className="relative shrink-0">
        {item.thumbnail && (
          <img src={item.thumbnail} width={54} height={54} alt="" className="size-[54px] rounded-xl object-cover bg-surface-low" />
        )}
        <span
          className={`grid place-items-center rounded-full ${color} ${item.thumbnail ? 'size-5 absolute -bottom-1 -right-1 ring-2 ring-white' : 'size-9'}`}
        >
          <Icon size={item.thumbnail ? 13 : 19} strokeWidth={2.6} aria-hidden="true" />
        </span>
      </div>
      <div className="flex-1 min-w-0 [overflow-wrap:anywhere]">
        <p className="font-display text-base font-bold leading-tight">{item.title}</p>
        {item.message && <p className="text-[13px] text-ink-muted mt-1 leading-snug">{item.message}</p>}
        {item.actionLabel && item.onAction && (
          <button
            type="button"
            onClick={() => {
              item.onAction?.();
              toast.dismiss(toastId);
            }}
            className="inline-flex items-center gap-1 mt-1.5 min-h-8 font-bold text-[13px] text-primary hover:text-primary-hover hover:underline underline-offset-4"
          >
            {item.actionLabel}
            <ArrowRight size={15} aria-hidden="true" />
          </button>
        )}
      </div>
      <button
        type="button"
        onClick={() => toast.dismiss(toastId)}
        aria-label="Cerrar notificación"
        className="grid place-items-center size-9 -m-1.5 shrink-0 rounded-full text-ink-muted hover:bg-surface-low active:scale-95 transition-[background-color,transform]"
      >
        <X size={17} aria-hidden="true" />
      </button>
    </div>
  );
}

function emitToSonner(item: AppNotification) {
  toast.custom((toastId) => <StudioToastCard toastId={toastId} item={item} />, {
    id: item.groupKey ?? item.id,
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
        delete window.__PF_SONNER_DISMISS__;
      }
    };
  }, []);

  return (
    <Toaster
      position="top-right"
      expand={false}
      containerAriaLabel="Notificaciones"
      gap={10}
      visibleToasts={2}
      offset={{ top: 92, right: 20 }}
      mobileOffset={{ top: 74, right: 12, left: 12 }}
      toastOptions={{
        unstyled: true,
      }}
    />
  );
}
