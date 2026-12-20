import { MessageCircle } from 'lucide-react';
import { SITE_CONFIG } from '@shared/config/site';
import { buildDirectWhatsAppUrl } from '@shared/lib/whatsapp';

export default function FloatingWhatsApp() {
  return (
    <a
      href={buildDirectWhatsAppUrl(
        `Hola ${SITE_CONFIG.brandName}, quiero consultar por productos sublimados.`,
      )}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chatear por WhatsApp"
      className="fixed bottom-[max(1.25rem,env(safe-area-inset-bottom))] right-[max(1.25rem,env(safe-area-inset-right))] z-30 inline-flex items-center gap-2 h-11 px-4 rounded-full bg-ink text-on-primary border border-ink font-semibold text-xs sm:text-sm shadow-[0_12px_28px_-10px_rgba(14,16,20,0.42)] hover:bg-primary hover:border-primary active:scale-[0.97] transition-[background-color,border-color,transform,box-shadow] duration-150 ease-[var(--ease-out)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
    >
      <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
      <span className="hidden sm:inline">WhatsApp</span>
    </a>
  );
}
