import { useEffect, useSyncExternalStore } from 'react';
import {
  findProductById,
  findVariantById,
  getVariantUnitPrice,
} from '@features/catalog/model/product.model';
import { notifyInfo, notifySuccess } from '@shared/ui/notifications';
import {
  buildCartWhatsAppUrl,
  calculateCartSummary,
  INITIAL_CART_STATE,
  loadCartFromStorage,
  saveCartToStorage,
  type CartState,
  type DesignStatus,
} from '../model/cart.model';

let state: CartState = { ...INITIAL_CART_STATE };
const listeners = new Set<() => void>();
let toastTimeout: ReturnType<typeof setTimeout> | null = null;

function emit() {
  for (const listener of listeners) {
    listener();
  }
}

export function hydrateCart() {
  if (typeof window === 'undefined' || state.hydrated) return;
  const restored = loadCartFromStorage();
  state = {
    ...state,
    ...restored,
    hydrated: true,
  };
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
  const nextQty = (existing?.qty ?? 0) + 1;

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
    toast: {
      id: Date.now(),
      message: `${resolvedNombre} (${resolvedVariantLabel})`,
    },
  };

  saveCartToStorage(state);
  emit();

  notifySuccess('Agregado al carrito', `${resolvedNombre} (${resolvedVariantLabel}) · x${nextQty}`, {
    actionLabel: 'Ver carrito',
    onAction: openCartDrawer,
  });

  if (toastTimeout) clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => {
    dismissToast();
  }, 3600);
}

export function updateItemQty(key: string, delta: number) {
  const existing = state.items[key];
  if (!existing) return;
  const nextQty = existing.qty + delta;
  const nextItems = { ...state.items };

  if (nextQty <= 0) {
    delete nextItems[key];
    notifyInfo('Producto quitado', `Se quitó ${existing.nombre} (${existing.variantLabel}) del carrito.`);
  } else {
    nextItems[key] = { ...existing, qty: Math.min(999, nextQty) };
  }

  state = { ...state, items: nextItems };
  saveCartToStorage(state);
  emit();
}

export function removeFromCart(key: string) {
  const existing = state.items[key];
  if (!existing) return;
  const nextItems = { ...state.items };
  delete nextItems[key];
  state = { ...state, items: nextItems };
  saveCartToStorage(state);
  emit();
  notifyInfo('Producto quitado', `Se eliminó ${existing.nombre} (${existing.variantLabel}) del carrito.`);
}

export function clearCart(silent = false) {
  const hadItems = Object.keys(state.items).length > 0;
  state = { ...state, items: {} };
  saveCartToStorage(state);
  emit();
  if (!silent && hadItems) {
    notifyInfo('Carrito vaciado', 'Se quitaron todos los productos del carrito.');
  }
}

export function openCartDrawer() {
  state = { ...state, isDrawerOpen: true, toast: null };
  emit();
}

export function closeCartDrawer() {
  state = { ...state, isDrawerOpen: false };
  emit();
}

export function setDesignStatus(designStatus: DesignStatus) {
  state = { ...state, designStatus };
  saveCartToStorage(state);
  emit();
}

export function setOrderNote(orderNote: string) {
  state = { ...state, orderNote };
  saveCartToStorage(state);
  emit();
}

export function dismissToast() {
  if (!state.toast) return;
  state = { ...state, toast: null };
  emit();
}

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

  const summary = calculateCartSummary(snapshot.items);
  const whatsappUrl = buildCartWhatsAppUrl(summary, snapshot.designStatus, snapshot.orderNote);

  return {
    ...snapshot,
    summary,
    whatsappUrl,
    actions: {
      addToCart,
      updateItemQty,
      removeFromCart,
      clearCart,
      openCartDrawer,
      closeCartDrawer,
      setDesignStatus,
      setOrderNote,
      dismissToast,
    },
  };
}
