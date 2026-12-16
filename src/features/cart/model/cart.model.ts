import { SITE_CONFIG } from '@shared/config/site';
import { applyDiscount, formatARS, getWholesaleTier } from '@shared/lib/format';
import { buildDirectWhatsAppUrl } from '@shared/lib/whatsapp';
import {
  findProductById,
  findVariantById,
  getVariantUnitPrice,
} from '@features/catalog/model/product.model';

interface CartEntry {
  key: string;
  productId: string;
  variantId: string;
  variantLabel: string;
  nombre: string;
  imagen: string;
  unitPrice: number;
  qty: number;
}

export interface CartState {
  items: Record<string, CartEntry>;
  isDrawerOpen: boolean;
  hydrated: boolean;
}

interface CartNextTier {
  minQty: number;
  discountPct: number;
  remaining: number;
  progress: number;
}

interface CartSummary {
  entries: CartEntry[];
  totalQty: number;
  subtotal: number;
  discountPct: number;
  discountAmount: number;
  finalTotal: number;
  nextTier: CartNextTier | null;
}

export const CART_STORAGE_KEY = 'pfstudio_cart_v1';

export const INITIAL_CART_STATE: CartState = {
  items: {},
  isDrawerOpen: false,
  hydrated: false,
};

function isSafeImagePath(value: unknown): value is string {
  if (typeof value !== 'string' || value.length === 0 || value.length > 300) return false;
  if (/[\u0000-\u001f\u007f\\]/.test(value)) return false;
  if (value.startsWith('/images/') && !value.includes('..')) return true;
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

export function calculateCartSummary(items: Record<string, CartEntry>): CartSummary {
  const entries = Object.values(items);
  const totalQty = entries.reduce((sum, item) => sum + item.qty, 0);
  const subtotal = entries.reduce((sum, item) => sum + item.unitPrice * item.qty, 0);

  const activeTier = getWholesaleTier(totalQty);
  const discountPct = activeTier?.discountPct ?? 0;
  const finalTotal = applyDiscount(subtotal, discountPct);
  const discountAmount = Math.max(0, subtotal - finalTotal);

  const upcoming = SITE_CONFIG.wholesaleTiers.find((t) => totalQty < t.minQty) ?? null;
  const nextTier: CartNextTier | null = upcoming
    ? {
        minQty: upcoming.minQty,
        discountPct: upcoming.discountPct,
        remaining: upcoming.minQty - totalQty,
        progress: Math.min(1, Math.max(0.04, totalQty / upcoming.minQty)),
      }
    : null;

  return {
    entries,
    totalQty,
    subtotal,
    discountPct,
    discountAmount,
    finalTotal,
    nextTier,
  };
}

export function buildCartWhatsAppUrl(summary: CartSummary): string {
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
    lines.push(
      `Subtotal: ${formatARS(summary.subtotal)}`,
      `Descuento mayorista (${summary.discountPct}% OFF): -${formatARS(summary.discountAmount)}`,
    );
  }
  lines.push(`Total estimado: ${formatARS(summary.finalTotal)}`);

  return buildDirectWhatsAppUrl(lines.join('\n'));
}

export function loadCartFromStorage(): { items: Record<string, CartEntry> } {
  if (typeof window === 'undefined') {
    return { items: {} };
  }

  try {
    const raw = window.localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) {
      return { items: {} };
    }

    const parsed = JSON.parse(raw) as Partial<{ items: Record<string, CartEntry> }>;
    const validItems: Record<string, CartEntry> = {};

    if (parsed.items && typeof parsed.items === 'object') {
      for (const [key, entry] of Object.entries(parsed.items)) {
        if (!entry || typeof entry !== 'object') continue;
        if (typeof entry.qty !== 'number' || !Number.isFinite(entry.qty) || entry.qty <= 0) {
          continue;
        }
        const safeQty = Math.min(999, Math.floor(entry.qty));
        const staticProduct = typeof entry.productId === 'string' ? findProductById(entry.productId) : undefined;

        if (staticProduct) {
          const variant = findVariantById(staticProduct, String(entry.variantId || ''));
          const safePrice =
            typeof entry.unitPrice === 'number' && Number.isFinite(entry.unitPrice) && entry.unitPrice >= 0
              ? entry.unitPrice
              : getVariantUnitPrice(staticProduct, variant);
          validItems[key] = {
            key,
            productId: staticProduct.id,
            variantId: variant.id,
            variantLabel:
              typeof entry.variantLabel === 'string' && entry.variantLabel.trim()
                ? entry.variantLabel.slice(0, 120)
                : variant.label,
            nombre:
              typeof entry.nombre === 'string' && entry.nombre.trim()
                ? entry.nombre.slice(0, 160)
                : staticProduct.nombre,
            imagen: isSafeImagePath(entry.imagen) ? entry.imagen : staticProduct.imagen,
            unitPrice: safePrice,
            qty: safeQty,
          };
        } else if (
          typeof entry.productId === 'string' &&
          entry.productId.trim() &&
          typeof entry.variantId === 'string' &&
          entry.variantId.trim() &&
          typeof entry.nombre === 'string' &&
          entry.nombre.trim() &&
          typeof entry.variantLabel === 'string' &&
          entry.variantLabel.trim() &&
          typeof entry.unitPrice === 'number' &&
          Number.isFinite(entry.unitPrice) &&
          entry.unitPrice >= 0
        ) {
          // Preserve live DB-created products safely after reload
          validItems[key] = {
            key,
            productId: entry.productId.slice(0, 40),
            variantId: entry.variantId.slice(0, 40),
            variantLabel: entry.variantLabel.slice(0, 120),
            nombre: entry.nombre.slice(0, 160),
            imagen: isSafeImagePath(entry.imagen) ? entry.imagen : '/images/product-taza.jpg',
            unitPrice: entry.unitPrice,
            qty: safeQty,
          };
        }
      }
    }

    return { items: validItems };
  } catch {
    return { items: {} };
  }
}

export function saveCartToStorage(state: Pick<CartState, 'items'>) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify({ items: state.items }));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}
