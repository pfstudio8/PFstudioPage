import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronRight,
  LayoutDashboard,
  Menu,
  MessageCircle,
  ShoppingBag,
  User,
  X,
} from 'lucide-react';
import { getDefaultAuthorizedRoute, useAuthSession } from '@features/auth';
import { SITE_CONFIG } from '@shared/config/site';
import { buildDirectWhatsAppUrl } from '@shared/lib/whatsapp';
import { useCartController } from '../controller/cart.controller';

const MOBILE_SECTION_LINKS = [
  { href: '/catalogo', label: 'Categorías' },
  { href: '/#pasos', label: 'Cómo trabajamos tu pedido' },
  { href: '/#empresas', label: 'Pedidos mayoristas' },
  { href: '/#trabajos', label: 'Trabajos entregados' },
  { href: '/#preguntas', label: 'Preguntas frecuentes' },
];

export default function CartTriggerView() {
  const {
    summary: { totalQty },
    actions: { openCartDrawer },
  } = useCartController();
  const { user, hydrated } = useAuthSession();
  const [pop, setPop] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const prevQtyRef = useRef(0);

  const isAdminPanelUser = Boolean(
    hydrated && user && user.perfil.codigo === 'admin' && user.modulos.length > 0,
  );
  const directWhatsAppHref = buildDirectWhatsAppUrl(
    `Hola ${SITE_CONFIG.brandName}, quiero consultar por un pedido personalizado.`,
  );

  useEffect(() => {
    if (totalQty > prevQtyRef.current) {
      setPop(true);
      const timer = setTimeout(() => setPop(false), 300);
      prevQtyRef.current = totalQty;
      return () => clearTimeout(timer);
    }
    prevQtyRef.current = totalQty;
  }, [totalQty]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setMobileMenuOpen(false);
      }
    }
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileMenuOpen]);

  return (
    <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
      <button
        type="button"
        onClick={openCartDrawer}
        aria-label={`Abrir carrito (${totalQty} productos)`}
        className="inline-flex items-center justify-center gap-1.5 sm:gap-2 min-h-[38px] px-2.5 sm:px-3.5 rounded-sm bg-ink text-on-primary font-medium text-xs sm:text-[13px] whitespace-nowrap hover:bg-ink/88 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
      >
        <ShoppingBag className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span className="hidden sm:inline">Carrito</span>
        <span
          className={`inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-xs bg-primary text-on-primary text-[11px] font-bold tabular-nums ${
            pop ? 'animate-badge-pop' : ''
          }`}
        >
          {totalQty}
        </span>
      </button>

      <button
        type="button"
        onClick={() => setMobileMenuOpen((prev) => !prev)}
        aria-label={mobileMenuOpen ? 'Cerrar menú' : 'Abrir menú'}
        aria-expanded={mobileMenuOpen}
        className="md:hidden inline-flex items-center justify-center w-[38px] h-[38px] shrink-0 rounded-sm border border-outline-variant bg-surface-lowest text-ink hover:border-ink transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
      >
        {mobileMenuOpen ? (
          <X className="w-4 h-4" aria-hidden="true" />
        ) : (
          <Menu className="w-4 h-4" aria-hidden="true" />
        )}
      </button>

      {mobileMenuOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="md:hidden fixed inset-0 z-50 flex justify-end"
            role="dialog"
            aria-modal="true"
            aria-label="Menú principal móvil"
          >
            {/* Backdrop */}
            <div
              aria-hidden="true"
              onClick={() => setMobileMenuOpen(false)}
              className="fixed inset-0 bg-ink/45 backdrop-blur-[2px]"
            />

            {/* Tactile Mobile App Drawer */}
            <nav
              aria-label="Navegación móvil"
              className="relative z-10 w-[min(88vw,340px)] h-dvh bg-surface-lowest border-l border-outline-variant flex flex-col overscroll-contain pt-[env(safe-area-inset-top)]"
            >
              {/* Drawer Header */}
              <div className="h-16 px-4 flex items-center justify-between border-b border-outline-variant shrink-0">
                <div className="flex flex-col">
                  <span
                    translate="no"
                    className="font-display text-[17px] font-bold tracking-[-0.03em] text-ink leading-tight"
                  >
                    {SITE_CONFIG.brandName}
                  </span>
                  <span className="text-[11px] text-ink-muted">{SITE_CONFIG.tagline}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Cerrar menú"
                  className="inline-flex items-center justify-center w-10 h-10 rounded-sm border border-outline-variant bg-surface text-ink hover:border-ink transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
              <div className="h-[2px] w-full cmyk-bar shrink-0" aria-hidden="true" />

              {/* Scrollable Navigation Links */}
              <div className="flex-1 overflow-y-auto px-4 py-4 flex flex-col gap-5 drawer-scroll">
                <div className="flex flex-col border-b border-outline-variant divide-y divide-outline-variant/80">
                  {MOBILE_SECTION_LINKS.map((item) => (
                    <a
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileMenuOpen(false)}
                      className="min-h-[48px] py-3 flex items-center justify-between gap-3 text-[15px] font-medium text-ink hover:text-primary transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                    >
                      <span>{item.label}</span>
                      <ChevronRight className="w-4 h-4 text-outline shrink-0" aria-hidden="true" />
                    </a>
                  ))}
                </div>

                <p className="font-editorial italic text-[13.5px] text-ink-muted leading-relaxed">
                  Muestra digital sin cargo antes de estampar · Producción en{' '}
                  {SITE_CONFIG.productionTime}.
                </p>
              </div>

            {/* Sticky Thumb-Friendly Action Dock */}
            <div className="border-t border-outline-variant bg-surface p-4 pb-[max(1rem,env(safe-area-inset-bottom))] flex flex-col gap-2.5 shrink-0">
              <a
                href={directWhatsAppHref}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setMobileMenuOpen(false)}
                className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-sm bg-ink text-on-primary text-sm font-semibold hover:bg-primary transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
              >
                <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Enviar diseño por WhatsApp</span>
              </a>

              {isAdminPanelUser && user ? (
                <a
                  href={getDefaultAuthorizedRoute(user)}
                  onClick={() => setMobileMenuOpen(false)}
                  className="w-full inline-flex items-center justify-center gap-2 min-h-[42px] px-4 rounded-sm border border-outline-variant bg-surface-lowest text-ink text-xs font-semibold hover:border-ink transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                >
                  <LayoutDashboard className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
                  <span>Ir al panel de administración</span>
                </a>
              ) : !hydrated || !user ? (
                <a
                  href="/acceso"
                  onClick={() => setMobileMenuOpen(false)}
                  className="w-full inline-flex items-center justify-center gap-2 min-h-[42px] px-4 rounded-sm border border-outline-variant bg-surface-lowest text-ink text-xs font-semibold hover:border-ink transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                >
                  <User className="w-3.5 h-3.5 text-ink-muted shrink-0" aria-hidden="true" />
                  <span>Ingresar o crear cuenta</span>
                </a>
              ) : null}
            </div>
          </nav>
        </div>,
          document.body,
        )}
    </div>
  );
}
