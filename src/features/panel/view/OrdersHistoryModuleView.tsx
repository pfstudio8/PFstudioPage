import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  MessageCircle,
  RefreshCw,
  RotateCcw,
  Search,
  ShoppingBag,
  X,
} from 'lucide-react';
import { ApiError, apiFetch } from '@shared/lib/api';
import { formatARS, formatShortDateAR } from '@shared/lib/format';
import { notifyError, notifyInfo } from '@shared/ui/notifications';
import PanelShell from './PanelShell';
import { useAuthSession, userHasModule } from '@features/auth';

interface OrderItemRow {
  id: number;
  productoNombre: string;
  varianteLabel: string;
  cantidad: number;
  precioUnitario: number;
  subtotal: number;
}

interface OrderHistoryRow {
  id: number;
  numeroPedido: string;
  clienteNombre: string;
  clienteEmail: string;
  clienteTelefono: string;
  metodoPagoNombre?: string;
  estadoCodigo?: string;
  estadoNombre: string;
  estadoColor?: string;
  descuentoMayoristaPct?: number;
  descuentoMayoristaMonto?: number;
  nota: string;
  total: number;
  stockConfirmado?: boolean;
  revertido: boolean;
  createdAt: string;
  items: OrderItemRow[];
}

type OrderFilter = 'all' | 'active' | 'reverted';

const ORDER_STAGES = [
  { code: 'pendiente', label: 'Pendiente' },
  { code: 'en_produccion', label: 'Producción' },
  { code: 'listo_retiro', label: 'Listo' },
  { code: 'entregado', label: 'Entregado' },
] as const;

function getStageIndex(estadoCodigo?: string): number {
  const idx = ORDER_STAGES.findIndex((s) => s.code === estadoCodigo);
  return idx >= 0 ? idx : 0;
}

function toWhatsAppLink(phone: string, orderNumber: string): string | null {
  const digits = phone.replace(/[^\d]/g, '');
  if (digits.length < 8) return null;
  const text = encodeURIComponent(`Hola! Te escribimos de PFstudio por tu pedido ${orderNumber}.`);
  return `https://wa.me/${digits}?text=${text}`;
}

export default function OrdersHistoryModuleView() {
  const { user } = useAuthSession();
  const [confirming, setConfirming] = useState<number | null>(null);
  const [orders, setOrders] = useState<OrderHistoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<OrderFilter>('all');
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const loadOrders = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true);
    else setLoading(true);
    try {
      const res = await apiFetch<{ transactions: OrderHistoryRow[] }>(
        '/api/transactions?scope=all',
      );
      setOrders(res.transactions || []);
    } catch (err) {
      notifyError(
        'No pudimos cargar el historial de pedidos',
        err instanceof ApiError ? err.message : 'Error de conexión.',
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadOrders(false);
  }, [loadOrders]);

  async function confirmOrder(order: OrderHistoryRow) {
    if (confirming !== null) return;
    setConfirming(order.id);
    try {
      const { transaction } = await apiFetch<{ transaction: OrderHistoryRow }>('/api/transactions/' + order.id + '/confirm', { method: 'POST', json: {} });
      setOrders(prev => prev.map(row => row.id === order.id ? transaction : row));
      notifyInfo('Pedido confirmado', order.numeroPedido + ' · Stock actualizado.');
    } catch (err) {
      notifyError('No se pudo confirmar', err instanceof ApiError ? err.message : 'Error de conexión.');
    } finally { setConfirming(null); }
  }
  function handleCopyOrderNumber(order: OrderHistoryRow) {
    if (typeof navigator === 'undefined' || !navigator.clipboard) return;
    navigator.clipboard
      .writeText(order.numeroPedido)
      .then(() => {
        setCopiedId(order.id);
        notifyInfo('Número copiado', `${order.numeroPedido} copiado al portapapeles.`);
        if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
        copyTimerRef.current = setTimeout(() => {
          setCopiedId((cur) => (cur === order.id ? null : cur));
        }, 1600);
      })
      .catch(() => {});
  }

  const stats = useMemo(() => {
    const active = orders.filter((o) => !o.revertido);
    const totalAmount = active.filter(o => o.stockConfirmado !== false).reduce((acc, o) => acc + Number(o.total || 0), 0);
    return {
      total: orders.length,
      activeCount: active.length,
      revertedCount: orders.length - active.length,
      totalAmount,
    };
  }, [orders]);

  const visibleOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (filter === 'active' && o.revertido) return false;
      if (filter === 'reverted' && !o.revertido) return false;
      if (!q) return true;
      return (
        o.numeroPedido.toLowerCase().includes(q) ||
        o.clienteNombre.toLowerCase().includes(q) ||
        o.clienteEmail.toLowerCase().includes(q) ||
        o.items.some((it) => it.productoNombre.toLowerCase().includes(q))
      );
    });
  }, [orders, search, filter]);

  const hasActiveFilters = filter !== 'all' || search.trim().length > 0;

  const headerActions = (
    <>
    {user && userHasModule(user, 'transacciones') && <a href="/panel/transacciones" className="inline-flex items-center h-10 px-4 rounded-full border border-outline-variant bg-surface-lowest text-xs font-semibold text-ink">Gestionar estados y cancelaciones</a>}
    <button
      type="button"
      onClick={() => void loadOrders(true)}
      disabled={refreshing}
      className="inline-flex items-center gap-1.5 h-10 px-4 rounded-full border border-outline-variant bg-surface-lowest text-xs font-semibold text-ink hover:border-ink hover:bg-surface active:scale-[0.97] disabled:opacity-60 disabled:active:scale-100 transition-[border-color,background-color,transform] duration-150 ease-[var(--ease-out)] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
    >
      <RefreshCw
        className={`w-3.5 h-3.5 text-ink-muted ${refreshing ? 'animate-spin' : ''}`}
        aria-hidden="true"
      />
      <span>{refreshing ? 'Actualizando…' : 'Actualizar'}</span>
    </button>
    </>
  );

  return (
    <PanelShell
      requiredModule="mis_pedidos"
      title="Mis Pedidos"
      subtitle="Historial consolidado de los pedidos registrados de tus clientes."
      headerActions={headerActions}
    >
      <div className="flex flex-col gap-5">
        {/* Unified 3-Cell Summary Ledger */}
        <div className="rounded-2xl bg-surface-lowest border border-ink/[0.08] shadow-[0_10px_30px_-20px_rgba(14,16,20,0.14)] overflow-hidden">
          <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-outline-variant/80">
            <div className="p-4 sm:p-5 flex flex-col gap-1">
              <span className="text-xs font-medium text-ink-muted">Pedidos activos</span>
              <span className="font-mono-tech text-2xl font-bold text-ink tabular-nums">
                {stats.activeCount}
              </span>
            </div>
            <div className="p-4 sm:p-5 flex flex-col gap-1">
              <span className="text-xs font-medium text-ink-muted">Monto confirmado</span>
              <span className="font-mono-tech text-2xl font-bold text-emerald-700 tabular-nums">
                {formatARS(stats.totalAmount)}
              </span>
            </div>
            <div className="p-4 sm:p-5 flex flex-col gap-1">
              <span className="text-xs font-medium text-ink-muted">Total historial</span>
              <span className="font-mono-tech text-2xl font-bold text-ink tabular-nums">
                {stats.total}
              </span>
            </div>
          </div>
          <div className="h-[2.5px] w-full cmyk-bar" aria-hidden="true" />
        </div>

        {/* Search & Filter */}
        <div className="rounded-2xl bg-surface-lowest border border-ink/[0.08] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1">
            <Search
              className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por número de pedido, cliente, correo o producto…"
              aria-label="Buscar pedidos de clientes"
              className="w-full h-10 pl-10 pr-9 rounded-xl border border-outline-variant bg-surface text-sm text-ink placeholder:text-outline focus:bg-surface-lowest focus-visible:border-ink focus-visible:ring-2 focus-visible:ring-primary/15 focus-visible:outline-none transition-[border-color,background-color,box-shadow] duration-150"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Limpiar búsqueda"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full inline-flex items-center justify-center text-ink-muted hover:text-ink hover:bg-surface-low cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 flex-wrap" role="tablist" aria-label="Filtrar pedidos">
            {[
              { key: 'all', label: 'Todos' },
              { key: 'active', label: 'Activos' },
              { key: 'reverted', label: 'Revertidos' },
            ].map((tab) => {
              const active = filter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilter(tab.key as OrderFilter)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                    active
                      ? 'bg-ink text-on-primary'
                      : 'bg-surface text-ink-muted border border-outline-variant/80 hover:border-ink hover:text-ink'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Live Filtered Count */}
        {!loading && orders.length > 0 && (
          <div className="flex items-center justify-between gap-2 px-1 text-xs text-ink-muted">
            <span className="font-mono-tech tabular-nums">
              Mostrando {visibleOrders.length} de {orders.length} pedidos
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setFilter('all');
                }}
                className="font-semibold text-primary hover:underline cursor-pointer"
              >
                Limpiar filtros
              </button>
            )}
          </div>
        )}

        {/* Orders List */}
        {loading ? (
          <div className="flex flex-col gap-3 animate-pulse">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="h-32 rounded-2xl bg-surface-lowest border border-outline-variant/80"
              />
            ))}
          </div>
        ) : visibleOrders.length === 0 ? (
          <div className="rounded-2xl bg-surface-lowest border border-outline-variant/80 py-14 px-6 text-center flex flex-col items-center gap-2.5">
            <span className="w-11 h-11 rounded-full bg-surface-low text-ink-muted inline-flex items-center justify-center">
              <ShoppingBag className="w-5 h-5" aria-hidden="true" />
            </span>
            <p className="font-display text-base font-bold text-ink">
              {hasActiveFilters
                ? 'No encontramos pedidos con ese filtro'
                : 'Todavía no hay pedidos para mostrar'}
            </p>
            <p className="text-xs text-ink-muted max-w-[38ch]">
              {hasActiveFilters
                ? 'Probá con otro término o limpiá los filtros activos.'
                : 'A medida que se registren pedidos de clientes, vas a poder consultar todo el historial desde acá.'}
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setFilter('all');
                }}
                className="mt-1 px-4 py-2 rounded-full bg-ink text-on-primary text-xs font-semibold hover:bg-primary transition-colors cursor-pointer"
              >
                Ver todos los pedidos
              </button>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-3.5">
            {visibleOrders.map((order) => {
              const waUrl = order.clienteTelefono
                ? toWhatsAppLink(order.clienteTelefono, order.numeroPedido)
                : null;
              const stageIdx = getStageIndex(order.estadoCodigo);
              const isCopied = copiedId === order.id;

              return (
                <article
                  key={order.id}
                  className="pf-item-enter rounded-2xl bg-surface-lowest border border-outline-variant/80 p-5 shadow-[0_8px_24px_-18px_rgba(14,16,20,0.14)] flex flex-col gap-3.5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-outline-variant/70">
                    <div className="flex flex-col gap-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono-tech text-[14px] font-semibold text-ink">
                          {order.numeroPedido}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopyOrderNumber(order)}
                          aria-label={`Copiar número de pedido ${order.numeroPedido}`}
                          title="Copiar número de pedido"
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-outline-variant bg-surface text-[10.5px] font-semibold text-ink-muted hover:text-ink hover:border-ink transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                        >
                          {isCopied ? (
                            <>
                              <Check className="w-3 h-3 text-success" aria-hidden="true" />
                              <span className="text-success">Copiado</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" aria-hidden="true" />
                              <span>Copiar</span>
                            </>
                          )}
                        </button>
                        {order.revertido ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-700 ring-1 ring-rose-200/80 text-[11px] font-semibold">
                            <RotateCcw className="w-3 h-3" aria-hidden="true" />
                            <span>Revertido</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-surface-low text-ink ring-1 ring-outline-variant text-[11px] font-semibold">
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: order.estadoColor || '#15803D' }}
                              aria-hidden="true"
                            />
                            <span>{order.stockConfirmado === false ? 'Por confirmar · WhatsApp' : order.estadoNombre}</span>
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-ink-muted">
                        <strong className="text-ink">{order.clienteNombre}</strong> ·{' '}
                        {order.clienteEmail}
                        {order.clienteTelefono ? ` · ${order.clienteTelefono}` : ''}
                      </p>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      {waUrl && (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full border border-outline-variant bg-surface text-xs font-semibold text-ink hover:border-ink transition-colors"
                        >
                          <MessageCircle className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                          <span>WhatsApp</span>
                        </a>
                      )}
                      <div className="text-right">
                        <div className="font-mono-tech text-lg font-semibold text-ink tabular-nums leading-tight">
                          {formatARS(order.total)}
                        </div>
                        <div className="font-mono-tech text-[11px] text-ink-muted tabular-nums">
                          {formatShortDateAR(order.createdAt)}
                        </div>
                      </div>
                    </div>
                  </div>

                  {!order.revertido && order.stockConfirmado === false && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-amber-50 p-3 text-xs text-amber-900">
                      <span>Solicitud registrada. Confirmá después de coordinar con el cliente; se descontará el stock.</span>
                      {user && userHasModule(user, 'transacciones') && <button type="button" disabled={confirming !== null} onClick={() => void confirmOrder(order)} className="rounded-full bg-primary text-on-primary px-4 py-2 font-semibold disabled:opacity-60">{confirming === order.id ? 'Confirmando…' : 'Confirmar pedido'}</button>}
                    </div>
                  )}
                  {/* Compact Order Progress Bar (for active orders) */}
                  {!order.revertido && order.stockConfirmado !== false && (
                    <ol
                      aria-label="Progreso del pedido"
                      className="grid grid-cols-4 gap-1.5"
                    >
                      {ORDER_STAGES.map((stage, idx) => {
                        const reached = idx <= stageIdx;
                        return (
                          <li key={stage.code} className="flex flex-col gap-1">
                            <span
                              className={`h-1 rounded-full transition-colors ${
                                reached ? 'bg-ink' : 'bg-surface-container'
                              }`}
                              aria-hidden="true"
                            />
                            <span
                              className={`text-[10.5px] font-medium truncate ${
                                idx === stageIdx
                                  ? 'text-ink font-semibold'
                                  : reached
                                    ? 'text-ink-muted'
                                    : 'text-outline'
                              }`}
                            >
                              {stage.label}
                            </span>
                          </li>
                        );
                      })}
                    </ol>
                  )}

                  {order.items.length > 0 && (
                    <ul className="flex flex-col gap-1.5">
                      {order.items.map((item) => (
                        <li
                          key={item.id}
                          className="flex items-center justify-between gap-3 text-xs text-ink-muted"
                        >
                          <span className="truncate">
                            <strong className="font-mono-tech text-ink tabular-nums">
                              {item.cantidad}×
                            </strong>{' '}
                            {item.productoNombre}{' '}
                            <span className="text-ink-muted/80">({item.varianteLabel})</span>
                          </span>
                          <span className="font-mono-tech font-semibold text-ink tabular-nums shrink-0">
                            {formatARS(item.subtotal)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}

                  {(order.metodoPagoNombre || (order.descuentoMayoristaPct ?? 0) > 0) && (
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-ink-muted">
                      {order.metodoPagoNombre && (
                        <span className="px-2.5 py-0.5 rounded-full bg-surface border border-outline-variant/70 font-medium text-ink">
                          {order.metodoPagoNombre}
                        </span>
                      )}
                      {(order.descuentoMayoristaPct ?? 0) > 0 && (
                        <span className="font-mono-tech px-2.5 py-0.5 rounded-full bg-success-container text-success font-semibold tabular-nums">
                          Mayorista -{order.descuentoMayoristaPct}% ({formatARS(order.descuentoMayoristaMonto || 0)})
                        </span>
                      )}
                    </div>
                  )}

                  {order.nota && (
                    <p className="text-xs text-ink-muted bg-surface rounded-xl px-3 py-2 border border-outline-variant/60">
                      Nota: {order.nota}
                    </p>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
    </PanelShell>
  );
}
