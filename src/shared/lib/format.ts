import { SITE_CONFIG, type WholesaleTier } from '@shared/config/site';

export function formatARS(amount: number): string {
  return `$ ${Math.round(amount).toLocaleString('es-AR')}`;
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
