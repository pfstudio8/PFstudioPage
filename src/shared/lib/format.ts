import { SITE_CONFIG, type WholesaleTier } from '@shared/config/site';

const ARS_INTEGER_FORMATTER = new Intl.NumberFormat('es-AR', {
  maximumFractionDigits: 0,
});

const SHORT_DATE_AR_FORMATTER = new Intl.DateTimeFormat('es-AR', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

export function formatARS(amount: number): string {
  return `$\u00A0${ARS_INTEGER_FORMATTER.format(Math.round(amount))}`;
}

export function parseServerDate(raw: string | null | undefined): Date | null {
  if (!raw) return null;
  const str = String(raw).trim();
  const iso = str.includes('T') ? str : `${str.replace(' ', 'T')}Z`;
  const parsed = new Date(iso);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function formatShortDateAR(raw: string | null | undefined): string {
  if (!raw) return '—';
  const parsed = parseServerDate(raw);
  if (!parsed) return String(raw).trim();
  return SHORT_DATE_AR_FORMATTER.format(parsed);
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

export function applyDiscount(amount: number, discountPct: number): number {
  if (discountPct <= 0) return Math.round(amount);
  return Math.round(amount * (1 - discountPct / 100));
}
