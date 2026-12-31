import { useEffect, useRef, useState } from 'react';
import { ApiError, apiFetch } from '@shared/lib/api';
import { buildDirectWhatsAppUrl } from '@shared/lib/whatsapp';
import { CheckCircle2, MessageCircle, Minus, Plus, ShoppingBag, Tag, Trash2, X } from 'lucide-react';
import { formatARS } from '@shared/lib/format';
import { requestConfirm } from '@shared/ui/notifications';
import { activateDrawer } from './drawer';
import { useCartController } from '../controller/cart.controller';

interface SavedOrder {
  numeroPedido: string;
  total: number;
  subtotal: number;
  descuentoMayoristaPct: number;
  descuentoMayoristaMonto: number;
  items: { cantidad: number; productoNombre: string; varianteLabel: string; subtotal: number }[];
}
const CHECKOUT_KEY = 'pfstudio_checkout_attempt_v1';
let attempt: { fingerprint: string; key: string } | null = null;
function checkoutKey(fingerprint: string) {
  try {
    const saved = JSON.parse(localStorage.getItem(CHECKOUT_KEY) || 'null');
    if (saved?.fingerprint === fingerprint && typeof saved.key === 'string') return saved.key;
  } catch { /* storage may be blocked */ }
  if (attempt?.fingerprint === fingerprint) return attempt.key;
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const hex = Array.from(bytes, n => n.toString(16).padStart(2, '0')).join('');
  const key = [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join('-');
  attempt = { fingerprint, key };
  try { localStorage.setItem(CHECKOUT_KEY, JSON.stringify(attempt)); } catch { /* optional persistence */ }
  return key;
}
function savedOrderWhatsApp(order: SavedOrder) {
  const lines = [
    'Hola PFstudio! Quiero coordinar mi pedido ' + order.numeroPedido + ':', '',
    ...order.items.map(item => '• ' + item.cantidad + 'x ' + item.productoNombre + ' (' + item.varianteLabel + ') — ' + formatARS(item.subtotal)),
    '',
  ];
  if (order.descuentoMayoristaPct > 0) lines.push('Subtotal: ' + formatARS(order.subtotal), 'Descuento mayorista (' + order.descuentoMayoristaPct + '%): -' + formatARS(order.descuentoMayoristaMonto));
  lines.push('Total estimado: ' + formatARS(order.total));
  return buildDirectWhatsAppUrl(lines.join('\n'));
}
const EMPTY_QUICK_CATEGORIES = [
  { label: 'Vasos y tazas', href: '/catalogo?categoria=vasos-tazas' },
  { label: 'Textil', href: '/catalogo?categoria=textil' },
  { label: 'Aluminio', href: '/catalogo?categoria=aluminio' },
];

export default function CartDrawerView() {
  const { isDrawerOpen, summary, whatsappUrl, actions } = useCartController();

  const closeRef = useRef<HTMLButtonElement>(null);
  const busy = useRef(false);
  const [submitting, setSubmitting] = useState(false);
  const [saved, setSaved] = useState<SavedOrder | null>(null);
  const [checkoutError, setCheckoutError] = useState('');
  async function handleCheckout() {
    if (busy.current || !summary.entries.length) return;
    busy.current = true;
    setSubmitting(true);
    setCheckoutError('');
    setSaved(null);
    const entries = summary.entries.map(entry => ({ ...entry }));
    const items = entries.map(entry => ({ productCode: entry.productId, variantCode: entry.variantId, cantidad: entry.qty }));
    const fingerprint = JSON.stringify([...items].sort((a,b) => (a.productCode + ':' + a.variantCode).localeCompare(b.productCode + ':' + b.variantCode)));
    let tab: Window | null = null;
    try {
      // Keep a user-initiated tab available for WhatsApp; send only after persistence.
      try { tab = window.open('about:blank', '_blank'); if (tab) tab.opener = null; } catch { /* fallback link */ }
      const requestKey = checkoutKey(fingerprint);
      const { transaction } = await apiFetch<{ transaction: SavedOrder }>('/api/transactions/whatsapp', { method: 'POST', json: { requestKey, items } });
      setSaved(transaction);
      actions.clearSubmittedCart(entries);
      if (attempt?.key === requestKey) attempt = null;
      try {
        const stored = JSON.parse(localStorage.getItem(CHECKOUT_KEY) || 'null');
        if (stored?.key === requestKey) localStorage.removeItem(CHECKOUT_KEY);
      } catch { /* optional persistence */ }
      try { if (tab && !tab.closed) tab.location.replace(savedOrderWhatsApp(transaction)); } catch { /* fallback link remains */ }
    } catch (err) {
      try { tab?.close(); } catch { /* optional popup */ }
      if (err instanceof ApiError && err.status === 401) {
        window.location.assign('/acceso?next=' + encodeURIComponent('/catalogo?carrito=1'));
        return;
      }
      setCheckoutError(err instanceof ApiError ? err.message : 'No pudimos verificar el registro. Reintentá sin perder tu carrito.');
    } finally {
      busy.current = false;
      setSubmitting(false);
    }
  }

  useEffect(() => {
    if (!isDrawerOpen) return;
    const trigger = document.querySelector<HTMLElement>('[data-cart-target]');
    const restore = activateDrawer(closeRef.current, trigger);

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape' && !document.querySelector('dialog[open]')) {
        actions.closeCartDrawer();
      }
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      restore();
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isDrawerOpen, actions]);

  async function handleConfirmClear() {
    const { confirmed } = await requestConfirm({
      title: '¿Vaciar tu carrito?',
      message: 'Se quitarán todos los productos cargados hasta el momento.',
      confirmLabel: 'Vaciar carrito',
      tone: 'danger',
    });
    if (confirmed && !busy.current) actions.clearCart();
  }

  const { entries, totalQty, subtotal, discountPct, discountAmount, finalTotal, nextTier } = summary;

  return (
    <>
      {/* Backdrop */}
      <div
        onClick={actions.closeCartDrawer}
        aria-hidden="true"
        className={`fixed inset-0 z-40 bg-ink/35 backdrop-blur-xs transition-opacity duration-200 ${
          isDrawerOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      />

      {/* Slide-over Studio Drawer */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Tu carrito de pedido"
        aria-hidden={!isDrawerOpen}
        inert={!isDrawerOpen || undefined}
        className={`fixed top-0 right-0 bottom-0 z-50 w-full max-w-[420px] bg-surface-lowest border-l border-ink/[0.08] shadow-[0_24px_64px_-24px_rgba(14,16,20,0.28)] flex flex-col overscroll-contain transition-[transform,visibility] ease-[var(--ease-drawer)] motion-reduce:transition-opacity ${
          isDrawerOpen
            ? 'translate-x-0 visible duration-300'
            : 'translate-x-full invisible duration-200'
        }`}
      >
        <div className="h-[2.5px] w-full cmyk-bar shrink-0" aria-hidden="true" />

        {/* Header */}
        <header className="px-5 py-4 border-b border-ink/[0.07] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="size-10 rounded-full bg-primary-container text-primary inline-flex items-center justify-center shrink-0">
              <ShoppingBag className="w-4 h-4" aria-hidden="true" />
            </span>
            <h2 className="font-display text-[22px] font-bold tracking-[-0.02em] text-ink">
              Tu pedido
            </h2>
            {totalQty > 0 && (
              <span className="font-mono-tech px-2.5 py-0.5 rounded-full bg-surface-low text-xs font-semibold text-ink-muted tabular-nums">
                {totalQty}&nbsp;u.
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {entries.length > 0 && (
              <button
                type="button"
                onClick={() => void handleConfirmClear()}
                      disabled={submitting}
                className="min-h-[36px] px-3 py-1 rounded-full text-xs font-semibold text-ink-muted hover:text-error hover:bg-rose-50 active:scale-[0.96] transition-[color,background-color,transform] duration-150 ease-[var(--ease-out)] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                Vaciar
              </button>
            )}
            <button
              type="button"
              onClick={actions.closeCartDrawer}
              ref={closeRef}
              aria-label="Cerrar carrito"
              className="inline-flex items-center justify-center w-9 h-9 rounded-full border border-ink/[0.09] bg-surface-lowest text-ink hover:border-ink hover:bg-surface-low active:scale-[0.95] transition-[border-color,background-color,transform] duration-150 ease-[var(--ease-out)] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </header>

        {/* Live Wholesale Tier Progress Strip */}
        {entries.length > 0 && (
          <div
            aria-live="polite"
            className="px-5 py-3 bg-primary-container/60 border-b border-ink/[0.07] flex flex-col gap-2 shrink-0"
          >
            {nextTier ? (
              <>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 text-ink font-medium">
                    <Tag className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
                    <span>
                      Sumá <strong className="font-mono-tech tabular-nums">{nextTier.remaining}&nbsp;u.</strong> para{' '}
                      <strong className="font-mono-tech text-primary">{nextTier.discountPct}%&nbsp;OFF</strong>
                    </span>
                  </span>
                  {discountPct > 0 && (
                    <span className="font-mono-tech text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-success-container text-success shrink-0">
                      {discountPct}% activo
                    </span>
                  )}
                </div>
                <div className="h-1.5 w-full rounded-full bg-surface-container overflow-hidden">
                  <div
                    className="h-full w-full origin-left bg-primary rounded-full transition-transform duration-260 ease-[var(--ease-out)] motion-reduce:transition-none"
                    style={{ transform: `scaleX(${nextTier.progress})` }}
                  />
                </div>
              </>
            ) : (
              <div className="flex items-center gap-2 text-xs font-semibold text-success">
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Desbloqueaste el descuento mayorista máximo ({discountPct}%&nbsp;OFF)</span>
              </div>
            )}
          </div>
        )}

        {/* Cart Items */}
        <div className="flex-1 overflow-y-auto overscroll-contain drawer-scroll px-5 py-4 flex flex-col gap-3">
          {entries.length === 0 ? (
            <div className="my-auto py-10 text-center flex flex-col items-center gap-4">
              <div className="size-16 rounded-full bg-primary-container flex items-center justify-center text-primary">
                <ShoppingBag className="w-6 h-6" aria-hidden="true" />
              </div>
              <div className="flex flex-col gap-1">
                <div className="font-display text-lg font-bold text-ink">Tu carrito está vacío</div>
                <p className="text-sm text-ink-muted max-w-[30ch] leading-relaxed text-pretty">
                  Sumá las piezas que quieras personalizar y armamos tu pedido por WhatsApp.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2">
                {EMPTY_QUICK_CATEGORIES.map((cat) => (
                  <a
                    key={cat.href}
                    href={cat.href}
                    onClick={actions.closeCartDrawer}
                    className="px-3.5 py-1.5 rounded-full border border-outline-variant bg-surface text-xs font-semibold text-ink hover:border-ink hover:text-primary transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                  >
                    {cat.label}
                  </a>
                ))}
              </div>
              <button
                type="button"
                onClick={actions.closeCartDrawer}
                className="px-6 min-h-[42px] rounded-full bg-ink text-on-primary text-sm font-semibold hover:bg-primary active:scale-[0.97] transition-[background-color,transform] duration-150 ease-[var(--ease-out)] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
              >
                Seguir viendo
              </button>
            </div>
          ) : (
            entries.map((item) => (
              <div
                key={item.key}
                className="pf-item-enter flex items-start gap-3.5 p-3 rounded-2xl bg-surface border border-outline-variant/80"
              >
                <img
                  src={item.imagen}
                  width={72}
                  height={72}
                  alt={item.nombre}
                  loading="lazy"
                  decoding="async"
                  className="w-[72px] h-[72px] rounded-xl object-cover bg-surface-lowest border border-ink/[0.06] shrink-0"
                />
                <div className="flex-1 min-w-0 flex flex-col gap-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="font-display text-base font-bold text-ink leading-snug truncate">
                        {item.nombre}
                      </h3>
                      <span className="inline-block mt-1 px-2 py-0.5 rounded-full bg-surface-lowest border border-ink/[0.08] text-xs font-medium text-ink-muted">
                        {item.variantLabel}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => actions.removeFromCart(item.key)}
                      disabled={submitting}
                      aria-label={`Eliminar ${item.nombre}`}
                      className="w-9 h-9 rounded-full inline-flex items-center justify-center text-ink-muted/80 hover:text-error hover:bg-rose-50 active:scale-[0.94] cursor-pointer transition-[color,background-color,transform] duration-150 ease-[var(--ease-out)] shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <div className="inline-flex items-center rounded-full border border-ink/[0.1] bg-surface-lowest p-0.5">
                      <button
                        type="button"
                        onClick={() => actions.updateItemQty(item.key, -1)}
                      disabled={submitting}
                        aria-label={`Quitar uno de ${item.nombre}`}
                        className="w-9 h-9 rounded-full inline-flex items-center justify-center text-ink hover:bg-surface-low active:scale-[0.94] cursor-pointer transition-[background-color,transform] duration-150 ease-[var(--ease-out)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                      >
                        <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                      <span className="font-mono-tech w-7 text-center text-xs font-semibold tabular-nums text-ink">
                        {item.qty}
                      </span>
                      <button
                        type="button"
                        onClick={() => actions.updateItemQty(item.key, 1)}
                      disabled={submitting}
                        aria-label={`Sumar uno de ${item.nombre}`}
                        className="w-9 h-9 rounded-full inline-flex items-center justify-center text-ink hover:bg-surface-low active:scale-[0.94] cursor-pointer transition-[background-color,transform] duration-150 ease-[var(--ease-out)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                      >
                        <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>

                    <div className="text-right">
                      <div className="font-mono-tech text-base font-semibold text-ink tabular-nums leading-tight">
                        {formatARS(item.unitPrice * item.qty)}
                      </div>
                      <div className="font-mono-tech text-[10.5px] text-ink-muted tabular-nums">
                        {formatARS(item.unitPrice)} c/u
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Clean WhatsApp Footer with Wholesale Breakdown */}
        <footer className="px-5 py-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] border-t border-ink/[0.07] bg-surface-lowest flex flex-col gap-3">
          {entries.length > 0 && (
            <div className="flex flex-col gap-1.5" aria-live="polite">
              {discountPct > 0 && (
                <div className="flex items-center justify-between text-xs text-success font-medium">
                  <span>Descuento mayorista ({discountPct}%&nbsp;OFF)</span>
                  <span className="font-mono-tech font-semibold tabular-nums">
                    -{formatARS(discountAmount)}
                  </span>
                </div>
              )}
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-sm font-medium text-ink-muted">Total estimado</span>
                <div className="flex items-baseline gap-2">
                  {discountPct > 0 && (
                    <span className="font-mono-tech text-xs text-ink-muted line-through tabular-nums">
                      {formatARS(subtotal)}
                    </span>
                  )}
                  <span className="font-mono-tech text-[21px] font-semibold tracking-[-0.02em] text-ink tabular-nums">
                    {formatARS(finalTotal)}
                  </span>
                </div>
              </div>
              <p className="text-[11.5px] text-ink-muted leading-snug">
                Coordinamos diseño, muestra digital y pago directo por WhatsApp.
              </p>
            </div>
          )}

          {checkoutError && <p role="alert" className="text-xs text-error">{checkoutError}</p>}
          {saved && (
            <div role="status" className="rounded-2xl bg-success-container p-3 flex flex-col gap-2 text-sm">
              <strong className="text-success">Pedido registrado: {saved.numeroPedido}</strong>
              <p className="text-xs text-ink">Pendiente de confirmación. Enviá el mensaje por WhatsApp para coordinarlo.</p>
              <a href={savedOrderWhatsApp(saved)} target="_blank" rel="noopener noreferrer" className="font-semibold text-primary underline">Abrir WhatsApp nuevamente</a>
              <a href="/mis-pedidos" className="font-semibold text-primary underline">Ver mis pedidos</a>
            </div>
          )}
          {entries.length > 0 ? (
            <>
              <p className="text-xs text-ink-muted">Guardamos tu pedido antes de abrir WhatsApp. Si todavía no ingresaste, te pediremos iniciar sesión.</p>
              <button type="button" onClick={() => void handleCheckout()} disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-5 rounded-full bg-primary text-on-primary font-semibold text-sm hover:bg-primary-hover disabled:opacity-60 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink">
                <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{submitting ? 'Registrando pedido…' : 'Pedir por WhatsApp'}</span>
              </button>
            </>
          ) : !saved && (
            <a href={whatsappUrl} target="_blank" rel="noopener noreferrer" className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-5 rounded-full border border-outline-variant text-ink font-semibold text-sm">
              <MessageCircle className="w-4 h-4" aria-hidden="true" /> Consultar por WhatsApp
            </a>
          )}
        </footer>
      </aside>
    </>
  );
}
