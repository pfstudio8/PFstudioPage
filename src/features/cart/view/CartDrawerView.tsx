import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Loader2,
  Lock,
  Minus,
  Plus,
  Send,
  ShoppingBag,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useAuthSession } from '@features/auth';
import { SITE_CONFIG } from '@shared/config/site';
import { ApiError, apiFetch } from '@shared/lib/api';
import { formatARS } from '@shared/lib/format';
import { notifyError, notifySuccess } from '@shared/ui/notifications';
import { useCartController } from '../controller/cart.controller';

interface PaymentMethodOption {
  id: number;
  codigo: string;
  nombre: string;
  descuentoPct: number;
}

export default function CartDrawerView() {
  const { isDrawerOpen, designStatus, orderNote, summary, whatsappUrl, actions } =
    useCartController();
  const { user } = useAuthSession();

  const [paymentMethods, setPaymentMethods] = useState<PaymentMethodOption[]>([]);
  const [selectedPaymentId, setSelectedPaymentId] = useState<number | ''>('');
  const [loadingPayments, setLoadingPayments] = useState(false);
  const [submittingOrder, setSubmittingOrder] = useState(false);

  useEffect(() => {
    if (!isDrawerOpen) return;
    setLoadingPayments(true);
    apiFetch<{ paymentMethods: PaymentMethodOption[] }>('/api/catalog')
      .then((res) => {
        if (Array.isArray(res.paymentMethods) && res.paymentMethods.length > 0) {
          setPaymentMethods(res.paymentMethods);
          setSelectedPaymentId((prev) =>
            prev && res.paymentMethods.some((pm) => pm.id === prev)
              ? prev
              : res.paymentMethods[0].id,
          );
        }
      })
      .catch(() => {})
      .finally(() => setLoadingPayments(false));
  }, [isDrawerOpen]);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape' && isDrawerOpen) {
        actions.closeCartDrawer();
      }
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isDrawerOpen, actions]);

  async function handleConfirmOrder() {
    if (!user) {
      window.location.assign('/acceso?next=/&motivo=sesion_requerida');
      return;
    }
    if (entries.length === 0 || submittingOrder) return;
    if (!selectedPaymentId) {
      notifyError(
        'Método de pago no disponible',
        'No pudimos cargar los métodos de pago activos. Intentá reabrir el carrito.',
      );
      return;
    }

    setSubmittingOrder(true);
    try {
      const res = await apiFetch<{ transaction: { numeroPedido: string; total: number } }>(
        '/api/transactions',
        {
          method: 'POST',
          json: {
            clienteNombre: user.name,
            clienteEmail: user.email,
            clienteTelefono: user.whatsapp || '',
            metodoPagoId: Number(selectedPaymentId),
            designStatus,
            nota: orderNote,
            items: entries.map((e) => ({
              productCode: e.productId,
              variantCode: e.variantId,
              cantidad: e.qty,
            })),
          },
        },
      );
      actions.clearCart(true);
      actions.closeCartDrawer();
      notifySuccess(
        `Pedido ${res.transaction.numeroPedido} registrado`,
        `Total ${formatARS(res.transaction.total)}. Podés verlo o revertirlo desde tu panel.`,
      );
    } catch (err) {
      notifyError(
        'No se pudo confirmar el pedido',
        err instanceof ApiError ? err.message : 'Ocurrió un error al registrar la transacción.',
      );
    } finally {
      setSubmittingOrder(false);
    }
  }

  const {
    entries,
    totalQty,
    subtotal,
    wholesaleTier,
    nextTierInfo,
    discountPct,
    finalTotal,
    savedWholesale,
    transferTotal,
  } = summary;

  const selectedPayment = paymentMethods.find((pm) => pm.id === Number(selectedPaymentId)) || null;
  const selectedPayPct = selectedPayment ? selectedPayment.descuentoPct : SITE_CONFIG.transferDiscountPct;
  const selectedPayTotal = selectedPayment
    ? Math.max(0, finalTotal - Math.round((finalTotal * selectedPayPct) / 100))
    : transferTotal;

  return (
    <>
      {/* Backdrop */}
      <div
        onClick={actions.closeCartDrawer}
        aria-hidden="true"
        className={`fixed inset-0 z-40 bg-ink/45 backdrop-blur-xs transition-opacity duration-200 ${
          isDrawerOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      />

      {/* Slide-over Drawer */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Tu carrito de pedido"
        aria-hidden={!isDrawerOpen}
        className={`fixed top-0 right-0 bottom-0 z-50 w-full max-w-md bg-surface-lowest border-l border-outline-variant shadow-2xl flex flex-col overscroll-contain transition-transform duration-250 ease-out ${
          isDrawerOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        {/* Header */}
        <header className="px-5 py-4 border-b border-outline-variant flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-primary" aria-hidden="true" />
            <h2 className="font-display text-xl font-extrabold text-ink">Tu pedido</h2>
            <span className="px-2 py-0.5 rounded-md bg-surface-low text-xs font-bold text-ink-muted tabular-nums">
              {totalQty} u.
            </span>
          </div>
          <button
            type="button"
            onClick={actions.closeCartDrawer}
            aria-label="Cerrar carrito"
            className="inline-flex items-center justify-center w-10 h-10 rounded-full border border-outline-variant bg-surface-lowest text-ink hover:bg-surface-container transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </header>

        {/* Wholesale Progress Banner */}
        <div className="px-5 py-3 bg-surface-low border-b border-outline-variant">
          {wholesaleTier ? (
            <div className="flex items-center gap-2 text-xs font-bold text-success">
              <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                Descuento mayorista activo: {wholesaleTier.discountPct}% OFF por llevar {totalQty}{' '}
                unidades.
              </span>
            </div>
          ) : (
            <div className="flex flex-col gap-1.5">
              <div className="text-xs font-semibold text-ink-muted">
                {nextTierInfo
                  ? `Sumá ${nextTierInfo.remaining} u. más para activar ${nextTierInfo.tier.discountPct}% OFF mayorista`
                  : 'Descuentos mayoristas desde 10 unidades'}
              </div>
              <div className="h-1.5 w-full rounded-full bg-surface-high overflow-hidden">
                <div
                  className="h-full bg-primary transition-[width] duration-300"
                  style={{ width: `${Math.min(100, (totalQty / 10) * 100)}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Cart Items */}
        <div className="flex-1 overflow-y-auto overscroll-contain drawer-scroll px-5 py-4 flex flex-col gap-4">
          {entries.length === 0 ? (
            <div className="my-auto py-12 text-center flex flex-col items-center gap-3">
              <div className="w-14 h-14 rounded-full bg-surface-low flex items-center justify-center text-ink-muted">
                <ShoppingBag className="w-6 h-6" aria-hidden="true" />
              </div>
              <div className="font-display text-lg font-bold text-ink">Tu carrito está vacío</div>
              <p className="text-sm text-ink-muted max-w-xs">
                Elegí una taza, remera o accesorio del catálogo para armar tu pedido y recibir tu
                muestra gratis.
              </p>
              <button
                type="button"
                onClick={actions.closeCartDrawer}
                className="mt-1 px-5 py-2.5 rounded-full bg-primary text-on-primary text-sm font-bold hover:bg-primary-hover transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                Ver productos
              </button>
            </div>
          ) : (
            <>
              {entries.map((item) => (
                <div
                  key={item.key}
                  className="flex items-start gap-3 pb-4 border-b border-outline-variant/70"
                >
                  <img
                    src={item.imagen}
                    width={64}
                    height={64}
                    alt={item.nombre}
                    fetchPriority="low"
                    className="w-16 h-16 rounded-lg object-cover bg-surface-low border border-outline-variant/60 shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-display text-sm font-bold text-ink leading-snug">
                        {item.nombre}
                      </h3>
                      <button
                        type="button"
                        onClick={() => actions.removeFromCart(item.key)}
                        aria-label={`Eliminar ${item.nombre}`}
                        className="text-ink-muted hover:text-error p-1 rounded-md cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                    <span className="inline-block mt-0.5 px-2 py-0.5 rounded-md bg-surface-low text-[11px] font-semibold text-ink-muted">
                      {item.variantLabel}
                    </span>

                    <div className="mt-2.5 flex items-center justify-between gap-2">
                      <div className="inline-flex items-center rounded-full border border-outline-variant bg-surface">
                        <button
                          type="button"
                          onClick={() => actions.updateItemQty(item.key, -1)}
                          aria-label={`Quitar uno de ${item.nombre}`}
                          className="w-8 h-8 inline-flex items-center justify-center text-ink hover:bg-surface-container rounded-l-full cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                        >
                          <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                        <span className="w-7 text-center text-xs font-bold tabular-nums text-ink">
                          {item.qty}
                        </span>
                        <button
                          type="button"
                          onClick={() => actions.updateItemQty(item.key, 1)}
                          aria-label={`Sumar uno de ${item.nombre}`}
                          className="w-8 h-8 inline-flex items-center justify-center text-ink hover:bg-surface-container rounded-r-full cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                        >
                          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>

                      <div className="text-right">
                        <div className="text-sm font-extrabold text-ink tabular-nums">
                          {formatARS(item.unitPrice * item.qty)}
                        </div>
                        <div className="text-[11px] text-ink-muted tabular-nums">
                          {formatARS(item.unitPrice)} c/u
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              ))}

              {/* Design Status & Note */}
              <div className="rounded-xl bg-surface p-4 border border-outline-variant flex flex-col gap-3">
                <div className="text-xs font-bold text-ink">¿Cómo estamos con el diseño?</div>
                <div className="grid grid-cols-2 gap-2" role="group" aria-label="Estado del diseño">
                  <button
                    type="button"
                    aria-pressed={designStatus === 'ready'}
                    onClick={() => actions.setDesignStatus('ready')}
                    className={`px-3 py-2 rounded-lg text-xs font-bold border transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                      designStatus === 'ready'
                        ? 'bg-ink text-on-primary border-ink'
                        : 'bg-surface-lowest text-ink-muted border-outline-variant hover:text-ink'
                    }`}
                  >
                    Ya tengo imagen o logo
                  </button>
                  <button
                    type="button"
                    aria-pressed={designStatus === 'need-help'}
                    onClick={() => actions.setDesignStatus('need-help')}
                    className={`px-3 py-2 rounded-lg text-xs font-bold border transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                      designStatus === 'need-help'
                        ? 'bg-ink text-on-primary border-ink'
                        : 'bg-surface-lowest text-ink-muted border-outline-variant hover:text-ink'
                    }`}
                  >
                    Ayuda para diseñarlo
                  </button>
                </div>

                <div>
                  <label htmlFor="cart-order-note" className="sr-only">
                    Nota adicional sobre el diseño o fecha de entrega
                  </label>
                  <input
                    id="cart-order-note"
                    name="orderNote"
                    type="text"
                    autoComplete="off"
                    value={orderNote}
                    onChange={(e) => actions.setOrderNote(e.target.value)}
                    placeholder="Ej: entregar el viernes, nombre Sofía…"
                    className="w-full px-3 py-2 rounded-lg bg-surface-lowest border border-outline-variant text-xs text-ink placeholder:text-outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  />
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer Checkout */}
        <footer className="px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-outline-variant bg-surface-lowest flex flex-col gap-3">
          {entries.length > 0 && (
            <div className="flex flex-col gap-1 text-sm" aria-live="polite">
              {discountPct > 0 && (
                <>
                  <div className="flex items-center justify-between text-ink-muted text-xs">
                    <span>Subtotal</span>
                    <span className="tabular-nums">{formatARS(subtotal)}</span>
                  </div>
                  <div className="flex items-center justify-between text-primary text-xs font-bold">
                    <span>Descuento mayorista ({discountPct}% OFF)</span>
                    <span className="tabular-nums">- {formatARS(savedWholesale)}</span>
                  </div>
                </>
              )}
              <div className="flex items-center justify-between font-display text-lg font-extrabold text-ink pt-1">
                <span>Total estimado</span>
                <span className="tabular-nums">{formatARS(finalTotal)}</span>
              </div>
              <div className="flex items-center justify-between text-xs font-bold text-success">
                <span>
                  {selectedPayment
                    ? selectedPayPct > 0
                      ? `Total con ${selectedPayment.nombre} (-${selectedPayPct}%)`
                      : `Total con ${selectedPayment.nombre}`
                    : `Abonando por transferencia (-${SITE_CONFIG.transferDiscountPct}%)`}
                </span>
                <span className="tabular-nums">{formatARS(selectedPayTotal)}</span>
              </div>
            </div>
          )}

          {entries.length > 0 && paymentMethods.length > 0 && (
            <div className="flex flex-col gap-1">
              <label htmlFor="cart-payment-method" className="text-[11px] font-bold text-ink-muted">
                Método de pago
              </label>
              <select
                id="cart-payment-method"
                name="paymentMethod"
                value={selectedPaymentId}
                onChange={(e) => setSelectedPaymentId(Number(e.target.value))}
                className="w-full h-10 px-3 rounded-lg border border-outline-variant bg-surface-low text-xs font-semibold text-ink focus-visible:bg-surface-lowest focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                {paymentMethods.map((pm) => (
                  <option key={pm.id} value={pm.id} className="bg-surface-lowest text-ink">
                    {pm.nombre}
                    {pm.descuentoPct > 0 ? ` (-${pm.descuentoPct}%)` : ''}
                  </option>
                ))}
              </select>
            </div>
          )}

          {entries.length > 0 && (
            <button
              type="button"
              disabled={submittingOrder || (Boolean(user) && loadingPayments && !selectedPaymentId)}
              onClick={handleConfirmOrder}
              className="w-full inline-flex items-center justify-center gap-2 min-h-[46px] px-5 rounded-full bg-ink text-on-primary font-bold text-sm hover:bg-ink/90 disabled:opacity-60 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              {submittingOrder ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : user ? (
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Lock className="w-4 h-4" aria-hidden="true" />
              )}
              <span>
                {submittingOrder
                  ? 'Registrando pedido…'
                  : user
                    ? 'Confirmar pedido'
                    : 'Ingresá para confirmar pedido'}
              </span>
            </button>
          )}

          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full inline-flex items-center justify-center gap-2 min-h-[46px] px-6 rounded-full bg-primary text-on-primary font-bold text-sm hover:bg-primary-hover transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <Send className="w-4 h-4" aria-hidden="true" />
            <span>{entries.length > 0 ? 'Pedir por WhatsApp' : 'Consultar por WhatsApp'}</span>
          </a>
        </footer>
      </aside>
    </>
  );
}
