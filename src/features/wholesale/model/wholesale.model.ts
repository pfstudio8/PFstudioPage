import { SITE_CONFIG } from '@shared/config/site';
import { applyDiscount, formatARS, getWholesaleTier } from '@shared/lib/format';
import { buildDirectWhatsAppUrl } from '@shared/lib/whatsapp';

export interface WholesaleOption {
  id: string;
  label: string;
  spec: string;
  image: string;
  alt: string;
  basePrice: number;
  isKit?: boolean;
}

export interface WholesaleNextTierHint {
  minQty: number;
  discountPct: number;
  remaining: number;
}

export interface WholesaleQuote {
  product: WholesaleOption;
  qty: number;
  discountPct: number;
  unitPrice: number;
  totalPrice: number;
  savedAmount: number;
  nextTier: WholesaleNextTierHint | null;
}

export const WHOLESALE_PRODUCTS: WholesaleOption[] = [
  {
    id: 'taza',
    label: 'Taza cerámica AAA',
    spec: '325 ml, apta microondas',
    image: '/images/product-taza.jpg',
    alt: 'Taza cerámica blanca AAA sublimada a todo color',
    basePrice: 8500,
  },
  {
    id: 'remera',
    label: 'Remera unisex premium',
    spec: 'Modal o spun, tintas HD',
    image: '/images/product-remera.jpg',
    alt: 'Remera blanca sublimada con gráfica de alta definición',
    basePrice: 18900,
  },
  {
    id: 'botella',
    label: 'Botella térmica 500 ml',
    spec: 'Acero 304, doble pared',
    image: '/images/product-botella.jpg',
    alt: 'Botella térmica blanca mate personalizada',
    basePrice: 14500,
  },
  {
    id: 'gorra',
    label: 'Gorra trucker',
    spec: 'Frente sublimado, regulable',
    image: '/images/product-gorra.jpg',
    alt: 'Gorra trucker personalizada con frente blanco sublimado',
    basePrice: 9800,
  },
  {
    id: 'totebag',
    label: 'Tote bag de lienzo',
    spec: '38×42 cm, manijas reforzadas',
    image: '/images/product-totebag.jpg',
    alt: 'Tote bag de lienzo grueso sublimada a todo color',
    basePrice: 11200,
  },
  {
    id: 'buzo',
    label: 'Buzo canguro frisa',
    spec: 'Frisa invisible, corte unisex',
    image: '/images/product-buzo.jpg',
    alt: 'Buzo canguro gris melange con estampa personalizada',
    basePrice: 36500,
  },
  {
    id: 'kit',
    label: 'Kit Corporativo (Taza + Botella + Tote)',
    spec: 'Las 3 piezas personalizadas haciendo juego en caja lista para entregar',
    image: '/images/gallery-corporate.jpg',
    alt: 'Kit corporativo con taza cerámica, botella térmica y tote bag personalizados',
    basePrice: 34200,
    isKit: true,
  },
];

export const QUICK_QUANTITIES = [10, 30, 50, 100];

export function calculateWholesaleQuote(productId: string, rawQty: number): WholesaleQuote {
  const qty = Math.min(500, Math.max(10, Math.floor(Number(rawQty) || 10)));
  const product = WHOLESALE_PRODUCTS.find((p) => p.id === productId) ?? WHOLESALE_PRODUCTS[0];
  const activeTier = getWholesaleTier(qty);
  const discountPct = activeTier?.discountPct ?? 15;
  const unitPrice = applyDiscount(product.basePrice, discountPct);
  const retailTotal = product.basePrice * qty;
  const totalPrice = unitPrice * qty;
  const savedAmount = retailTotal - totalPrice;

  const upcoming = SITE_CONFIG.wholesaleTiers.find((tier) => tier.minQty > qty);
  const nextTier = upcoming
    ? {
        minQty: upcoming.minQty,
        discountPct: upcoming.discountPct,
        remaining: upcoming.minQty - qty,
      }
    : null;

  return {
    product,
    qty,
    discountPct,
    unitPrice,
    totalPrice,
    savedAmount,
    nextTier,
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
