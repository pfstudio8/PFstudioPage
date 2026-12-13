import { useState } from 'react';
import { SITE_CONFIG } from '@shared/config/site';
import { buildDirectWhatsAppUrl } from '@shared/lib/whatsapp';
import { FAQ_ITEMS } from '../model/faq.model';

export function useFaqController() {
  const [openId, setOpenId] = useState<string | null>(FAQ_ITEMS[0]?.id ?? null);

  function toggleItem(id: string) {
    setOpenId((prev) => (prev === id ? null : id));
  }

  const supportWhatsAppUrl = buildDirectWhatsAppUrl(
    `Hola ${SITE_CONFIG.brandName}! Tengo una consulta antes de hacer mi pedido.`,
  );

  return {
    items: FAQ_ITEMS,
    openId,
    supportWhatsAppUrl,
    toggleItem,
  };
}
