import { useEffect, useRef, useState } from 'react';
import { Menu, ShoppingBag, X } from 'lucide-react';
import { getDefaultAuthorizedRoute, useAuthSession } from '@features/auth';
import { useCartController } from '../controller/cart.controller';

const NAV_ITEMS = [
  { href: '#productos', label: 'Catálogo' },
  { href: '#pasos', label: 'Proceso' },
  { href: '#trabajos', label: 'Trabajos' },
  { href: '#empresas', label: 'Mayorista' },
  { href: '#preguntas', label: 'Preguntas' },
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
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setMobileMenuOpen(false);
      }
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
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

      {mobileMenuOpen && (
        <nav
          aria-label="Menú móvil"
          className="md:hidden absolute top-full left-0 right-0 bg-surface-lowest border-b border-outline-variant px-5 py-4 flex flex-col divide-y divide-outline-variant/70 z-40 overscroll-contain"
        >
          {NAV_ITEMS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              onClick={() => setMobileMenuOpen(false)}
              className="py-3 text-[15px] font-medium text-ink hover:text-primary transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              {item.label}
            </a>
          ))}
          {hydrated && user ? (
            user.modulos.length > 0 ? (
              <a
                href={getDefaultAuthorizedRoute(user)}
                onClick={() => setMobileMenuOpen(false)}
                className="pt-3.5 pb-1 text-[15px] font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
              >
                Ir al panel ({user.perfil.nombre})
              </a>
            ) : null
          ) : (
            <a
              href="/acceso"
              onClick={() => setMobileMenuOpen(false)}
              className="pt-3.5 pb-1 text-[15px] font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              Ingresar o crear cuenta
            </a>
          )}
        </nav>
      )}
    </div>
  );
}
