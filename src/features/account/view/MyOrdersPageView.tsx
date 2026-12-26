import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  Copy,
  FileImage,
  MessageCircle,
  Package,
  PackageCheck,
  Palette,
  RotateCcw,
  Search,
  ShoppingBag,
  Sparkles,
  Truck,
  X,
} from 'lucide-react';
import { addOrderItemsToCart, addToCart } from '@features/cart';
import { findProductById, PRODUCTS, type Product } from '@features/catalog/model/product.model';
import { SITE_CONFIG } from '@shared/config/site';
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
  productoId?: number | null;
  varianteId?: number | null;
  productoCodigo?: string | null;
  varianteCodigo?: string | null;
  productoImagen?: string | null;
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
  designStatus?: 'ready' | 'need-help' | string;
  subtotal?: number;
  descuentoMayoristaPct?: number;
  descuentoMayoristaMonto?: number;
  descuentoPagoPct?: number;
  descuentoPagoMonto?: number;
  nota: string;
  total: number;
  stockConfirmado?: boolean;
  revertido: boolean;
  revertidoAt?: string | null;
  revertidoMotivo?: string | null;
  createdAt: string;
  updatedAt?: string;
  items: CustomerOrderItem[];
}

type OrderFilter = 'all' | 'in_progress' | 'history' | 'reverted';

const ORDER_STAGES = [
  { code: 'pendiente', label: 'Recibido', icon: ClipboardCheck },
  { code: 'en_produccion', label: 'En prensa', icon: Palette },
  { code: 'listo_retiro', label: 'Listo', icon: PackageCheck },
  { code: 'entregado', label: 'Entregado', icon: CheckCircle2 },
] as const;

const HOW_IT_WORKS_STEPS = [
  {
    step: '01',
    title: 'Elegís tus piezas',
    desc: 'Tazas, remeras, botellas o kits desde 1 unidad.',
    icon: ShoppingBag,
  },
  {
    step: '02',
    title: 'Mandás tu diseño',
    desc: 'Subís tu archivo o te ayudamos a armarlo.',
    icon: FileImage,
  },
  {
    step: '03',
    title: 'Aprobás la muestra',
    desc: 'Vista previa digital sin cargo antes de prensar.',
    icon: Sparkles,
  },
  {
    step: '04',
    title: `Listo en ${SITE_CONFIG.productionTime}`,
    desc: 'Retiro por taller en CABA o envío a todo el país.',
    icon: Truck,
  },
] as const;

const FEATURED_EMPTY_PRODUCTS: Product[] = ['taza', 'botella', 'remera']
  .map((id) => findProductById(id))
  .filter((p): p is Product => Boolean(p));

const AUTO_REFRESH_COOLDOWN_MS = 20_000;
const ESTIMATE_DATE_FORMATTER = new Intl.DateTimeFormat('es-AR', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
});

function getStageIndex(estadoCodigo?: string): number {
  const idx = ORDER_STAGES.findIndex((s) => s.code === estadoCodigo);
  return idx >= 0 ? idx : 0;
}

function isOrderInProgress(order: CustomerOrderRow): boolean {
  return !order.revertido && order.estadoCodigo !== 'entregado';
}

function parseServerDate(raw: string | null | undefined): Date | null {
  if (!raw) return null;
  const str = String(raw).trim();
  const iso = str.includes('T') ? str : `${str.replace(' ', 'T')}Z`;
  const parsed = new Date(iso);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function estimateReadyDateLabel(createdAt: string): string | null {
  const base = parseServerDate(createdAt);
  if (!base) return null;

  // Add 2 business days (48 hs hábiles) skipping weekends.
  const target = new Date(base);
  let added = 0;
  while (added < 2) {
    target.setDate(target.getDate() + 1);
    const day = target.getDay();
    if (day !== 0 && day !== 6) added += 1;
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const targetDay = new Date(target);
  targetDay.setHours(0, 0, 0, 0);
  if (targetDay.getTime() < today.getTime()) return null;

  return ESTIMATE_DATE_FORMATTER.format(target);
}

function resolveItemImage(item: CustomerOrderItem): string | null {
  if (item.productoImagen) return item.productoImagen;
  if (item.productoCodigo) {
    const byCode = findProductById(item.productoCodigo);
    if (byCode) return byCode.imagen;
  }
  const normalized = item.productoNombre.trim().toLowerCase();
  const byName = PRODUCTS.find((p) => p.nombre.trim().toLowerCase() === normalized);
  return byName?.imagen ?? null;
}

function summarizeOrderItems(items: CustomerOrderItem[]): string {
  if (!items || items.length === 0) return 'Pedido personalizado';
  const first = items[0];
  if (items.length === 1) {
    return `${first.cantidad}× ${first.productoNombre}`;
  }
  const rest = items.length - 1;
  return `${first.productoNombre} y ${rest} ${rest === 1 ? 'producto más' : 'productos más'}`;
}

interface ActionCallout {
  tone: 'amber' | 'info' | 'success';
  pulse: boolean;
  title: string;
  description: string;
  ctaLabel?: string;
  ctaHref?: string;
}

function getOrderActionCallout(order: CustomerOrderRow): ActionCallout | null {
  if (order.revertido || order.estadoCodigo === 'entregado') return null;
  if (order.stockConfirmado === false) return {
    tone: 'amber', pulse: false, title: 'Pedido pendiente de confirmación',
    description: 'Registramos tu solicitud. Enviá el mensaje por WhatsApp para coordinar el diseño, el pago y la disponibilidad con el taller.',
    ctaLabel: 'Coordinar por WhatsApp',
    ctaHref: buildDirectWhatsAppUrl('Hola PFstudio! Quiero coordinar mi pedido ' + order.numeroPedido + '.'),
  };

  if (order.estadoCodigo === 'listo_retiro') {
    return {
      tone: 'success',
      pulse: true,
      title: '¡Tu pedido está listo!',
      description: `Podés retirarlo (${SITE_CONFIG.schedule} · ${SITE_CONFIG.location}) o coordinar el envío por WhatsApp.`,
      ctaLabel: 'Coordinar retiro o envío',
      ctaHref: buildDirectWhatsAppUrl(
        `Hola ${SITE_CONFIG.brandName}! Mi pedido ${order.numeroPedido} figura listo, quiero coordinar el retiro o envío.`,
      ),
    };
  }

  if (order.estadoCodigo === 'en_produccion') {
    return {
      tone: 'info',
      pulse: false,
      title: 'Tu pedido está en prensa',
      description: `Estamos sublimando tus piezas en el taller (${SITE_CONFIG.productionTime}). Te avisamos apenas esté listo.`,
    };
  }

  if (order.designStatus === 'need-help') {
    return {
      tone: 'amber',
      pulse: true,
      title: 'Acción requerida: coordinemos tu diseño',
      description:
        'Indicaste que necesitás ayuda con el diseño. Envianos tu idea o logo por WhatsApp para preparar la muestra digital sin cargo.',
      ctaLabel: 'Enviar idea por WhatsApp',
      ctaHref: buildDirectWhatsAppUrl(
        `Hola ${SITE_CONFIG.brandName}! Hice el pedido ${order.numeroPedido} y necesito ayuda para armar el diseño y la muestra digital.`,
      ),
    };
  }

  return {
    tone: 'amber',
    pulse: true,
    title: 'Siguiente paso: archivo y muestra digital',
    description:
      'Si todavía no mandaste tu diseño, envianoslo por WhatsApp. Te devolvemos la vista previa digital para aprobar antes de prensar.',
    ctaLabel: 'Enviar archivo por WhatsApp',
    ctaHref: buildDirectWhatsAppUrl(
      `Hola ${SITE_CONFIG.brandName}! Te envío el archivo de mi pedido ${order.numeroPedido} para revisar la muestra digital.`,
    ),
  };
}

function OrdersSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="Cargando tus pedidos">
      <div className="rounded-2xl bg-surface-lowest border border-outline-variant overflow-hidden p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="pf-skeleton h-6 w-28 rounded-full" />
            <div className="pf-skeleton h-5 w-24 rounded-full" />
          </div>
          <div className="pf-skeleton h-7 w-24 rounded-lg" />
        </div>
        <div className="pf-skeleton h-16 w-full rounded-xl" />
        <div className="grid grid-cols-4 gap-2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="flex flex-col gap-1.5">
              <div className="pf-skeleton h-2 w-full rounded-full" />
              <div className="pf-skeleton h-3 w-14 rounded-sm" />
            </div>
          ))}
        </div>
        <div className="flex items-center gap-3 pt-2">
          <div className="pf-skeleton w-12 h-12 rounded-lg shrink-0" />
          <div className="flex-1 flex flex-col gap-1.5">
            <div className="pf-skeleton h-4 w-48 rounded-sm" />
            <div className="pf-skeleton h-3 w-32 rounded-sm" />
          </div>
        </div>
      </div>

      {[0, 1].map((i) => (
        <div
          key={i}
          className="rounded-2xl bg-surface-lowest border border-outline-variant p-4 flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3">
            <div className="pf-skeleton w-11 h-11 rounded-lg shrink-0" />
            <div className="flex flex-col gap-1.5">
              <div className="pf-skeleton h-4 w-40 rounded-sm" />
              <div className="pf-skeleton h-3 w-28 rounded-sm" />
            </div>
          </div>
          <div className="pf-skeleton h-8 w-28 rounded-full" />
        </div>
      ))}
    </div>
  );
}

export default function MyOrdersPageView() {
  const [orders, setOrders] = useState<CustomerOrderRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [cancellingId, setCancellingId] = useState<number | null>(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<OrderFilter>('all');
  const [expandedIds, setExpandedIds] = useState<Record<number, boolean>>({});
  const [copiedId, setCopiedId] = useState<number | null>(null);

  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastFetchedAtRef = useRef<number>(0);
  const prevStatusMapRef = useRef<
    Map<number, { estadoCodigo?: string; estadoNombre: string; revertido: boolean }>
  >(new Map());

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const loadOrders = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await apiFetch<{ transactions: CustomerOrderRow[] }>(
        '/api/transactions?scope=mine',
      );
      const next = res.transactions || [];
      lastFetchedAtRef.current = Date.now();

      // Notify when an order progresses during background auto-refresh.
      if (silent && prevStatusMapRef.current.size > 0) {
        for (const order of next) {
          const prev = prevStatusMapRef.current.get(order.id);
          if (!prev) continue;
          const changed =
            prev.estadoCodigo !== order.estadoCodigo || prev.revertido !== order.revertido;
          if (changed) {
            const nextLabel = order.revertido ? 'Cancelado' : order.estadoNombre;
            notifyInfo(
              'Actualización de pedido',
              `Tu pedido ${order.numeroPedido} pasó a "${nextLabel}".`,
            );
          }
        }
      }

      prevStatusMapRef.current = new Map(
        next.map((o) => [
          o.id,
          { estadoCodigo: o.estadoCodigo, estadoNombre: o.estadoNombre, revertido: o.revertido },
        ]),
      );
      setOrders(next);
    } catch (err) {
      if (!silent) {
        notifyError(
          'No pudimos cargar tus pedidos',
          err instanceof ApiError ? err.message : 'Error de conexión.',
        );
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOrders(false);
  }, [loadOrders]);

  // Silent auto-refresh when the user returns to the tab.
  useEffect(() => {
    function maybeRefresh() {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - lastFetchedAtRef.current < AUTO_REFRESH_COOLDOWN_MS) return;
      void loadOrders(true);
    }
    document.addEventListener('visibilitychange', maybeRefresh);
    window.addEventListener('focus', maybeRefresh);
    return () => {
      document.removeEventListener('visibilitychange', maybeRefresh);
      window.removeEventListener('focus', maybeRefresh);
    };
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

  function handleReorder(order: CustomerOrderRow) {
    if (!order.items || order.items.length === 0) return;
    const payload = order.items.map((item) => ({
      productId: item.productoCodigo || String(item.productoId ?? item.id),
      variantId: item.varianteCodigo || String(item.varianteId ?? item.varianteLabel),
      nombre: item.productoNombre,
      variantLabel: item.varianteLabel,
      imagen: resolveItemImage(item) || '/images/product-taza.jpg',
      unitPrice: Number(item.precioUnitario || 0),
      qty: item.cantidad,
    }));
    const addedUnits = addOrderItemsToCart(payload, true);
    if (addedUnits > 0) {
      notifySuccess(
        'Pedido cargado al carrito',
        `Sumamos ${addedUnits} ${addedUnits === 1 ? 'unidad' : 'unidades'} del pedido ${order.numeroPedido}.`,
      );
    }
  }

  async function handleCancelOrder(order: CustomerOrderRow) {
    const { confirmed } = await requestConfirm({
      title: `¿Cancelar pedido ${order.numeroPedido}?`,
      message:
        'Solo se pueden cancelar pedidos que todavía no entraron a producción. El stock reservado se repondrá automáticamente.',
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

  function toggleExpanded(orderId: number) {
    setExpandedIds((prev) => ({ ...prev, [orderId]: !prev[orderId] }));
  }

  const counts = useMemo(() => {
    let inProgress = 0;
    let delivered = 0;
    let reverted = 0;
    for (const o of orders) {
      if (o.revertido) reverted += 1;
      else if (o.estadoCodigo === 'entregado') delivered += 1;
      else inProgress += 1;
    }
    return {
      total: orders.length,
      inProgress,
      history: delivered + reverted,
      reverted,
    };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (filter === 'in_progress' && !isOrderInProgress(o)) return false;
      if (filter === 'history' && isOrderInProgress(o)) return false;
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

  const activeOrders = useMemo(
    () => filteredOrders.filter((o) => isOrderInProgress(o)),
    [filteredOrders],
  );
  const historyOrders = useMemo(
    () => filteredOrders.filter((o) => !isOrderInProgress(o)),
    [filteredOrders],
  );

  const showToolbar = !loading && orders.length >= 4;
  const hasActiveFilter = filter !== 'all' || search.trim().length > 0;

  return (
    <AccountShell
      activeTab="orders"
      title="Mis pedidos"
      subtitle="Seguí en qué etapa está tu pedido, coordiná la muestra digital o repetí compras anteriores."
    >
      <div className="flex flex-col gap-6">
        {/* Conditional Search & Filter Toolbar (only once history grows) */}
        {showToolbar && (
          <section className="rounded-2xl bg-surface-lowest border border-outline-variant p-3.5 sm:p-4 flex flex-col gap-3">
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
                  className="w-full h-10 pl-10 pr-3 rounded-xl border border-outline-variant bg-surface-low/65 text-sm text-ink placeholder:text-outline focus:bg-surface-lowest focus-visible:border-ink focus-visible:ring-2 focus-visible:ring-ink/15 focus-visible:outline-none transition-[border-color,background-color,box-shadow] duration-150"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    ['all', `Todos (${counts.total})`],
                    ...(counts.inProgress > 0
                      ? ([['in_progress', `En curso (${counts.inProgress})`]] as const)
                      : []),
                    ...(counts.history > 0
                      ? ([['history', `Historial (${counts.history})`]] as const)
                      : []),
                    ...(counts.reverted > 0
                      ? ([['reverted', `Cancelados (${counts.reverted})`]] as const)
                      : []),
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setFilter(key)}
                    aria-pressed={filter === key}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                      filter === key
                        ? 'bg-ink text-on-primary border-ink'
                        : 'bg-surface-lowest text-ink-muted border-outline-variant hover:text-ink hover:border-ink/50'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {hasActiveFilter && (
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-outline-variant/60 text-xs text-ink-muted">
                <span className="tabular-nums">
                  Mostrando <strong className="text-ink">{filteredOrders.length}</strong> de{' '}
                  <strong className="text-ink">{orders.length}</strong> pedidos
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setFilter('all');
                  }}
                  className="inline-flex items-center gap-1 font-semibold text-primary hover:underline cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Limpiar filtros</span>
                </button>
              </div>
            )}
          </section>
        )}

        {/* Loading Skeleton */}
        {loading ? (
          <OrdersSkeleton />
        ) : orders.length === 0 ? (
          /* ══ EMPTY STATE (Helpful onboarding + featured products) ══════════ */
          <div className="flex flex-col gap-5">
            <section className="rounded-2xl bg-surface-lowest border border-outline-variant overflow-hidden">
              <div className="h-[3px] w-full cmyk-bar" aria-hidden="true" />
              <div className="p-6 sm:p-8 flex flex-col gap-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-start gap-3.5">
                    <div className="w-11 h-11 rounded-xl bg-surface-low border border-outline-variant flex items-center justify-center text-ink shrink-0">
                      <ShoppingBag className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <div>
                      <h2 className="font-display text-lg sm:text-xl font-bold text-ink tracking-tight">
                        Todavía no tenés pedidos en curso
                      </h2>
                      <p className="text-sm text-ink-muted mt-0.5 max-w-[52ch] leading-relaxed">
                        Cuando hagas tu primera compra vas a ver acá el seguimiento paso a paso,
                        la aprobación de tu muestra digital y los datos de entrega.
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <a
                      href="/catalogo"
                      className="inline-flex items-center gap-1.5 h-10 px-5 rounded-full bg-ink text-on-primary text-xs font-semibold hover:bg-primary transition-colors"
                    >
                      <span>Explorar catálogo</span>
                      <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </a>
                    <a
                      href={buildDirectWhatsAppUrl(
                        `Hola ${SITE_CONFIG.brandName}! Quiero consultar por un pedido personalizado.`,
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 h-10 px-4 rounded-full border border-outline-variant bg-surface-lowest text-xs font-semibold text-ink hover:border-ink transition-colors"
                    >
                      <MessageCircle className="w-3.5 h-3.5 text-[#128C7E]" aria-hidden="true" />
                      <span>Consultar</span>
                    </a>
                  </div>
                </div>

                {/* How your order works */}
                <div className="pt-5 border-t border-outline-variant/80">
                  <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink-muted mb-3">
                    Así funciona tu pedido
                  </p>
                  <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    {HOW_IT_WORKS_STEPS.map(({ step, title, desc, icon: Icon }) => (
                      <li
                        key={step}
                        className="rounded-xl bg-surface border border-outline-variant/75 p-3.5 flex flex-col gap-2"
                      >
                        <div className="flex items-center justify-between">
                          <span className="w-8 h-8 rounded-lg bg-surface-lowest border border-outline-variant/80 inline-flex items-center justify-center text-ink">
                            <Icon className="w-4 h-4" aria-hidden="true" />
                          </span>
                          <span className="font-mono-tech text-[11px] font-semibold text-ink-muted">
                            {step}
                          </span>
                        </div>
                        <div>
                          <p className="text-xs font-bold text-ink">{title}</p>
                          <p className="text-[11.5px] text-ink-muted leading-snug mt-0.5">{desc}</p>
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>
              </div>
            </section>

            {/* Quick-start featured products */}
            {FEATURED_EMPTY_PRODUCTS.length > 0 && (
              <section className="flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-base font-bold text-ink">
                    Piezas más elegidas para empezar
                  </h3>
                  <a
                    href="/catalogo"
                    className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1"
                  >
                    <span>Ver todo el catálogo</span>
                    <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </a>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  {FEATURED_EMPTY_PRODUCTS.map((product) => (
                    <div
                      key={product.id}
                      className="group rounded-2xl bg-surface-lowest border border-outline-variant overflow-hidden flex flex-col hover:border-outline transition-colors"
                    >
                      <a
                        href={`/catalogo#producto-${product.id}`}
                        className="block relative aspect-[16/10] bg-surface-low overflow-hidden"
                      >
                        <img
                          src={product.imagen}
                          alt={product.alt}
                          loading="lazy"
                          decoding="async"
                          className="pf-zoom w-full h-full object-cover"
                        />
                        {product.badge && (
                          <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-ink/85 text-on-primary text-[10px] font-semibold">
                            {product.badge}
                          </span>
                        )}
                      </a>
                      <div className="p-3.5 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <a
                            href={`/catalogo#producto-${product.id}`}
                            className="font-display text-sm font-bold text-ink hover:text-primary transition-colors block truncate"
                          >
                            {product.nombre}
                          </a>
                          <span className="font-mono-tech text-xs font-semibold text-ink-muted tabular-nums">
                            Desde {formatARS(product.precioBase)}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => addToCart(product.id, product.variantes[0].id)}
                          className="shrink-0 h-8 px-3 rounded-full bg-primary text-on-primary text-xs font-semibold hover:bg-primary-hover transition-colors cursor-pointer"
                        >
                          Sumar
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="rounded-2xl bg-surface-lowest border border-outline-variant p-10 flex flex-col items-center text-center gap-3">
            <Search className="w-6 h-6 text-ink-muted" aria-hidden="true" />
            <p className="font-display text-base font-bold text-ink">
              No encontramos pedidos con ese filtro
            </p>
            <p className="text-xs text-ink-muted max-w-md">
              Probá limpiando el buscador o seleccionando otra pestaña.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setFilter('all');
              }}
              className="mt-1 h-9 px-4 rounded-full bg-ink text-on-primary text-xs font-semibold hover:bg-ink/90 transition-colors cursor-pointer"
            >
              Ver todos mis pedidos
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-7">
            {/* ══ ACTIVE ORDERS SPOTLIGHT ═══════════════════════════════════ */}
            {activeOrders.length > 0 && (
              <section className="flex flex-col gap-3.5" aria-labelledby="heading-en-curso">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <h2
                      id="heading-en-curso"
                      className="font-display text-base sm:text-lg font-bold text-ink"
                    >
                      {activeOrders.length === 1 ? 'Pedido en curso' : 'Pedidos en curso'}
                    </h2>
                    <span className="font-mono-tech text-[11px] font-bold px-2 py-0.5 rounded-full bg-primary/10 text-primary tabular-nums">
                      {activeOrders.length}
                    </span>
                  </div>
                  <span className="text-[11.5px] text-ink-muted hidden sm:inline">
                    Se actualiza automáticamente al volver a esta pestaña
                  </span>
                </div>

                {activeOrders.map((order, idx) => {
                  const stageIndex = getStageIndex(order.estadoCodigo);
                  const callout = getOrderActionCallout(order);
                  const estimatedDate =
                    order.stockConfirmado !== false && (order.estadoCodigo === 'pendiente' || order.estadoCodigo === 'en_produccion')
                      ? estimateReadyDateLabel(order.createdAt)
                      : null;
                  const canCancel = order.estadoCodigo === 'pendiente';
                  const isCopied = copiedId === order.id;
                  const hasDiscounts =
                    (order.descuentoMayoristaMonto ?? 0) > 0 ||
                    (order.descuentoPagoMonto ?? 0) > 0;
                  const waUrl = buildDirectWhatsAppUrl(
                    `Hola ${SITE_CONFIG.brandName}! Quiero consultar por mi pedido ${order.numeroPedido}.`,
                  );

                  return (
                    <article
                      key={order.id}
                      className="rounded-2xl bg-surface-lowest border border-outline-variant shadow-[0_10px_28px_-20px_rgba(14,16,20,0.28)] overflow-hidden flex flex-col"
                    >
                      {idx === 0 && <div className="h-[3px] w-full cmyk-bar" aria-hidden="true" />}

                      <div className="p-5 sm:p-6 flex flex-col gap-5">
                        {/* Top status & order identity */}
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="flex flex-col gap-1.5 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-surface-low border border-outline-variant text-xs font-bold text-ink">
                                <span
                                  className="w-2 h-2 rounded-full shrink-0"
                                  style={{ backgroundColor: order.estadoColor || '#204BF5' }}
                                  aria-hidden="true"
                                />
                                {order.estadoNombre}
                              </span>

                              <button
                                type="button"
                                onClick={() => handleCopyOrderNumber(order)}
                                aria-label={`Copiar número de pedido ${order.numeroPedido}`}
                                className="inline-flex items-center gap-1 font-mono-tech text-xs font-semibold px-2.5 py-1 rounded-full bg-surface border border-outline-variant/80 text-ink hover:border-ink transition-colors cursor-pointer"
                              >
                                <span>{order.numeroPedido}</span>
                                {isCopied ? (
                                  <Check className="w-3 h-3 text-success" aria-hidden="true" />
                                ) : (
                                  <Copy className="w-3 h-3 text-ink-muted" aria-hidden="true" />
                                )}
                              </button>
                            </div>

                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted">
                              <span className="tabular-nums">
                                Realizado el {formatShortDateAR(order.createdAt)}
                              </span>
                              {estimatedDate && (
                                <span className="inline-flex items-center gap-1 font-semibold text-ink">
                                  <CalendarClock
                                    className="w-3.5 h-3.5 text-primary"
                                    aria-hidden="true"
                                  />
                                  Listo aprox. {estimatedDate}
                                </span>
                              )}
                              {order.metodoPagoNombre && (
                                <span className="px-2 py-0.5 rounded-full bg-surface-low border border-outline-variant/70 text-[11px] font-medium text-ink-muted">
                                  {order.metodoPagoNombre}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="text-left sm:text-right shrink-0">
                            <span className="block text-[11px] font-medium text-ink-muted">
                              {order.stockConfirmado === false ? 'Total estimado' : 'Total del pedido'}
                            </span>
                            <span className="font-mono-tech text-xl font-bold text-ink tabular-nums tracking-[-0.02em]">
                              {formatARS(order.total)}
                            </span>
                          </div>
                        </div>

                        {/* Contextual Action Required / Next Step Callout */}
                        {callout && (
                          <div
                            className={`rounded-xl border p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                              callout.tone === 'amber'
                                ? 'bg-amber-50/75 border-amber-200/90 text-amber-950'
                                : callout.tone === 'success'
                                  ? 'bg-emerald-50/80 border-emerald-200/90 text-emerald-950'
                                  : 'bg-surface border-outline-variant text-ink'
                            }`}
                          >
                            <div className="flex items-start gap-3 min-w-0">
                              <span className="relative mt-1.5 flex h-2.5 w-2.5 shrink-0" aria-hidden="true">
                                {callout.pulse && (
                                  <span
                                    className={`pf-status-pulse absolute inset-0 rounded-full ${
                                      callout.tone === 'amber'
                                        ? 'bg-amber-500'
                                        : 'bg-emerald-500'
                                    }`}
                                  />
                                )}
                                <span
                                  className={`relative inline-flex h-2.5 w-2.5 rounded-full ${
                                    callout.tone === 'amber'
                                      ? 'bg-amber-500'
                                      : callout.tone === 'success'
                                        ? 'bg-emerald-600'
                                        : 'bg-primary'
                                  }`}
                                />
                              </span>
                              <div className="min-w-0">
                                <p className="text-xs sm:text-[13px] font-bold leading-snug">
                                  {callout.title}
                                </p>
                                <p className="text-xs opacity-85 mt-0.5 leading-relaxed">
                                  {callout.description}
                                </p>
                              </div>
                            </div>

                            {callout.ctaHref && callout.ctaLabel && (
                              <a
                                href={callout.ctaHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                className={`shrink-0 inline-flex items-center justify-center gap-1.5 h-9 px-4 rounded-full text-xs font-bold whitespace-nowrap transition-colors ${
                                  callout.tone === 'amber'
                                    ? 'bg-amber-900 text-white hover:bg-amber-950'
                                    : 'bg-emerald-700 text-white hover:bg-emerald-800'
                                }`}
                              >
                                <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>{callout.ctaLabel}</span>
                              </a>
                            )}
                          </div>
                        )}

                        {/* Animated 4-Stage Progress Timeline */}
                        <div
                          className="flex flex-col gap-2"
                          aria-label={`Etapa actual: ${order.estadoNombre}`}
                        >
                          <div className="grid grid-cols-4 gap-2">
                            {ORDER_STAGES.map((stage, sIdx) => {
                              const Icon = stage.icon;
                              const completed = sIdx < stageIndex;
                              const current = sIdx === stageIndex;
                              const reached = sIdx <= stageIndex;

                              return (
                                <div key={stage.code} className="flex flex-col gap-1.5">
                                  <div className="h-2 rounded-full bg-surface-container overflow-hidden">
                                    {reached && (
                                      <div
                                        style={{ animationDelay: `${sIdx * 90}ms` }}
                                        className={`pf-bar-fill h-full w-full rounded-full ${
                                          current ? 'bg-primary' : 'bg-success'
                                        }`}
                                      />
                                    )}
                                  </div>
                                  <div className="flex items-center gap-1 min-w-0">
                                    <Icon
                                      className={`w-3.5 h-3.5 shrink-0 ${
                                        current
                                          ? 'text-primary'
                                          : completed
                                            ? 'text-success'
                                            : 'text-ink-muted/50'
                                      }`}
                                      aria-hidden="true"
                                    />
                                    <span
                                      className={`text-[11px] truncate ${
                                        current
                                          ? 'font-bold text-ink'
                                          : completed
                                            ? 'font-semibold text-ink/85'
                                            : 'font-medium text-ink-muted/65'
                                      }`}
                                    >
                                      {stage.label}
                                    </span>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        {/* Items with Thumbnails */}
                        {order.items && order.items.length > 0 && (
                          <div className="rounded-xl bg-surface border border-outline-variant/75 divide-y divide-outline-variant/60">
                            {order.items.map((item) => {
                              const thumb = resolveItemImage(item);
                              return (
                                <div
                                  key={item.id}
                                  className="p-3 flex items-center gap-3 justify-between"
                                >
                                  <div className="flex items-center gap-3 min-w-0">
                                    {thumb ? (
                                      <img
                                        src={thumb}
                                        alt={item.productoNombre}
                                        loading="lazy"
                                        decoding="async"
                                        className="w-11 h-11 rounded-lg object-cover border border-outline-variant/70 bg-surface-low shrink-0"
                                      />
                                    ) : (
                                      <div className="w-11 h-11 rounded-lg bg-surface-low border border-outline-variant/70 flex items-center justify-center text-ink-muted shrink-0">
                                        <Package className="w-4 h-4" aria-hidden="true" />
                                      </div>
                                    )}
                                    <div className="min-w-0">
                                      <p className="text-xs sm:text-[13px] font-semibold text-ink truncate">
                                        {item.productoNombre}
                                      </p>
                                      <p className="text-[11.5px] text-ink-muted">
                                        <strong className="text-ink tabular-nums">
                                          {item.cantidad}×
                                        </strong>{' '}
                                        {item.varianteLabel} ·{' '}
                                        <span className="font-mono-tech tabular-nums">
                                          {formatARS(item.precioUnitario)} c/u
                                        </span>
                                      </p>
                                    </div>
                                  </div>
                                  <span className="font-mono-tech text-xs sm:text-[13px] font-semibold text-ink tabular-nums shrink-0">
                                    {formatARS(item.subtotal)}
                                  </span>
                                </div>
                              );
                            })}

                            {hasDiscounts && (
                              <div className="px-3 py-2.5 bg-surface-low/50 flex flex-col gap-1 text-[11.5px]">
                                {order.subtotal !== undefined && (
                                  <div className="flex items-center justify-between text-ink-muted">
                                    <span>Subtotal</span>
                                    <span className="font-mono-tech tabular-nums">
                                      {formatARS(order.subtotal)}
                                    </span>
                                  </div>
                                )}
                                {(order.descuentoMayoristaMonto ?? 0) > 0 && (
                                  <div className="flex items-center justify-between text-success font-medium">
                                    <span>Descuento mayorista ({order.descuentoMayoristaPct}%)</span>
                                    <span className="font-mono-tech tabular-nums">
                                      -{formatARS(order.descuentoMayoristaMonto ?? 0)}
                                    </span>
                                  </div>
                                )}
                                {(order.descuentoPagoMonto ?? 0) > 0 && (
                                  <div className="flex items-center justify-between text-success font-medium">
                                    <span>Descuento medio de pago ({order.descuentoPagoPct}%)</span>
                                    <span className="font-mono-tech tabular-nums">
                                      -{formatARS(order.descuentoPagoMonto ?? 0)}
                                    </span>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        )}

                        {order.nota && (
                          <p className="text-xs text-ink-muted border-l-2 border-outline-variant pl-3">
                            <span className="font-semibold text-ink">Nota del pedido:</span>{' '}
                            {order.nota}
                          </p>
                        )}

                        {/* Actions Footer */}
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-outline-variant/70">
                          <div className="flex flex-wrap items-center gap-2">
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full bg-[#25D366]/15 text-[#128C7E] text-xs font-bold hover:bg-[#25D366]/25 transition-colors"
                            >
                              <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>WhatsApp</span>
                            </a>

                            {order.items.length > 0 && (
                              <button
                                type="button"
                                onClick={() => handleReorder(order)}
                                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full border border-outline-variant bg-surface-lowest text-ink text-xs font-semibold hover:border-ink transition-colors cursor-pointer"
                              >
                                <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Volver a pedir</span>
                              </button>
                            )}
                          </div>

                          {canCancel && (
                            <button
                              type="button"
                              disabled={cancellingId === order.id}
                              onClick={() => void handleCancelOrder(order)}
                              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full border border-error/30 bg-rose-50/70 text-error text-xs font-semibold hover:bg-rose-100/80 disabled:opacity-60 transition-colors cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>
                                {cancellingId === order.id ? 'Cancelando…' : 'Cancelar pedido'}
                              </span>
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </section>
            )}

            {/* ══ COMPACT HISTORY (Delivered & Cancelled) ═══════════════════ */}
            {historyOrders.length > 0 && (
              <section className="flex flex-col gap-3" aria-labelledby="heading-historial">
                <div className="flex items-center gap-2">
                  <h2
                    id="heading-historial"
                    className="font-display text-base sm:text-lg font-bold text-ink"
                  >
                    Historial de pedidos
                  </h2>
                  <span className="font-mono-tech text-[11px] font-semibold px-2 py-0.5 rounded-full bg-surface-low border border-outline-variant text-ink-muted tabular-nums">
                    {historyOrders.length}
                  </span>
                </div>

                <div className="flex flex-col gap-2.5">
                  {historyOrders.map((order) => {
                    const isExpanded = Boolean(expandedIds[order.id]);
                    const isCopied = copiedId === order.id;
                    const thumbs = order.items.slice(0, 3).map(resolveItemImage);
                    const waUrl = buildDirectWhatsAppUrl(
                      `Hola ${SITE_CONFIG.brandName}! Quiero consultar por mi pedido anterior ${order.numeroPedido}.`,
                    );

                    return (
                      <article
                        key={order.id}
                        className={`rounded-2xl bg-surface-lowest border transition-colors overflow-hidden ${
                          order.revertido
                            ? 'border-outline-variant/80 bg-surface/50'
                            : 'border-outline-variant hover:border-outline'
                        }`}
                      >
                        {/* Compact summary row */}
                        <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <button
                            type="button"
                            onClick={() => toggleExpanded(order.id)}
                            aria-expanded={isExpanded}
                            className="flex items-center gap-3 min-w-0 text-left flex-1 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink rounded-lg"
                          >
                            {/* Thumbnail stack */}
                            <div className="flex items-center -space-x-2 shrink-0">
                              {thumbs.length > 0 ? (
                                thumbs.map((src, i) =>
                                  src ? (
                                    <img
                                      key={i}
                                      src={src}
                                      alt=""
                                      loading="lazy"
                                      decoding="async"
                                      className="w-11 h-11 rounded-lg object-cover border-2 border-surface-lowest bg-surface-low"
                                    />
                                  ) : (
                                    <span
                                      key={i}
                                      className="w-11 h-11 rounded-lg bg-surface-low border-2 border-surface-lowest inline-flex items-center justify-center text-ink-muted"
                                    >
                                      <Package className="w-4 h-4" aria-hidden="true" />
                                    </span>
                                  ),
                                )
                              ) : (
                                <span className="w-11 h-11 rounded-lg bg-surface-low border border-outline-variant inline-flex items-center justify-center text-ink-muted">
                                  <Package className="w-4 h-4" aria-hidden="true" />
                                </span>
                              )}
                            </div>

                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                {order.revertido ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-50 text-error text-[10.5px] font-bold">
                                    Cancelado
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10.5px] font-bold">
                                    <Check className="w-3 h-3" aria-hidden="true" />
                                    {order.estadoNombre}
                                  </span>
                                )}
                                <span className="font-mono-tech text-[11px] font-semibold text-ink-muted">
                                  {order.numeroPedido}
                                </span>
                                <span className="text-[11px] text-ink-muted tabular-nums">
                                  · {formatShortDateAR(order.createdAt)}
                                </span>
                              </div>
                              <p className="text-sm font-bold text-ink truncate mt-0.5">
                                {summarizeOrderItems(order.items)}
                              </p>
                            </div>
                          </button>

                          <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0 pl-14 sm:pl-0">
                            <span
                              className={`font-mono-tech text-sm font-bold tabular-nums ${
                                order.revertido ? 'text-ink-muted line-through' : 'text-ink'
                              }`}
                            >
                              {formatARS(order.total)}
                            </span>

                            {order.items.length > 0 && (
                              <button
                                type="button"
                                onClick={() => handleReorder(order)}
                                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-ink text-on-primary text-xs font-semibold hover:bg-primary transition-colors cursor-pointer"
                              >
                                <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Volver a pedir</span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => toggleExpanded(order.id)}
                              aria-expanded={isExpanded}
                              aria-label={
                                isExpanded
                                  ? `Ocultar detalle de ${order.numeroPedido}`
                                  : `Ver detalle de ${order.numeroPedido}`
                              }
                              className="w-8 h-8 rounded-full border border-outline-variant inline-flex items-center justify-center text-ink-muted hover:text-ink hover:border-ink transition-colors cursor-pointer"
                            >
                              <ChevronDown
                                className={`w-4 h-4 transition-transform duration-200 ${
                                  isExpanded ? 'rotate-180' : ''
                                }`}
                                aria-hidden="true"
                              />
                            </button>
                          </div>
                        </div>

                        {/* Expanded detail drawer */}
                        {isExpanded && (
                          <div className="px-4 pb-4 pt-3 border-t border-outline-variant/70 bg-surface/60 flex flex-col gap-3">
                            <div className="flex flex-col gap-2">
                              {order.items.map((item) => (
                                <div
                                  key={item.id}
                                  className="flex items-center justify-between gap-2 text-xs"
                                >
                                  <span className="text-ink min-w-0 truncate">
                                    <strong className="tabular-nums">{item.cantidad}×</strong>{' '}
                                    {item.productoNombre}{' '}
                                    <span className="text-ink-muted">({item.varianteLabel})</span>
                                  </span>
                                  <span className="font-mono-tech font-semibold text-ink tabular-nums shrink-0">
                                    {formatARS(item.subtotal)}
                                  </span>
                                </div>
                              ))}
                            </div>

                            {(order.metodoPagoNombre || order.descuentoMayoristaPct) && (
                              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                                {order.metodoPagoNombre && (
                                  <span className="px-2 py-0.5 rounded-full bg-surface-lowest border border-outline-variant/80 text-ink-muted font-medium">
                                    Pago: {order.metodoPagoNombre}
                                  </span>
                                )}
                                {order.descuentoMayoristaPct && order.descuentoMayoristaPct > 0 ? (
                                  <span className="px-2 py-0.5 rounded-full bg-success-container text-success font-bold tabular-nums">
                                    {order.descuentoMayoristaPct}% OFF mayorista
                                  </span>
                                ) : null}
                              </div>
                            )}

                            {order.nota && (
                              <p className="text-xs text-ink-muted border-l-2 border-outline-variant pl-3">
                                Nota: {order.nota}
                              </p>
                            )}

                            {order.revertido && order.revertidoMotivo && (
                              <p className="text-xs text-error/90 bg-rose-50/70 border border-rose-200/70 rounded-lg px-3 py-2">
                                Motivo de cancelación: {order.revertidoMotivo}
                              </p>
                            )}

                            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-outline-variant/60">
                              <button
                                type="button"
                                onClick={() => handleCopyOrderNumber(order)}
                                className="inline-flex items-center gap-1 text-xs font-semibold text-ink-muted hover:text-ink transition-colors cursor-pointer"
                              >
                                {isCopied ? (
                                  <Check className="w-3.5 h-3.5 text-success" aria-hidden="true" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                                )}
                                <span>{isCopied ? 'Número copiado' : 'Copiar número'}</span>
                              </button>

                              <a
                                href={waUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-[#25D366]/15 text-[#128C7E] text-xs font-bold hover:bg-[#25D366]/25 transition-colors"
                              >
                                <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Consultar por WhatsApp</span>
                              </a>
                            </div>
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        )}
      </div>
    </AccountShell>
  );
}
