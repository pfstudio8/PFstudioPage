import { SITE_CONFIG } from '@shared/config/site';
import { applyDiscount, formatARS, getWholesaleTier } from '@shared/lib/format';
import { buildDirectWhatsAppUrl } from '@shared/lib/whatsapp';

export interface WholesaleOption {
  id: string;
  label: string;
  basePrice: number;
}

export interface WholesaleQuote {
  product: WholesaleOption;
  qty: number;
  discountPct: number;
  unitPrice: number;
  retailTotal: number;
  totalPrice: number;
  savedAmount: number;
}

export const WHOLESALE_PRODUCTS: WholesaleOption[] = [
  { id: 'taza', label: 'Taza cerámica AAA', basePrice: 8500 },
  { id: 'remera', label: 'Remera unisex premium', basePrice: 18900 },
  { id: 'botella', label: 'Botella térmica 500ml', basePrice: 14500 },
  { id: 'gorra', label: 'Gorra trucker', basePrice: 9800 },
  { id: 'totebag', label: 'Tote bag de lienzo', basePrice: 11200 },
  { id: 'buzo', label: 'Buzo canguro frisa', basePrice: 32500 },
  { id: 'kit', label: 'Kit Corporativo (Taza + Botella + Tote)', basePrice: 34200 },
];

export const QUICK_QUANTITIES = [10, 25, 50, 100];

export const WHOLESALE_PERKS = [
  { text: '15% OFF desde 10 unidades', dotClass: 'text-cmyk-cyan' },
  { text: '25% OFF desde 30 unidades', dotClass: 'text-cmyk-magenta' },
  { text: '30% OFF desde 100 unidades', dotClass: 'text-cmyk-yellow' },
  { text: 'Emitimos Factura A o B', dotClass: 'text-cmyk-cyan' },
] as const;

export function calculateWholesaleQuote(productId: string, qty: number): WholesaleQuote {
  const product = WHOLESALE_PRODUCTS.find((p) => p.id === productId) ?? WHOLESALE_PRODUCTS[0];
  const activeTier = getWholesaleTier(qty);
  const discountPct = activeTier?.discountPct ?? 15;
  const unitPrice = applyDiscount(product.basePrice, discountPct);
  const retailTotal = product.basePrice * qty;
  const totalPrice = unitPrice * qty;
  const savedAmount = retailTotal - totalPrice;

  return {
    product,
    qty,
    discountPct,
    unitPrice,
    retailTotal,
    totalPrice,
    savedAmount,
  };
}

export function buildWholesaleQuoteUrl(quote: WholesaleQuote): string {
  const lines = [
    `Hola ${SITE_CONFIG.brandName}! Quiero cotizar un pedido mayorista / corporativo:`,
    '',
    `• Producto: ${quote.product.label}`,
    `• Cantidad: ${quote.qty} unidades`,
    `• Descuento aplicado: ${quote.discountPct}% OFF`,
    `• Valor unitario estimado: ${formatARS(quote.unitPrice)}`,
    `• Total estimado: ${formatARS(quote.totalPrice)}`,
    '',
    '¿Me confirman disponibilidad y tiempos de entrega?',
  ];
  return buildDirectWhatsAppUrl(lines.join('\n'));
}
