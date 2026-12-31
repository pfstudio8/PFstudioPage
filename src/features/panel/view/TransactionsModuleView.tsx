import { useCallback, useEffect, useRef, useState, type SubmitEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  History,
  Loader2,
  Plus,
  RotateCcw,
  ShoppingCart,
  Trash2,
} from 'lucide-react';
import { useAuthSession } from '@features/auth';
import { ApiError, apiFetch } from '@shared/lib/api';
import { applyDiscount, formatARS } from '@shared/lib/format';
import { isValidEmailFormat, isValidPhoneFormat } from '@shared/lib/validation';
import {
  notifyError,
  notifySuccess,
  notifyWarning,
  requestConfirm,
} from '@shared/ui/notifications';
import PanelShell from './PanelShell';

interface ProductVariantOption {
  id: number;
  label: string;
  extraPrice: number;
  stock: number;
  activo: boolean;
}

interface ProductOption {
  id: number;
  nombre: string;
  precioBase: number;
  descuentoPct?: number;
  activo: boolean;
  variantes: ProductVariantOption[];
}

interface PaymentMethodOption {
  id: number;
  nombre: string;
  descuentoPct: number;
  activo: boolean;
}

interface OrderStatusOption {
  id: number;
  codigo: string;
  nombre: string;
  color: string;
  activo: boolean;
}

interface TransactionItem {
  id: number;
  productoNombre: string;
  varianteLabel: string;
  cantidad: number;
  precioUnitario: number;
  subtotal: number;
  stockActual: number | null;
}

interface TransactionRow {
  id: number;
  numeroPedido: string;
  clienteNombre: string;
  clienteEmail: string;
  clienteTelefono: string;
  metodoPagoNombre: string;
  estadoId: number;
  estadoCodigo: string;
  estadoNombre: string;
  estadoColor: string;
  nota: string;
  subtotal: number;
  descuentoMayoristaPct: number;
  descuentoMayoristaMonto: number;
  descuentoPagoPct: number;
  descuentoPagoMonto: number;
  total: number;
  revertido: boolean;
  revertidoAt: string | null;
  revertidoMotivo: string | null;
  revertidoPorNombre: string | null;
  createdAt: string;
  items: TransactionItem[];
}

interface TransactionLogRow {
  id: number;
  numeroPedido: string | null;
  usuarioNombre: string | null;
  accion: string;
  detalle: string;
  createdAt: string;
}

interface DraftLine {
  varianteId: number;
  cantidad: number;
}

export default function TransactionsModuleView({
  scope = 'all',
}: {
  scope?: 'all' | 'mine';
}) {
  const { user } = useAuthSession();
  const isFullManagement = scope === 'all';

  const [transactions, setTransactions] = useState<TransactionRow[]>([]);
  const [logs, setLogs] = useState<TransactionLogRow[]>([]);
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethodOption[]>([]);
  const [orderStatuses, setOrderStatuses] = useState<OrderStatusOption[]>([]);
  const [loading, setLoading] = useState(true);

  // Order creation form state
  const [clienteNombre, setClienteNombre] = useState('');
  const [clienteEmail, setClienteEmail] = useState('');
  const [clienteTelefono, setClienteTelefono] = useState('');
  const [metodoPagoId, setMetodoPagoId] = useState<number | ''>('');
  const [nota, setNota] = useState('');
  const [simularFalloRollback, setSimularFalloRollback] = useState(false);
  const [lines, setLines] = useState<DraftLine[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const initializedCustomerRef = useRef(false);

  useEffect(() => {
    if (user && !initializedCustomerRef.current) {
      initializedCustomerRef.current = true;
      setClienteNombre(user.name);
      setClienteEmail(user.email);
      setClienteTelefono(user.whatsapp || '');
    }
  }, [user]);

  const flatVariants = products
    .filter((p) => p.activo)
    .flatMap((p) =>
      p.variantes
        .filter((v) => v.activo)
        .map((v) => {
          const pct = Number(p.descuentoPct || 0);
          const listPrice = p.precioBase + v.extraPrice;
          return {
            id: v.id,
            label: `${p.nombre} — ${v.label}${pct > 0 ? ` (${pct}% OFF)` : ''}`,
            unitPrice: pct > 0 ? applyDiscount(listPrice, pct) : listPrice,
            stock: v.stock,
          };
        }),
    );

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [txRes, prodRes, pmRes, stRes] = await Promise.all([
        apiFetch<{ transactions: TransactionRow[]; logs: TransactionLogRow[] }>(
          `/api/transactions?scope=${scope}`,
        ),
        apiFetch<{ products: ProductOption[] }>('/api/masters/products'),
        apiFetch<{ paymentMethods: PaymentMethodOption[] }>('/api/masters/payment-methods'),
        apiFetch<{ orderStatuses: OrderStatusOption[] }>('/api/masters/order-statuses'),
      ]);
      setTransactions(txRes.transactions);
      setLogs(txRes.logs || []);
      setProducts(prodRes.products);
      const activePayments = pmRes.paymentMethods.filter((pm) => pm.activo);
      setPaymentMethods(activePayments);
      setOrderStatuses(stRes.orderStatuses.filter((st) => st.activo));

      if (activePayments.length > 0) {
        setMetodoPagoId((prev) => prev || activePayments[0].id);
      }
      const firstVariant = prodRes.products
        .filter((p) => p.activo)
        .flatMap((p) => p.variantes.filter((v) => v.activo))[0];
      if (firstVariant) {
        setLines((prev) =>
          prev.length > 0 ? prev : [{ varianteId: firstVariant.id, cantidad: 1 }],
        );
      }
    } catch (err) {
      notifyError(
        'Error al cargar transacciones',
        err instanceof ApiError ? err.message : 'Error de red.',
      );
    } finally {
      setLoading(false);
    }
  }, [scope]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // Live total calculation preview
  const draftSummary = (() => {
    let subtotal = 0;
    let totalQty = 0;
    for (const line of lines) {
      const v = flatVariants.find((fv) => fv.id === line.varianteId);
      if (!v) continue;
      subtotal += v.unitPrice * line.cantidad;
      totalQty += line.cantidad;
    }
    const wholesalePct = totalQty >= 100 ? 30 : totalQty >= 30 ? 25 : totalQty >= 10 ? 15 : 0;
    const afterWholesale = subtotal - Math.round((subtotal * wholesalePct) / 100);
    const pm = paymentMethods.find((m) => m.id === Number(metodoPagoId));
    const payPct = pm?.descuentoPct || 0;
    const total = Math.max(0, afterWholesale - Math.round((afterWholesale * payPct) / 100));
    return { subtotal, totalQty, wholesalePct, payPct, total };
  })();

  async function handleCreateTransaction(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    const failValidation = (msg: string) => {
      setFormError(msg);
      notifyError('Revisá los datos del pedido', msg);
    };

    if (clienteNombre.trim().length < 2) {
      failValidation('El nombre del cliente es obligatorio.');
      return;
    }
    if (!isValidEmailFormat(clienteEmail)) {
      failValidation('Ingresá un formato de email válido.');
      return;
    }
    if (clienteTelefono && !isValidPhoneFormat(clienteTelefono)) {
      failValidation('El formato de teléfono es inválido.');
      return;
    }
    if (!metodoPagoId) {
      failValidation('Seleccioná un método de pago.');
      return;
    }
    if (lines.length === 0) {
      failValidation('Agregá al menos un ítem al pedido.');
      return;
    }

    setSubmitting(true);
    setFormError('');
    try {
      const res = await apiFetch<{ transaction: TransactionRow }>('/api/transactions', {
        method: 'POST',
        json: {
          clienteNombre,
          clienteEmail,
          clienteTelefono,
          metodoPagoId: Number(metodoPagoId),
          nota,
          simularFalloRollback: import.meta.env.DEV && isFullManagement ? simularFalloRollback : false,
          items: lines,
        },
      });
      notifySuccess(
        `Transacción ${res.transaction.numeroPedido} confirmada`,
        `Total ${formatARS(res.transaction.total)}. Stock descontado atómicamente.`,
      );
      setNota('');
      setSimularFalloRollback(false);
      await loadAll();
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Error al registrar la transacción.';
      setFormError(msg);
      if (msg.includes('ROLLBACK')) {
        notifyWarning('ROLLBACK atómico ejecutado', msg);
      } else {
        notifyError('Transacción rechazada', msg);
      }
      await loadAll();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStatusChange(tx: TransactionRow, nextEstadoId: number) {
    try {
      await apiFetch(`/api/transactions/${tx.id}/status`, {
        method: 'PATCH',
        json: { estadoId: nextEstadoId },
      });
      notifySuccess('Estado actualizado', `El pedido ${tx.numeroPedido} cambió de estado.`);
      await loadAll();
    } catch (err) {
      notifyError(
        'No se pudo actualizar el estado',
        err instanceof ApiError ? err.message : 'Error inesperado.',
      );
    }
  }

  async function handleRollback(tx: TransactionRow) {
    const { confirmed, reason } = await requestConfirm({
      title: `Revertir transacción ${tx.numeroPedido}`,
      message:
        'Esta operación ejecuta un ROLLBACK transaccional: marca el pedido como revertido y restaura automáticamente el stock de todas sus variantes en la base de datos.',
      confirmLabel: 'Ejecutar Rollback',
      tone: 'danger',
      requireReason: true,
      reasonLabel: 'Motivo de la reversión *',
      reasonPlaceholder: 'Ej: Error de carga, solicitud del cliente o prueba de rollback',
    });
    if (!confirmed) return;

    try {
      await apiFetch(`/api/transactions/${tx.id}/rollback`, {
        method: 'POST',
        json: { motivo: reason },
      });
      notifySuccess(
        'Rollback completado',
        `El pedido ${tx.numeroPedido} fue revertido y el stock fue restaurado.`,
      );
      await loadAll();
    } catch (err) {
      notifyError(
        'No pudimos revertir la transacción',
        err instanceof ApiError ? err.message : 'Error inesperado.',
      );
    }
  }

  return (
    <PanelShell
      requiredModule={isFullManagement ? 'transacciones' : 'mis_pedidos'}
      title={isFullManagement ? 'Transacciones Funcionales y Rollback' : 'Mis Pedidos'}
      subtitle={
        isFullManagement
          ? 'Creación atómica de pedidos con control de stock, rollback automático ante errores y reversión con reposición de inventario.'
          : 'Creá nuevos pedidos y consultá o cancelá con rollback tus pedidos pendientes.'
      }
    >
      <div className="flex flex-col gap-6">
        {/* New Transactional Order Form */}
        <section className="rounded-2xl bg-surface-lowest border border-outline-variant p-5 flex flex-col gap-4">
          <div className="flex items-center gap-2">
            <ShoppingCart className="w-5 h-5 text-primary" />
            <h2 className="font-display text-lg font-extrabold text-ink">
              Nueva transacción de pedido
            </h2>
          </div>

          <form onSubmit={handleCreateTransaction} noValidate className="flex flex-col gap-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="flex flex-col gap-1">
                <label htmlFor="tx-cliente-nombre" className="text-xs font-bold text-ink">Cliente *</label>
                <input
                  id="tx-cliente-nombre"
                  name="clienteNombre"
                  type="text"
                  autoComplete="name"
                  required
                  value={clienteNombre}
                  onChange={(e) => setClienteNombre(e.target.value)}
                  className="h-10 px-3 rounded-xl border border-outline-variant bg-surface-low/65 text-sm focus:bg-surface-lowest focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20 focus-visible:outline-none transition-[border-color,background-color,box-shadow] duration-150"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor="tx-cliente-email" className="text-xs font-bold text-ink">Email *</label>
                <input
                  id="tx-cliente-email"
                  name="clienteEmail"
                  type="email"
                  autoComplete="email"
                  spellCheck={false}
                  required
                  value={clienteEmail}
                  onChange={(e) => setClienteEmail(e.target.value)}
                  className="h-10 px-3 rounded-xl border border-outline-variant bg-surface-low/65 text-sm focus:bg-surface-lowest focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20 focus-visible:outline-none transition-[border-color,background-color,box-shadow] duration-150"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor="tx-cliente-telefono" className="text-xs font-bold text-ink">Teléfono</label>
                <input
                  id="tx-cliente-telefono"
                  name="clienteTelefono"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  value={clienteTelefono}
                  onChange={(e) => setClienteTelefono(e.target.value)}
                  placeholder="+54 9 11 …"
                  className="h-10 px-3 rounded-xl border border-outline-variant bg-surface-low/65 text-sm focus:bg-surface-lowest focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20 focus-visible:outline-none transition-[border-color,background-color,box-shadow] duration-150"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor="tx-metodo-pago" className="text-xs font-bold text-ink">Método de pago *</label>
                <select
                  id="tx-metodo-pago"
                  name="metodoPagoId"
                  value={metodoPagoId}
                  onChange={(e) => setMetodoPagoId(Number(e.target.value))}
                  className="h-10 px-3 rounded-xl border border-outline-variant bg-surface-low/65 text-sm font-semibold text-ink focus:bg-surface-lowest focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20 focus-visible:outline-none transition-[border-color,background-color,box-shadow] duration-150"
                >
                  {paymentMethods.map((pm) => (
                    <option key={pm.id} value={pm.id}>
                      {pm.nombre} {pm.descuentoPct > 0 ? `(-${pm.descuentoPct}%)` : ''}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Items Builder */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-ink">Ítems del pedido *</span>
                <button
                  type="button"
                  onClick={() => {
                    if (flatVariants[0]) {
                      setLines((prev) => [...prev, { varianteId: flatVariants[0].id, cantidad: 1 }]);
                    }
                  }}
                  className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Agregar línea</span>
                </button>
              </div>

              <div className="flex flex-col gap-2">
                {lines.map((line, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-12 gap-2 items-center p-2.5 rounded-xl bg-surface-low border border-outline-variant/70"
                  >
                    <select
                      value={line.varianteId}
                      onChange={(e) =>
                        setLines((prev) =>
                          prev.map((l, i) =>
                            i === idx ? { ...l, varianteId: Number(e.target.value) } : l,
                          ),
                        )
                      }
                      className="col-span-12 sm:col-span-8 h-9 px-2.5 rounded-lg border border-outline-variant bg-surface-lowest text-xs font-semibold text-ink"
                    >
                      {flatVariants.map((fv) => (
                        <option key={fv.id} value={fv.id}>
                          {fv.label} — {formatARS(fv.unitPrice)} (Stock: {fv.stock} u.)
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={1}
                      max={999}
                      value={line.cantidad}
                      onChange={(e) =>
                        setLines((prev) =>
                          prev.map((l, i) =>
                            i === idx
                              ? { ...l, cantidad: Math.min(999, Math.max(1, Math.floor(Number(e.target.value)) || 1)) }
                              : l,
                          ),
                        )
                      }
                      aria-label="Cantidad"
                      className="col-span-9 sm:col-span-3 h-9 px-2.5 rounded-lg border border-outline-variant bg-surface-lowest text-xs font-bold tabular-nums"
                    />
                    <button
                      type="button"
                      disabled={lines.length <= 1}
                      onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                      aria-label="Quitar ítem"
                      className="col-span-3 sm:col-span-1 h-9 rounded-lg border border-outline-variant bg-surface-lowest text-ink-muted hover:text-error disabled:opacity-40 inline-flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-center">
              <input
                type="text"
                name="nota"
                aria-label="Nota opcional del pedido"
                value={nota}
                onChange={(e) => setNota(e.target.value)}
                placeholder="Nota opcional (diseño, fecha límite, entrega…)"
                className="h-10 px-3 rounded-xl border border-outline-variant bg-surface-low/65 text-sm focus:bg-surface-lowest focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20 focus-visible:outline-none transition-[border-color,background-color,box-shadow] duration-150"
              />

              {import.meta.env.DEV && isFullManagement && (
                <label className="inline-flex items-center gap-2.5 px-3.5 py-2 rounded-xl border border-amber-300 bg-amber-50 text-xs font-semibold text-amber-900 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={simularFalloRollback}
                    onChange={(e) => setSimularFalloRollback(e.target.checked)}
                    className="accent-amber-600"
                  />
                  <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                  <span>Simular fallo en transacción (probar ROLLBACK automático)</span>
                </label>
              )}
            </div>

            {formError && (
              <div
                role="alert"
                className="px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-error"
              >
                {formError}
              </div>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-outline-variant/60">
              <div className="text-xs text-ink-muted flex flex-wrap items-center gap-x-4 gap-y-1">
                <span>
                  Unidades: <strong className="text-ink">{draftSummary.totalQty}</strong>
                </span>
                {draftSummary.wholesalePct > 0 && (
                  <span className="text-primary font-bold">
                    Mayorista -{draftSummary.wholesalePct}%
                  </span>
                )}
                {draftSummary.payPct > 0 && (
                  <span className="text-success font-bold">Pago -{draftSummary.payPct}%</span>
                )}
                <span className="text-sm font-display font-extrabold text-ink">
                  Total estimado: {formatARS(draftSummary.total)}
                </span>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center justify-center gap-2 h-11 px-6 rounded-full bg-primary text-on-primary text-sm font-bold hover:bg-primary-hover active:scale-[0.97] disabled:opacity-60 disabled:active:scale-100 transition-[background-color,transform] duration-150 ease-[var(--ease-out)] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
              >
                {submitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" />
                )}
                <span>
                  {simularFalloRollback
                    ? 'Ejecutar prueba con ROLLBACK'
                    : 'Confirmar transacción'}
                </span>
              </button>
            </div>
          </form>
        </section>

        {/* Transactions List */}
        <section className="rounded-2xl bg-surface-lowest border border-outline-variant overflow-hidden">
          <div className="px-5 py-4 border-b border-outline-variant flex items-center justify-between">
            <h2 className="font-display text-base font-extrabold text-ink">
              {isFullManagement ? 'Historial de transacciones' : 'Mis pedidos registrados'} (
              {transactions.length})
            </h2>
          </div>

          {loading ? (
            <div className="py-14 flex items-center justify-center gap-2 text-ink-muted">
              <Loader2 className="w-5 h-5 animate-spin text-primary" aria-hidden="true" />
              <span className="text-sm font-semibold">Cargando transacciones…</span>
            </div>
          ) : transactions.length === 0 ? (
            <div className="py-12 text-center text-sm text-ink-muted">
              Aún no hay pedidos registrados.
            </div>
          ) : (
            <div className="divide-y divide-outline-variant/60">
              {transactions.map((tx) => {
                const canRollback =
                  !tx.revertido && (isFullManagement || tx.estadoCodigo === 'pendiente');

                return (
                  <article
                    key={tx.id}
                    className={`p-5 flex flex-col gap-3 ${tx.revertido ? 'bg-red-50/40' : ''}`}
                  >
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-extrabold text-ink">
                          {tx.numeroPedido}
                        </span>
                        <span
                          className="px-2.5 py-0.5 rounded-full text-xs font-bold text-white"
                          style={{ backgroundColor: tx.estadoColor }}
                        >
                          {tx.estadoNombre}
                        </span>
                        <span className="text-xs text-ink-muted">
                          {tx.clienteNombre} ({tx.clienteEmail}) · {tx.metodoPagoNombre}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-display text-lg font-extrabold text-ink tabular-nums">
                          {formatARS(tx.total)}
                        </span>

                        {isFullManagement && !tx.revertido && (
                          <select
                            aria-label={`Estado de ${tx.numeroPedido}`}
                            value={tx.estadoId}
                            onChange={(e) => handleStatusChange(tx, Number(e.target.value))}
                            className="h-9 px-2.5 rounded-full border border-outline-variant bg-surface-lowest text-xs font-bold text-ink"
                          >
                            {orderStatuses
                              .filter((s) => s.codigo !== 'revertido')
                              .map((s) => (
                                <option key={s.id} value={s.id}>
                                  {s.nombre}
                                </option>
                              ))}
                          </select>
                        )}

                        {canRollback && (
                          <button
                            type="button"
                            onClick={() => handleRollback(tx)}
                            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full border border-error/40 bg-red-50 text-xs font-bold text-error hover:bg-red-100 transition-colors cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Revertir (Rollback)</span>
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {tx.items.map((item) => (
                        <span
                          key={item.id}
                          className="px-2.5 py-1 rounded-lg bg-surface-low border border-outline-variant/70 text-xs text-ink"
                        >
                          <strong>{item.cantidad}x</strong> {item.productoNombre} ({item.varianteLabel}) —{' '}
                          {formatARS(item.subtotal)}
                        </span>
                      ))}
                    </div>

                    {tx.revertido && (
                      <div className="text-xs text-error font-semibold bg-red-100/70 rounded-xl px-3 py-2">
                        Transacción revertida el {tx.revertidoAt} por{' '}
                        {tx.revertidoPorNombre || 'usuario'} · Motivo: {tx.revertidoMotivo} (Stock restaurado).
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Transaction & Rollback Audit Log */}
        {isFullManagement && (
          <section className="rounded-2xl bg-surface-lowest border border-outline-variant p-5 flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-primary" />
              <h2 className="font-display text-base font-extrabold text-ink">
                Auditoría de transacciones y rollbacks ({logs.length})
              </h2>
            </div>
            {logs.length === 0 ? (
              <p className="text-xs text-ink-muted">Sin eventos registrados todavía.</p>
            ) : (
              <ul className="divide-y divide-outline-variant/60 text-xs">
                {logs.map((l) => (
                  <li key={l.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center gap-2">
                    <span
                      className={`self-start px-2 py-0.5 rounded-full font-bold text-[10px] shrink-0 ${
                        l.accion.includes('ROLLBACK')
                          ? 'bg-red-100 text-error'
                          : 'bg-success-container text-success'
                      }`}
                    >
                      {l.accion}
                    </span>
                    <span className="text-ink flex-1">{l.detalle}</span>
                    <span className="text-[11px] text-ink-muted shrink-0">
                      {l.usuarioNombre || 'Sistema'} · {l.createdAt}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </div>
    </PanelShell>
  );
}
