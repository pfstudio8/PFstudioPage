import { SITE_CONFIG, type WholesaleTier } from '@shared/config/site';
import {
  applyDiscount,
  formatARS,
  getNextWholesaleTier,
  getTransferPrice,
  getWholesaleTier,
} from '@shared/lib/format';
import { buildDirectWhatsAppUrl } from '@shared/lib/whatsapp';
import {
  findProductById,
  findVariantById,
  getVariantUnitPrice,
} from '@features/catalog/model/product.model';

export type DesignStatus = 'ready' | 'need-help';

export interface CartEntry {
  key: string;
  productId: string;
  variantId: string;
  variantLabel: string;
  nombre: string;
  imagen: string;
  unitPrice: number;
  qty: number;
}

export interface ToastState {
  id: number;
  message: string;
}

export interface CartState {
  items: Record<string, CartEntry>;
  isDrawerOpen: boolean;
  designStatus: DesignStatus;
  orderNote: string;
  toast: ToastState | null;
  hydrated: boolean;
}

export interface CartSummary {
  entries: CartEntry[];
  totalQty: number;
  subtotal: number;
  wholesaleTier: WholesaleTier | null;
  nextTierInfo: { tier: WholesaleTier; remaining: number } | null;
  discountPct: number;
  finalTotal: number;
  savedWholesale: number;
  transferTotal: number;
}

export const CART_STORAGE_KEY = 'pfstudio_cart_v1';

export const INITIAL_CART_STATE: CartState = {
  items: {},
  isDrawerOpen: false,
  designStatus: 'ready',
  orderNote: '',
  toast: null,
  hydrated: false,
};

export function calculateCartSummary(items: Record<string, CartEntry>): CartSummary {
  const entries = Object.values(items);
  const totalQty = entries.reduce((sum, item) => sum + item.qty, 0);
  const subtotal = entries.reduce((sum, item) => sum + item.unitPrice * item.qty, 0);
  const wholesaleTier = getWholesaleTier(totalQty);
  const nextTierInfo = getNextWholesaleTier(totalQty);
  const discountPct = wholesaleTier?.discountPct ?? 0;
  const finalTotal = applyDiscount(subtotal, discountPct);
  const savedWholesale = subtotal - finalTotal;
  const transferTotal = getTransferPrice(finalTotal);

  return {
    entries,
    totalQty,
    subtotal,
    wholesaleTier,
    nextTierInfo,
    discountPct,
    finalTotal,
    savedWholesale,
    transferTotal,
  };
}

export function buildCartWhatsAppUrl(
  summary: CartSummary,
  designStatus: DesignStatus,
  orderNote: string,
): string {
  if (summary.entries.length === 0) {
    return buildDirectWhatsAppUrl(
      `Hola ${SITE_CONFIG.brandName}! Quiero consultar por productos sublimados a pedido.`,
    );
  }

  const lines: string[] = [
    `Hola ${SITE_CONFIG.brandName}! Quiero hacer este pedido:`,
    '',
    ...summary.entries.map(
      (item) =>
        `• ${item.qty}x ${item.nombre} (${item.variantLabel}) — ${formatARS(item.unitPrice * item.qty)}`,
    ),
    '',
  ];

  if (summary.discountPct > 0) {
    lines.push(`Subtotal: ${formatARS(summary.subtotal)}`);
    lines.push(
      `Descuento mayorista (${summary.discountPct}% OFF por ${summary.totalQty} u.): -${formatARS(summary.savedWholesale)}`,
    );
  }

  lines.push(`Total estimado: ${formatARS(summary.finalTotal)}`);
  lines.push(
    `Con transferencia (-${SITE_CONFIG.transferDiscountPct}%): ${formatARS(summary.transferTotal)}`,
  );
  lines.push('');
  lines.push(
    designStatus === 'ready'
      ? 'Diseño: Ya tengo la imagen/logo para enviarles.'
      : 'Diseño: Necesito ayuda para armar la muestra digital.',
  );

  const cleanNote = orderNote.trim();
  if (cleanNote) {
    lines.push(`Nota: ${cleanNote}`);
  }

  return buildDirectWhatsAppUrl(lines.join('\n'));
}

export function loadCartFromStorage(): {
  items: Record<string, CartEntry>;
  designStatus: DesignStatus;
  orderNote: string;
} {
  if (typeof window === 'undefined') {
    return { items: {}, designStatus: 'ready', orderNote: '' };
  }

  try {
    const raw = window.localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) {
      return { items: {}, designStatus: 'ready', orderNote: '' };
    }

    const parsed = JSON.parse(raw) as Partial<{
      items: Record<string, CartEntry>;
      designStatus: DesignStatus;
      orderNote: string;
    }>;

    const validItems: Record<string, CartEntry> = {};
    if (parsed.items && typeof parsed.items === 'object') {
      for (const [key, entry] of Object.entries(parsed.items)) {
        const product = findProductById(entry.productId);
        if (!product || typeof entry.qty !== 'number' || entry.qty <= 0) continue;
        const variant = findVariantById(product, entry.variantId);
        validItems[key] = {
          key,
          productId: product.id,
          variantId: variant.id,
          variantLabel: variant.label,
          nombre: product.nombre,
          imagen: product.imagen,
          unitPrice: getVariantUnitPrice(product, variant),
          qty: Math.min(999, Math.floor(entry.qty)),
        };
      }
    }

    return {
      items: validItems,
      designStatus: parsed.designStatus === 'need-help' ? 'need-help' : 'ready',
      orderNote: typeof parsed.orderNote === 'string' ? parsed.orderNote : '',
    };
  } catch {
    return { items: {}, designStatus: 'ready', orderNote: '' };
  }
}

export function saveCartToStorage(state: Pick<CartState, 'items' | 'designStatus' | 'orderNote'>) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      CART_STORAGE_KEY,
      JSON.stringify({
        items: state.items,
        designStatus: state.designStatus,
        orderNote: state.orderNote,
      }),
    );
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}
