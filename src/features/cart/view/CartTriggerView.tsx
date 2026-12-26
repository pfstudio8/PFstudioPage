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
import { activateDrawer } from './drawer';
import { useCartController } from '../controller/cart.controller';

const MOBILE_SECTION_LINKS = [
  { href: '/catalogo', label: 'Catálogo' },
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
  const menuButton = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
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
    const trigger = menuButton.current;
    const restore = activateDrawer(closeButton.current, trigger);
    const desktop = window.matchMedia('(min-width: 64rem)');
    const close = () => setMobileMenuOpen(false);
    desktop.addEventListener('change', close);

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setMobileMenuOpen(false);
      }
    }
    document.addEventListener('keydown', onKeyDown);
    return () => {
      desktop.removeEventListener('change', close);
      restore();
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileMenuOpen]);

  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  return (
    <div data-cart-controls className="flex items-center gap-0 sm:gap-2 shrink-0">
      <button
        type="button"
        onClick={openCartDrawer}
        data-cart-target
        aria-label={`Abrir carrito (${totalQty} ${totalQty === 1 ? 'producto' : 'productos'})`}
        className="relative grid size-10 place-items-center rounded-full text-ink hover:text-primary hover:bg-surface-low active:scale-95 transition-[background-color,color,transform] duration-150 ease-[var(--ease-out)]"
      >
        <ShoppingBag size={22} strokeWidth={1.85} aria-hidden="true" />
        {totalQty > 0 && (
          <span
            className={`absolute -right-0.5 top-0 inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-primary text-white text-[11px] font-bold tabular-nums shadow-xs ${
              pop ? 'animate-badge-pop' : ''
            }`}
          >
            {totalQty}
          </span>
        )}
      </button>

      <button
        type="button"
        onClick={() => setMobileMenuOpen((prev) => !prev)}
        ref={menuButton}
        data-mobile-menu-trigger
        aria-label={mobileMenuOpen ? 'Cerrar menú' : 'Abrir menú'}
        aria-expanded={mobileMenuOpen}
        className="lg:hidden inline-flex items-center justify-center w-10 h-10 shrink-0 rounded-full text-ink hover:bg-surface-low active:scale-[0.96] transition-[border-color,transform] duration-150 ease-[var(--ease-out)] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
      >
        {mobileMenuOpen ? (
          <X className="w-4 h-4" aria-hidden="true" />
        ) : (
          <Menu className="size-6" aria-hidden="true" />
        )}
      </button>

      {mounted &&
        createPortal(
          <div
            className={`lg:hidden fixed inset-0 z-50 flex justify-end ${
              mobileMenuOpen ? 'pointer-events-auto' : 'pointer-events-none'
            }`}
            role="dialog"
            aria-modal="true"
            aria-label="Menú principal móvil"
            aria-hidden={!mobileMenuOpen}
            inert={!mobileMenuOpen || undefined}
          >
            {/* Backdrop */}
            <div
              aria-hidden="true"
              onClick={() => setMobileMenuOpen(false)}
              className={`fixed inset-0 bg-ink/40 backdrop-blur-[2px] transition-opacity duration-200 ${
                mobileMenuOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
              }`}
            />

            {/* Tactile Mobile App Drawer */}
            <nav
              aria-label="Navegación móvil"
              className={`relative z-10 w-[min(88vw,340px)] h-dvh bg-surface-lowest border-l border-outline-variant shadow-[0_24px_64px_-24px_rgba(14,16,20,0.3)] flex flex-col overscroll-contain pt-[env(safe-area-inset-top)] transition-[transform,visibility] ease-[var(--ease-drawer)] motion-reduce:transition-opacity ${
                mobileMenuOpen
                  ? 'translate-x-0 visible duration-300'
                  : 'translate-x-full invisible duration-200'
              }`}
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
                  ref={closeButton}
                  aria-label="Cerrar menú"
                  className="inline-flex items-center justify-center w-10 h-10 rounded-full border border-outline-variant bg-surface text-ink hover:border-ink active:scale-[0.95] transition-[border-color,transform] duration-150 ease-[var(--ease-out)] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
              <div className="h-[2.5px] w-full cmyk-bar shrink-0" aria-hidden="true" />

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

                <p className="font-medium text-[13.5px] text-ink-muted leading-relaxed text-pretty">
                  Muestra digital sin cargo antes de estampar. Producción en{' '}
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
                  className="w-full inline-flex items-center justify-center gap-2 min-h-[46px] px-4 rounded-full bg-ink text-on-primary text-sm font-semibold hover:bg-primary active:scale-[0.97] transition-[background-color,transform] duration-150 ease-[var(--ease-out)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                >
                  <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Enviar diseño por WhatsApp</span>
                </a>

                {isAdminPanelUser && user ? (
                  <a
                    href={getDefaultAuthorizedRoute(user)}
                    onClick={() => setMobileMenuOpen(false)}
                    className="w-full inline-flex items-center justify-center gap-2 min-h-[42px] px-4 rounded-full border border-outline-variant bg-surface-lowest text-ink text-xs font-semibold hover:border-ink active:scale-[0.97] transition-[border-color,transform] duration-150 ease-[var(--ease-out)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                  >
                    <LayoutDashboard className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
                    <span>Ir al panel de administración</span>
                  </a>
                ) : !hydrated || !user ? (
                  <a
                    href="/acceso"
                    onClick={() => setMobileMenuOpen(false)}
                    className="w-full inline-flex items-center justify-center gap-2 min-h-[42px] px-4 rounded-full border border-outline-variant bg-surface-lowest text-ink text-xs font-semibold hover:border-ink active:scale-[0.97] transition-[border-color,transform] duration-150 ease-[var(--ease-out)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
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
