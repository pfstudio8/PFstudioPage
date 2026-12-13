import { useSyncExternalStore } from 'react';

export interface ConfirmDialogRequest {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'primary' | 'danger' | 'warning';
  requireReason?: boolean;
  reasonLabel?: string;
  reasonPlaceholder?: string;
}

export interface ConfirmDialogResult {
  confirmed: boolean;
  reason: string;
}

interface InternalConfirmState {
  request: ConfirmDialogRequest | null;
}

let state: InternalConfirmState = { request: null };
let pendingResolver: ((res: ConfirmDialogResult) => void) | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) {
    listener();
  }
}

export function requestConfirm(request: ConfirmDialogRequest): Promise<ConfirmDialogResult> {
  if (pendingResolver) {
    pendingResolver({ confirmed: false, reason: '' });
    pendingResolver = null;
  }
  state = { request };
  emit();
  return new Promise((resolve) => {
    pendingResolver = resolve;
  });
}

export function resolveConfirm(confirmed: boolean, reason = '') {
  const resolver = pendingResolver;
  pendingResolver = null;
  state = { request: null };
  emit();
  if (resolver) {
    resolver({ confirmed, reason });
  }
}

const SERVER_SNAPSHOT: InternalConfirmState = { request: null };

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot() {
  return state;
}

function getServerSnapshot() {
  return SERVER_SNAPSHOT;
}

export function useConfirmDialogState() {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
