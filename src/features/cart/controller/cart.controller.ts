import { useEffect, useMemo, useSyncExternalStore } from 'react';
import {
  findProductById,
  findVariantById,
  getVariantUnitPrice,
} from '@features/catalog/model/product.model';
import { notifyInfo, notifySuccess } from '@shared/ui/notifications';
import {
  buildCartWhatsAppUrl,
  calculateCartSummary,
  CART_STORAGE_KEY,
  INITIAL_CART_STATE,
  loadCartFromStorage,
  saveCartToStorage,
  type CartState,
} from '../model/cart.model';

let state: CartState = { ...INITIAL_CART_STATE };
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) {
    listener();
  }
}

function hydrateCart() {
  if (typeof window === 'undefined' || state.hydrated) return;
  const restored = loadCartFromStorage();
  state = {
    ...state,
    ...restored,
    hydrated: true,
  };
  if (typeof window.location?.search === 'string' && new URLSearchParams(window.location.search).get('carrito') === '1') {
    state = { ...state, isDrawerOpen: true };
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('carrito');
      window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
    } catch { /* optional URL cleanup */ }
  }
  emit();
}

export function addToCart(
  productId: string,
  variantId: string,
  liveSnapshot?: {
    nombre: string;
    imagen: string;
    variantLabel: string;
    unitPrice: number;
  },
) {
  const staticProduct = findProductById(productId);
  let resolvedNombre: string;
  let resolvedImagen: string;
  let resolvedVariantId = variantId;
  let resolvedVariantLabel: string;
  let resolvedUnitPrice: number;

  if (liveSnapshot) {
    resolvedNombre = liveSnapshot.nombre;
    resolvedImagen = liveSnapshot.imagen;
    resolvedVariantLabel = liveSnapshot.variantLabel;
    resolvedUnitPrice = liveSnapshot.unitPrice;
  } else if (staticProduct) {
    const variant = findVariantById(staticProduct, variantId);
    resolvedNombre = staticProduct.nombre;
    resolvedImagen = staticProduct.imagen;
    resolvedVariantId = variant.id;
    resolvedVariantLabel = variant.label;
    resolvedUnitPrice = getVariantUnitPrice(staticProduct, variant);
  } else {
    return;
  }

  const key = `${productId}::${resolvedVariantId}`;
  const existing = state.items[key];
  const nextQty = Math.min(999, (existing?.qty ?? 0) + 1);

  state = {
    ...state,
    items: {
      ...state.items,
      [key]: {
        key,
        productId,
        variantId: resolvedVariantId,
        variantLabel: resolvedVariantLabel,
        nombre: resolvedNombre,
        imagen: resolvedImagen,
        unitPrice: resolvedUnitPrice,
        qty: nextQty,
      },
    },
  };

  saveCartToStorage(state);
  emit();

  notifySuccess('Agregado al carrito', `${resolvedNombre} · ${resolvedVariantLabel} ×${nextQty}`, {
    thumbnail: resolvedImagen,
    groupKey: 'cart-add',
    actionLabel: 'Ver carrito',
    onAction: openCartDrawer,
  });
}

export interface ReorderCartItemInput {
  productId: string;
  variantId: string;
  nombre: string;
  variantLabel: string;
  imagen: string;
  unitPrice: number;
  qty: number;
}

export function addOrderItemsToCart(items: ReorderCartItemInput[], openDrawer = true): number {
  hydrateCart();
  if (!items.length) return 0;

  const nextItems = { ...state.items };
  let addedUnits = 0;

  for (const item of items) {
    const qty = Math.max(1, Math.min(999, Math.round(item.qty || 1)));
    const key = `${item.productId}::${item.variantId}`;
    const existing = nextItems[key];
    nextItems[key] = {
      key,
      productId: item.productId,
      variantId: item.variantId,
      variantLabel: item.variantLabel,
      nombre: item.nombre,
      imagen: item.imagen,
      unitPrice: item.unitPrice,
      qty: Math.min(999, (existing?.qty ?? 0) + qty),
    };
    addedUnits += qty;
  }

  state = {
    ...state,
    items: nextItems,
    isDrawerOpen: openDrawer ? true : state.isDrawerOpen,
  };
  saveCartToStorage(state);
  emit();

  if (openDrawer && typeof window !== 'undefined' && typeof window.__PF_SONNER_DISMISS__ === 'function') {
    window.__PF_SONNER_DISMISS__();
  }

  return addedUnits;
}

function updateItemQty(key: string, delta: number) {
  const existing = state.items[key];
  if (!existing) return;
  const nextQty = existing.qty + delta;
  if (nextQty <= 0) return removeFromCart(key);
  const nextItems = { ...state.items, [key]: { ...existing, qty: Math.min(999, nextQty) } };

  state = { ...state, items: nextItems };
  saveCartToStorage(state);
  emit();
}

function removeFromCart(key: string) {
  const existing = state.items[key];
  if (!existing) return;
  const nextItems = { ...state.items };
  delete nextItems[key];
  state = { ...state, items: nextItems };
  saveCartToStorage(state);
  emit();
  notifyInfo('Producto eliminado', `${existing.nombre} · ${existing.variantLabel} ×${existing.qty}`, {
    thumbnail: existing.imagen,
    actionLabel: 'Deshacer',
    onAction: () => addOrderItemsToCart([existing], false),
  });
}

function clearCart() {
  state = {
    ...state,
    items: {},
  };
  try {
    if (typeof window !== 'undefined') {
      window.localStorage?.removeItem(CART_STORAGE_KEY);
    }
  } catch {
    // Ignore storage access errors
  }
  emit();
}

function openCartDrawer() {
  if (typeof window !== 'undefined' && typeof window.__PF_SONNER_DISMISS__ === 'function') {
    window.__PF_SONNER_DISMISS__();
  }
  state = { ...state, isDrawerOpen: true };
  emit();
}

function closeCartDrawer() {
  state = { ...state, isDrawerOpen: false };
  emit();
}

function clearSubmittedCart(entries: { key: string; qty: number }[]) {
  const nextItems = { ...state.items };
  for (const entry of entries) {
    const current = nextItems[entry.key];
    if (!current) continue;
    if (current.qty <= entry.qty) delete nextItems[entry.key];
    else nextItems[entry.key] = { ...current, qty: current.qty - entry.qty };
  }
  state = { ...state, items: nextItems };
  saveCartToStorage(state);
  emit();
}

const CART_ACTIONS = Object.freeze({
  clearSubmittedCart,
  updateItemQty,
  removeFromCart,
  clearCart,
  openCartDrawer,
  closeCartDrawer,
});

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): CartState {
  return state;
}

function getServerSnapshot(): CartState {
  return INITIAL_CART_STATE;
}

export function useCartController() {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  useEffect(() => {
    hydrateCart();
  }, []);

  const summary = useMemo(() => calculateCartSummary(snapshot.items), [snapshot.items]);
  const whatsappUrl = useMemo(() => buildCartWhatsAppUrl(summary), [summary]);

  return {
    ...snapshot,
    summary,
    whatsappUrl,
    actions: CART_ACTIONS,
  };
}
