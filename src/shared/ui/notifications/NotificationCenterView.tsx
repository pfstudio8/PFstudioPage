import { useEffect } from 'react';
import { Toaster, toast, type ExternalToast } from 'sonner';
import {
  PF_FLASH_TOAST_KEY,
  PF_NOTIFY_EVENT,
  notify,
  notifyInfo,
  notifyWarning,
  type AppNotification,
  type NotificationTone,
} from './notification.controller';

function emitToSonner(item: AppNotification) {
  const options: ExternalToast = {
    description: item.message,
    duration: item.durationMs,
  };

  if (item.actionLabel && (item.onAction || item.actionHref)) {
    options.action = {
      label: item.actionLabel,
      onClick: () => {
        if (item.onAction) {
          item.onAction();
        } else if (item.actionHref && typeof window !== 'undefined') {
          window.location.assign(item.actionHref);
        }
      },
    };
  }

  switch (item.tone) {
    case 'success':
      toast.success(item.title, options);
      break;
    case 'error':
      toast.error(item.title, options);
      break;
    case 'warning':
      toast.warning(item.title, options);
      break;
    default:
      toast.info(item.title, options);
      break;
  }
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
        `Tu perfil no tiene habilitado el módulo "${denied}".`,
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
      richColors
      closeButton
      expand={false}
      visibleToasts={3}
      offset={{ top: 76, right: 16 }}
      mobileOffset={{ top: 72, right: 12, left: 12 }}
      toastOptions={{
        style: {
          fontFamily: 'var(--font-body)',
          borderRadius: '16px',
        },
      }}
    />
  );
}
