import { SITE_CONFIG, type WholesaleTier } from '@shared/config/site';

const ARS_INTEGER_FORMATTER = new Intl.NumberFormat('es-AR', {
  maximumFractionDigits: 0,
});

export function formatARS(amount: number): string {
  return `$\u00A0${ARS_INTEGER_FORMATTER.format(Math.round(amount))}`;
}

export function getWholesaleTier(totalQty: number): WholesaleTier | null {
  if (totalQty <= 0) return null;
  let matched: WholesaleTier | null = null;
  for (const tier of SITE_CONFIG.wholesaleTiers) {
    if (totalQty >= tier.minQty) {
      matched = tier;
    }
  }
  return matched;
}

export function getNextWholesaleTier(totalQty: number): {
  tier: WholesaleTier;
  remaining: number;
} | null {
  for (const tier of SITE_CONFIG.wholesaleTiers) {
    if (totalQty < tier.minQty) {
      return {
        tier,
        remaining: tier.minQty - totalQty,
      };
    }
  }
  return null;
}

export function applyDiscount(amount: number, discountPct: number): number {
  if (discountPct <= 0) return Math.round(amount);
  return Math.round(amount * (1 - discountPct / 100));
}

export function getTransferPrice(amount: number): number {
  return applyDiscount(amount, SITE_CONFIG.transferDiscountPct);
}
