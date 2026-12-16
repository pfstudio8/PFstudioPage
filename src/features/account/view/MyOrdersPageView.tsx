import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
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
import { buildDirectWhatsAppUrl } from '@shared/lib/whatsapp';
import {
  notifyError,
  notifyInfo,
  notifySuccess,
  requestConfirm,
} from '@shared/ui/notifications';
import AccountShell from './AccountShell';

interface CustomerOrderItem {
  id: number;
  productoNombre: string;
  varianteLabel: string;
  cantidad: number;
  precioUnitario: number;
  subtotal: number;
}

interface CustomerOrderRow {
  id: number;
  numeroPedido: string;
  metodoPagoNombre?: string;
  estadoCodigo?: string;
  estadoNombre: string;
  estadoColor?: string;
  descuentoMayoristaPct?: number;
  descuentoMayoristaMonto?: number;
  nota: string;
  total: number;
  revertido: boolean;
  createdAt: string;
  items: CustomerOrderItem[];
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

export default function MyOrdersPageView() {
  const [orders, setOrders] = useState<CustomerOrderRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [cancellingId, setCancellingId] = useState<number | null>(null);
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
      const res = await apiFetch<{ transactions: CustomerOrderRow[] }>(
        '/api/transactions?scope=mine',
      );
      setOrders(res.transactions || []);
    } catch (err) {
      notifyError(
        'No pudimos cargar tus pedidos',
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

  function handleCopyOrderNumber(order: CustomerOrderRow) {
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

  async function handleCancelOrder(order: CustomerOrderRow) {
    const confirmed = await requestConfirm({
      title: `¿Cancelar pedido ${order.numeroPedido}?`,
      message:
        'Solo se pueden cancelar pedidos que todavía están en estado Pendiente. El stock reservado se repondrá automáticamente.',
      confirmLabel: 'Sí, cancelar pedido',
      tone: 'danger',
    });
    if (!confirmed) return;

    setCancellingId(order.id);
    try {
      await apiFetch(`/api/transactions/${order.id}/rollback`, {
        method: 'POST',
        json: { motivo: 'Cancelado por el cliente desde Mis pedidos' },
      });
      notifySuccess('Pedido cancelado', `El pedido ${order.numeroPedido} fue cancelado.`);
      await loadOrders(true);
    } catch (err) {
      notifyError(
        'No pudimos cancelar el pedido',
        err instanceof ApiError ? err.message : 'Error inesperado.',
      );
    } finally {
      setCancellingId(null);
    }
  }

  const stats = useMemo(() => {
    const active = orders.filter((o) => !o.revertido);
    const totalAmount = active.reduce((sum, o) => sum + Number(o.total || 0), 0);
    return {
      totalCount: orders.length,
      activeCount: active.length,
      revertedCount: orders.length - active.length,
      totalAmount,
    };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (filter === 'active' && o.revertido) return false;
      if (filter === 'reverted' && !o.revertido) return false;
      if (!q) return true;
      const hay = [
        o.numeroPedido,
        o.estadoNombre,
        o.nota,
        ...(o.items || []).map((it) => `${it.productoNombre} ${it.varianteLabel}`),
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [orders, search, filter]);

  const hasActiveFilter = filter !== 'all' || search.trim().length > 0;

  return (
    <AccountShell
      activeTab="orders"
      title="Mis pedidos"
      subtitle="Seguí el estado de producción, revisá el detalle de tus compras o consultanos por WhatsApp."
    >
      <div className="flex flex-col gap-5">
        {/* KPIs */}
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <div className="rounded-2xl bg-surface-lowest border border-outline-variant p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
              Total de pedidos
            </p>
            <p className="font-display text-2xl font-extrabold text-ink mt-1 tabular-nums">
              {stats.totalCount}
            </p>
          </div>
          <div className="rounded-2xl bg-surface-lowest border border-outline-variant p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
              Pedidos activos
            </p>
            <p className="font-display text-2xl font-extrabold text-success mt-1 tabular-nums">
              {stats.activeCount}
            </p>
          </div>
          <div className="rounded-2xl bg-surface-lowest border border-outline-variant p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
              Total acumulado
            </p>
            <p className="font-display text-2xl font-extrabold text-primary mt-1 tabular-nums">
              {formatARS(stats.totalAmount)}
            </p>
          </div>
        </section>

        {/* Search & Filter Toolbar */}
        <section className="rounded-2xl bg-surface-lowest border border-outline-variant p-4 flex flex-col gap-3">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search
                className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar por número de pedido o producto…"
                aria-label="Buscar en mis pedidos"
                className="w-full h-10 pl-10 pr-3 rounded-xl border border-outline-variant bg-surface-low/65 text-sm text-ink placeholder:text-outline focus:bg-surface-lowest focus:border-ink focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  ['all', `Todos (${stats.totalCount})`],
                  ['active', `Activos (${stats.activeCount})`],
                  ['reverted', `Cancelados (${stats.revertedCount})`],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFilter(key)}
                  aria-pressed={filter === key}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                    filter === key
                      ? 'bg-ink text-on-primary border-ink'
                      : 'bg-surface-lowest text-ink-muted border-outline-variant hover:text-ink'
                  }`}
                >
                  {label}
                </button>
              ))}

              <button
                type="button"
                onClick={() => void loadOrders(true)}
                disabled={refreshing}
                aria-label="Actualizar pedidos"
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full border border-outline-variant bg-surface-lowest text-xs font-bold text-ink hover:bg-surface-low transition-colors cursor-pointer disabled:opacity-60"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>Actualizar</span>
              </button>
            </div>
          </div>

          {!loading && orders.length > 0 && (
            <div className="flex items-center justify-between gap-2 pt-2 border-t border-outline-variant/60 text-xs text-ink-muted">
              <span className="tabular-nums">
                Mostrando <strong className="text-ink">{filteredOrders.length}</strong> de{' '}
                <strong className="text-ink">{orders.length}</strong> pedidos
              </span>
              {hasActiveFilter && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setFilter('all');
                  }}
                  className="inline-flex items-center gap-1 font-bold text-primary hover:underline cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Limpiar filtros</span>
                </button>
              )}
            </div>
          )}
        </section>

        {/* Orders List */}
        {loading ? (
          <div className="rounded-2xl bg-surface-lowest border border-outline-variant p-10 text-center text-sm text-ink-muted">
            Cargando tus pedidos…
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="rounded-2xl bg-surface-lowest border border-outline-variant p-10 flex flex-col items-center text-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-surface-low border border-outline-variant flex items-center justify-center text-ink-muted">
              <ShoppingBag className="w-6 h-6" aria-hidden="true" />
            </div>
            <p className="font-display text-base font-bold text-ink">
              {orders.length === 0
                ? 'Todavía no tenés pedidos registrados'
                : 'No encontramos pedidos con ese filtro'}
            </p>
            <p className="text-xs text-ink-muted max-w-md">
              {orders.length === 0
                ? 'Cuando confirmes una compra desde el carrito, vas a poder seguir su estado paso a paso desde acá.'
                : 'Probá limpiando el buscador o seleccionando otra pestaña.'}
            </p>
            {orders.length === 0 && (
              <a
                href="/catalogo"
                className="mt-1 inline-flex items-center gap-1.5 h-10 px-5 rounded-full bg-ink text-on-primary text-xs font-bold hover:bg-ink/90 transition-colors"
              >
                <span>Explorar catálogo</span>
                <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
              </a>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-3.5">
            {filteredOrders.map((order) => {
              const stageIndex = getStageIndex(order.estadoCodigo);
              const isCopied = copiedId === order.id;
              const canCancel = !order.revertido && order.estadoCodigo === 'pendiente';
              const waUrl = buildDirectWhatsAppUrl(
                `Hola PFstudio! Quiero consultar por mi pedido ${order.numeroPedido}.`,
              );

              return (
                <article
                  key={order.id}
                  className={`rounded-2xl bg-surface-lowest border p-5 flex flex-col gap-4 transition-colors ${
                    order.revertido
                      ? 'border-error/30 bg-red-50/20 opacity-85'
                      : 'border-outline-variant hover:border-outline'
                  }`}
                >
                  {/* Header row */}
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono-tech text-xs font-bold px-2.5 py-0.5 rounded-full bg-surface-low border border-outline-variant text-ink">
                          {order.numeroPedido}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopyOrderNumber(order)}
                          aria-label={`Copiar número de pedido ${order.numeroPedido}`}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-outline-variant text-[11px] font-semibold text-ink-muted hover:text-ink hover:border-ink transition-colors cursor-pointer"
                        >
                          {isCopied ? (
                            <Check className="w-3 h-3 text-success" aria-hidden="true" />
                          ) : (
                            <Copy className="w-3 h-3" aria-hidden="true" />
                          )}
                          <span>{isCopied ? 'Copiado' : 'Copiar'}</span>
                        </button>
                        <span className="text-xs text-ink-muted tabular-nums">
                          {formatShortDateAR(order.createdAt)}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        {order.metodoPagoNombre && (
                          <span className="px-2 py-0.5 rounded-full bg-surface-low border border-outline-variant/70 font-medium text-ink-muted">
                            {order.metodoPagoNombre}
                          </span>
                        )}
                        {order.descuentoMayoristaPct && order.descuentoMayoristaPct > 0 ? (
                          <span className="px-2 py-0.5 rounded-full bg-success-container text-success font-bold tabular-nums">
                            {order.descuentoMayoristaPct}% OFF mayorista
                          </span>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 flex-wrap">
                      {order.revertido ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-red-100 text-error text-xs font-bold">
                          <RotateCcw className="w-3 h-3" aria-hidden="true" />
                          Cancelado
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-surface-low border border-outline-variant text-xs font-bold text-ink">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: order.estadoColor || '#0284C7' }}
                            aria-hidden="true"
                          />
                          {order.estadoNombre}
                        </span>
                      )}

                      <span className="font-display text-lg font-extrabold text-ink tabular-nums">
                        {formatARS(order.total)}
                      </span>
                    </div>
                  </div>

                  {/* 4-stage visual progress */}
                  {!order.revertido && (
                    <div
                      className="grid grid-cols-4 gap-1.5 pt-1"
                      aria-label={`Progreso del pedido: ${order.estadoNombre}`}
                    >
                      {ORDER_STAGES.map((stage, idx) => {
                        const completed = idx <= stageIndex;
                        const current = idx === stageIndex;
                        return (
                          <div key={stage.code} className="flex flex-col gap-1">
                            <div
                              className={`h-1.5 rounded-full transition-colors ${
                                completed
                                  ? current
                                    ? 'bg-primary'
                                    : 'bg-success'
                                  : 'bg-outline-variant/60'
                              }`}
                            />
                            <span
                              className={`text-[10px] font-semibold truncate ${
                                completed ? 'text-ink' : 'text-ink-muted/70'
                              }`}
                            >
                              {stage.label}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Line items */}
                  {order.items && order.items.length > 0 && (
                    <div className="rounded-xl bg-surface-low/65 border border-outline-variant/60 px-3.5 py-2.5 flex flex-col gap-1.5">
                      {order.items.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-center justify-between gap-2 text-xs"
                        >
                          <span className="text-ink">
                            <strong className="tabular-nums">{item.cantidad}×</strong>{' '}
                            {item.productoNombre}{' '}
                            <span className="text-ink-muted">({item.varianteLabel})</span>
                          </span>
                          <span className="font-semibold text-ink tabular-nums shrink-0">
                            {formatARS(item.subtotal)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {order.nota && (
                    <p className="text-xs text-ink-muted italic border-l-2 border-outline-variant pl-3">
                      Nota: {order.nota}
                    </p>
                  )}

                  {/* Action footer */}
                  <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-outline-variant/60">
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-full bg-[#25D366]/15 text-[#128C7E] text-xs font-bold hover:bg-[#25D366]/25 transition-colors"
                    >
                      <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Consultar por WhatsApp</span>
                    </a>

                    {canCancel && (
                      <button
                        type="button"
                        disabled={cancellingId === order.id}
                        onClick={() => void handleCancelOrder(order)}
                        className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-full border border-error/35 bg-red-50 text-error text-xs font-bold hover:bg-red-100 disabled:opacity-60 transition-colors cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {cancellingId === order.id ? 'Cancelando…' : 'Cancelar pedido'}
                        </span>
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </AccountShell>
  );
}
