import { MessageCircle } from 'lucide-react';
import { SITE_CONFIG } from '@shared/config/site';
import { buildDirectWhatsAppUrl } from '@shared/lib/whatsapp';
import { useCartController } from '@features/cart';

export default function FloatingWhatsApp() {
  const { isDrawerOpen } = useCartController();

  if (isDrawerOpen) return null;

  return (
    <a
      href={buildDirectWhatsAppUrl(
        `Hola ${SITE_CONFIG.brandName}! Quiero consultar por productos sublimados.`,
      )}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chatear por WhatsApp"
      className="fixed bottom-5 right-5 z-30 inline-flex items-center gap-2.5 h-12 px-4 rounded-full bg-[#15803D] text-white font-bold text-sm shadow-lg hover:brightness-110 transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15803D]"
    >
      <MessageCircle className="w-5 h-5" aria-hidden="true" />
      <span className="hidden sm:inline">WhatsApp</span>
    </a>
  );
}
