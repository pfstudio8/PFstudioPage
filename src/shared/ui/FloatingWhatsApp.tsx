import { useEffect, useState } from 'react';
import { SITE_CONFIG } from '@shared/config/site';
import { buildDirectWhatsAppUrl } from '@shared/lib/whatsapp';

export default function FloatingWhatsApp() {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 300);
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, []);

  return (
    <a
      href={buildDirectWhatsAppUrl(
        `Hola ${SITE_CONFIG.brandName}, quiero consultar por productos sublimados.`,
      )}
      target="_blank"
      rel="noopener noreferrer"
      data-floating-control
      aria-label="Chatear por WhatsApp"
      title="Chatear por WhatsApp"
      className={`fixed bottom-[max(1.25rem,env(safe-area-inset-bottom))] right-[max(1.25rem,env(safe-area-inset-right))] z-30 grid place-items-center size-12 sm:size-14 rounded-full bg-[#0A8F50] text-white shadow-[0_8px_22px_-6px_rgba(7,118,65,0.48)] hover:bg-[#077641] [@media(hover:hover)_and_(pointer:fine)]:hover:scale-105 active:scale-95 transition-[background-color,transform,opacity] duration-200 ease-[var(--ease-out)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
        scrolled
          ? 'opacity-100 scale-100 pointer-events-auto'
          : 'opacity-0 scale-95 pointer-events-none sm:opacity-100 sm:scale-100 sm:pointer-events-auto'
      }`}
    >
      <svg width="30" height="30" viewBox="0 0 32 32" aria-hidden="true" fill="currentColor">
        <path fill="none" stroke="currentColor" strokeWidth="2.4" d="M5 22.3a12.9 12.9 0 1 1 4.9 4.9l-6.8 1.9Z" />
        <path d="M10.9 9.1q-2.4 1.7-1.6 4.8c1.2 4.5 6.4 9 10.7 9.1 2.5 0 3.9-2.3 3.6-3.6l-4.4-2.1-1.8 2a11 11 0 0 1-5-4.7l1.6-2-1.6-3.7Z" />
      </svg>
    </a>
  );
}
