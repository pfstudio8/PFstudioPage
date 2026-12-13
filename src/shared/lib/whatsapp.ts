import { SITE_CONFIG } from '@shared/config/site';

export function buildDirectWhatsAppUrl(message: string): string {
  return `https://wa.me/${SITE_CONFIG.whatsappNumber}?text=${encodeURIComponent(message)}`;
}
