export type NotificationTone = 'success' | 'error' | 'warning' | 'info';

export interface NotificationOptions {
  durationMs?: number;
  actionLabel?: string;
  actionHref?: string;
  onAction?: () => void;
}

export interface AppNotification extends NotificationOptions {
  id: number;
  tone: NotificationTone;
  title: string;
  message?: string;
  durationMs: number;
}

declare global {
  interface Window {
    __PF_SONNER_EMIT__?: (item: AppNotification) => void;
    __PF_SONNER_DISMISS__?: (id?: number | string) => void;
    __PF_SONNER_QUEUE__?: AppNotification[];
  }
}

export const PF_NOTIFY_EVENT = 'pfstudio:notify';
export const PF_FLASH_TOAST_KEY = 'pfstudio_flash_toast_v1';

let nextId = 1;

export function queueFlashNotification(input: {
  tone: NotificationTone;
  title: string;
  message?: string;
  durationMs?: number;
}) {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage?.setItem(PF_FLASH_TOAST_KEY, JSON.stringify(input));
  } catch {
    // Ignore storage errors
  }
}

export function dismissNotification(id?: number | string) {
  if (typeof window === 'undefined') return;
  window.__PF_SONNER_DISMISS__?.(id);
}

export function notify(input: {
  tone: NotificationTone;
  title: string;
  message?: string;
  durationMs?: number;
  actionLabel?: string;
  actionHref?: string;
  onAction?: () => void;
}) {
  const id = nextId++;
  const durationMs = input.durationMs ?? (input.tone === 'error' ? 6000 : 4200);
  const item: AppNotification = {
    id,
    tone: input.tone,
    title: input.title,
    message: input.message,
    durationMs,
    actionLabel: input.actionLabel,
    actionHref: input.actionHref,
    onAction: input.onAction,
  };

  if (typeof window !== 'undefined') {
    if (typeof window.__PF_SONNER_EMIT__ === 'function') {
      window.__PF_SONNER_EMIT__(item);
    } else {
      window.__PF_SONNER_QUEUE__ = window.__PF_SONNER_QUEUE__ || [];
      window.__PF_SONNER_QUEUE__.push(item);
      if (typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
        window.dispatchEvent(new CustomEvent(PF_NOTIFY_EVENT, { detail: item }));
      }
    }
  }

  return id;
}

export const notifySuccess = (title: string, message?: string, options?: NotificationOptions) =>
  notify({ tone: 'success', title, message, ...options });

export const notifyError = (title: string, message?: string, options?: NotificationOptions) =>
  notify({ tone: 'error', title, message, ...options });

export const notifyWarning = (title: string, message?: string, options?: NotificationOptions) =>
  notify({ tone: 'warning', title, message, ...options });

export const notifyInfo = (title: string, message?: string, options?: NotificationOptions) =>
  notify({ tone: 'info', title, message, ...options });
