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
      actions.clearCart();
      actions.closeCartDrawer();
      notifySuccess(
        `Pedido ${res.transaction.numeroPedido} registrado`,
        user.perfil.codigo === 'admin'
          ? `Total ${formatARS(res.transaction.total)}. Podés gestionarlo desde el panel.`
          : `Total ${formatARS(res.transaction.total)}. Te contactaremos para coordinar la vista previa digital.`,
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
        className={`fixed inset-0 z-40 bg-ink/40 backdrop-blur-xs transition-opacity duration-200 ${
          isDrawerOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      />

      {/* Slide-over Studio Drawer */}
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
            <ShoppingBag className="w-4 h-4 text-ink" aria-hidden="true" />
            <h2 className="font-display text-lg font-bold tracking-[-0.02em] text-ink">Tu pedido</h2>
            <span className="px-2 py-0.5 rounded-xs bg-surface-low border border-outline-variant text-xs font-semibold text-ink-muted tabular-nums">
              {totalQty} u.
            </span>
          </div>
          <button
            type="button"
            onClick={actions.closeCartDrawer}
            aria-label="Cerrar carrito"
            className="inline-flex items-center justify-center w-9 h-9 rounded-sm border border-outline-variant bg-surface-lowest text-ink hover:border-ink transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </header>

        {/* Volume Progress Strip */}
        <div className="px-5 py-3 bg-surface border-b border-outline-variant">
          {wholesaleTier ? (
            <div className="flex items-center gap-2 text-xs font-semibold text-success">
              <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>
                Descuento por volumen activo: {wholesaleTier.discountPct}% OFF ({totalQty} u.).
              </span>
            </div>
          ) : (
            <div className="flex flex-col gap-1.5">
              <div className="text-xs font-medium text-ink-muted">
                {nextTierInfo
                  ? `Sumá ${nextTierInfo.remaining} u. más para activar ${nextTierInfo.tier.discountPct}% OFF por volumen`
                  : 'Descuentos por volumen desde 10 unidades'}
              </div>
              <div className="h-1 w-full bg-surface-high overflow-hidden">
                <div
                  className="h-full bg-ink transition-[width] duration-300"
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
              <div className="w-12 h-12 rounded-sm bg-surface-low border border-outline-variant flex items-center justify-center text-ink-muted">
                <ShoppingBag className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="font-display text-base font-bold text-ink">Tu carrito está vacío</div>
              <p className="text-sm text-ink-muted max-w-xs leading-relaxed">
                Elegí una pieza del catálogo para armar tu pedido y recibir la vista previa digital
                sin cargo.
              </p>
              <button
                type="button"
                onClick={actions.closeCartDrawer}
                className="mt-1 px-5 py-2.5 rounded-sm bg-ink text-on-primary text-sm font-semibold hover:bg-primary transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
              >
                Explorar catálogo
              </button>
            </div>
          ) : (
            <>
              {entries.map((item) => (
                <div
                  key={item.key}
                  className="flex items-start gap-3.5 pb-4 border-b border-outline-variant"
                >
                  <img
                    src={item.imagen}
                    width={64}
                    height={64}
                    alt={item.nombre}
                    fetchPriority="low"
                    className="w-16 h-16 rounded-sm object-cover bg-surface-low border border-outline-variant shrink-0"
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
                        className="text-ink-muted hover:text-error p-1 cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                    <span className="inline-block mt-0.5 text-xs font-medium text-ink-muted">
                      {item.variantLabel}
                    </span>

                    <div className="mt-2.5 flex items-center justify-between gap-2">
                      <div className="inline-flex items-center rounded-sm border border-outline-variant bg-surface">
                        <button
                          type="button"
                          onClick={() => actions.updateItemQty(item.key, -1)}
                          aria-label={`Quitar uno de ${item.nombre}`}
                          className="w-8 h-8 inline-flex items-center justify-center text-ink hover:bg-surface-container cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                        >
                          <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                        <span className="w-7 text-center text-xs font-semibold tabular-nums text-ink">
                          {item.qty}
                        </span>
                        <button
                          type="button"
                          onClick={() => actions.updateItemQty(item.key, 1)}
                          aria-label={`Sumar uno de ${item.nombre}`}
                          className="w-8 h-8 inline-flex items-center justify-center text-ink hover:bg-surface-container cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                        >
                          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>

                      <div className="text-right">
                        <div className="font-display text-sm font-bold text-ink tabular-nums">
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
              <div className="rounded-sm bg-surface p-4 border border-outline-variant flex flex-col gap-3">
                <div className="text-xs font-semibold text-ink">Estado de tu diseño</div>
                <div className="grid grid-cols-2 gap-2" role="group" aria-label="Estado del diseño">
                  <button
                    type="button"
                    aria-pressed={designStatus === 'ready'}
                    onClick={() => actions.setDesignStatus('ready')}
                    className={`px-3 py-2 rounded-xs text-xs font-semibold border transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                      designStatus === 'ready'
                        ? 'bg-ink text-on-primary border-ink'
                        : 'bg-surface-lowest text-ink-muted border-outline-variant hover:border-ink hover:text-ink'
                    }`}
                  >
                    Ya tengo imagen o logo
                  </button>
                  <button
                    type="button"
                    aria-pressed={designStatus === 'need-help'}
                    onClick={() => actions.setDesignStatus('need-help')}
                    className={`px-3 py-2 rounded-xs text-xs font-semibold border transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                      designStatus === 'need-help'
                        ? 'bg-ink text-on-primary border-ink'
                        : 'bg-surface-lowest text-ink-muted border-outline-variant hover:border-ink hover:text-ink'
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
                    className="w-full px-3 py-2 rounded-xs bg-surface-lowest border border-outline-variant text-xs text-ink placeholder:text-outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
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
                  <div className="flex items-center justify-between text-primary text-xs font-semibold">
                    <span>Descuento por volumen ({discountPct}% OFF)</span>
                    <span className="tabular-nums">- {formatARS(savedWholesale)}</span>
                  </div>
                </>
              )}
              <div className="flex items-center justify-between font-display text-lg font-bold text-ink pt-1">
                <span>Total estimado</span>
                <span className="tabular-nums">{formatARS(finalTotal)}</span>
              </div>
              <div className="flex items-center justify-between text-xs font-semibold text-success">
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
              <label htmlFor="cart-payment-method" className="text-[11px] font-semibold text-ink-muted">
                Método de pago
              </label>
              <select
                id="cart-payment-method"
                name="paymentMethod"
                value={selectedPaymentId}
                onChange={(e) => setSelectedPaymentId(Number(e.target.value))}
                className="w-full h-10 px-3 rounded-sm border border-outline-variant bg-surface text-xs font-medium text-ink focus-visible:bg-surface-lowest focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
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
              className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-sm bg-ink text-on-primary font-semibold text-sm hover:bg-ink/88 disabled:opacity-60 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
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
            className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-sm bg-primary text-on-primary font-semibold text-sm hover:bg-primary-hover transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          >
            <Send className="w-4 h-4" aria-hidden="true" />
            <span>{entries.length > 0 ? 'Pedir por WhatsApp' : 'Consultar por WhatsApp'}</span>
          </a>
        </footer>
      </aside>
    </>
  );
}
