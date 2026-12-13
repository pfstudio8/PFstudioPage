import { useEffect, useRef, useState } from 'react';
import { Menu, ShoppingBag, X } from 'lucide-react';
import { useCartController } from '../controller/cart.controller';

const NAV_ITEMS = [
  { href: '#productos', label: 'Productos' },
  { href: '#pasos', label: 'Cómo pedir' },
  { href: '#trabajos', label: 'Trabajos' },
  { href: '#empresas', label: 'Mayorista' },
  { href: '#preguntas', label: 'Preguntas' },
];

export default function CartTriggerView() {
  const {
    summary: { totalQty },
    actions: { openCartDrawer },
  } = useCartController();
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
        className="inline-flex items-center justify-center gap-1.5 sm:gap-2 min-h-[38px] sm:min-h-[42px] px-2.5 sm:px-4 rounded-full border border-outline-variant bg-surface-lowest text-ink font-bold text-sm whitespace-nowrap shadow-xs hover:bg-surface-container transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        <ShoppingBag className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
        <span className="hidden sm:inline">Carrito</span>
        <span
          className={`inline-flex items-center justify-center min-w-[20px] h-[20px] sm:min-w-[22px] sm:h-[22px] px-1.5 rounded-full bg-primary text-on-primary text-[11px] sm:text-xs font-bold tabular-nums ${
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
        className="md:hidden inline-flex items-center justify-center w-[38px] h-[38px] sm:w-[42px] sm:h-[42px] shrink-0 rounded-full border border-outline-variant bg-surface-lowest text-ink hover:bg-surface-container transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        {mobileMenuOpen ? <X className="w-5 h-5" aria-hidden="true" /> : <Menu className="w-5 h-5" aria-hidden="true" />}
      </button>

      {mobileMenuOpen && (
        <nav
          aria-label="Menú móvil"
          className="md:hidden absolute top-full left-0 right-0 bg-surface-lowest border-b border-outline-variant shadow-lg px-5 py-4 flex flex-col gap-1 z-40 overscroll-contain"
        >
          {NAV_ITEMS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              onClick={() => setMobileMenuOpen(false)}
              className="py-2.5 px-3 rounded-lg text-base font-semibold text-ink hover:bg-surface-low transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              {item.label}
            </a>
          ))}
          <a
            href="/acceso"
            onClick={() => setMobileMenuOpen(false)}
            className="mt-2 py-2.5 px-3 rounded-lg text-base font-bold text-primary bg-primary-container/60 hover:bg-primary-container transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            Ingresar o crear cuenta
          </a>
        </nav>
      )}
    </div>
  );
}
