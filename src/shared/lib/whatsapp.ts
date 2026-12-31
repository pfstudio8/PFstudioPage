import { SITE_CONFIG } from '@shared/config/site';

export function buildDirectWhatsAppUrl(message: string): string {
  return `https://wa.me/${SITE_CONFIG.whatsappNumber}?text=${encodeURIComponent(message)}`;
}

export function buildPhoneWhatsAppUrl(phone: string, message?: string): string | null {
  const digits = phone.replace(/[^\d]/g, '');
  if (digits.length < 8) return null;
  return message
    ? `https://wa.me/${digits}?text=${encodeURIComponent(message)}`
    : `https://wa.me/${digits}`;
}
