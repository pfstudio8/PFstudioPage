import { useCallback, useEffect, useState } from 'react';
import {
  ArrowUpRight,
  Mail,
  Package,
  Percent,
  Receipt,
  RefreshCw,
  ShoppingBag,
  Users,
} from 'lucide-react';
import { useAuthSession } from '@features/auth';
import { ApiError, apiFetch } from '@shared/lib/api';
import { formatARS, formatShortDateAR } from '@shared/lib/format';
import { notifyError } from '@shared/ui/notifications';
import PanelShell from './PanelShell';

interface OutboxRow {
  id: number;
  para_email: string;
  asunto: string;
  tipo: string;
  estado: string;
  created_at: string;
}

interface RecentTxLogRow {
  id: number;
  numeroPedido: string | null;
  usuarioNombre: string | null;
  accion: string;
  detalle: string;
  createdAt: string;
}

interface DashboardStats {
  scope: 'global' | 'personal';
  usuariosActivos: number | null;
  usuariosBaja: number | null;
  perfilesActivos: number | null;
  productosActivos: number;
  stockTotal: number | null;
  pedidosConfirmados: number;
  pedidosPendientes?: number;
  facturacionConfirmada: number;
  pedidosRevertidos: number;
  misPedidosCount: number;
  recentLogs?: RecentTxLogRow[];
}

function getTimeGreeting(name?: string): string {
  const hour = new Date().getHours();
  const base = hour < 12 ? 'Buen día' : hour < 19 ? 'Buenas tardes' : 'Buenas noches';
  const firstName = name?.trim().split(' ')[0];
  return firstName ? `${base}, ${firstName}` : base;
}

function formatLongSpanishDate(): string {
  try {
    const raw = new Intl.DateTimeFormat('es-AR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    }).format(new Date());
    return raw.charAt(0).toUpperCase() + raw.slice(1);
  } catch {
    return '';
  }
}

function formatEmailState(estado: string) {
  if (estado === 'enviado_smtp') {
    return { label: 'Enviado', classes: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/80' };
  }
  if (estado === 'error') {
    return { label: 'Error', classes: 'bg-rose-50 text-rose-700 ring-1 ring-rose-200/80' };
  }
  return { label: 'Pendiente', classes: 'bg-amber-50 text-amber-700 ring-1 ring-amber-200/80' };
}

function formatOrderActionBadge(accion: string) {
  switch (accion) {
    case 'CREACION_COMMIT':
      return {
        label: 'Confirmado',
        dot: 'bg-emerald-500',
        classes: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/80',
      };
    case 'CAMBIO_ESTADO':
      return {
        label: 'Estado',
        dot: 'bg-sky-500',
        classes: 'bg-sky-50 text-sky-700 ring-1 ring-sky-200/80',
      };
    case 'REVERSION_ROLLBACK':
    case 'CREACION_ROLLBACK':
      return {
        label: 'Revertido',
        dot: 'bg-rose-500',
        classes: 'bg-rose-50 text-rose-700 ring-1 ring-rose-200/80',
      };
    default:
      return {
        label: accion.replace(/_/g, ' ').toLowerCase(),
        dot: 'bg-outline',
        classes: 'bg-surface-low text-ink-muted ring-1 ring-outline-variant capitalize',
      };
  }
}

function DashboardSkeleton() {
  return (
    <div className="flex flex-col gap-6 animate-pulse" aria-busy="true">
      <div className="rounded-2xl bg-surface-lowest border border-ink/[0.08] overflow-hidden">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-outline-variant/80">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="p-5 sm:p-6 flex flex-col gap-3">
              <div className="h-3 w-24 rounded-full bg-surface-container" />
              <div className="h-8 w-28 rounded-lg bg-surface-container" />
              <div className="h-3 w-36 rounded-full bg-surface-low" />
            </div>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 h-[320px] rounded-2xl bg-surface-lowest border border-ink/[0.08]" />
        <div className="lg:col-span-5 h-[320px] rounded-2xl bg-surface-lowest border border-ink/[0.08]" />
      </div>
    </div>
  );
}

export default function DashboardModuleView() {
  const { user } = useAuthSession();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [emails, setEmails] = useState<OutboxRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState(false);

  const loadDashboard = useCallback(async (isManual = false) => {
    setLoadError(false);
    if (isManual) setRefreshing(true);
    else setLoading(true);
    try {
      const dashRes = await apiFetch<{ stats: DashboardStats; recentEmails: OutboxRow[] }>(
        '/api/dashboard',
      );
      setStats(dashRes.stats);
      setEmails(dashRes.recentEmails || []);
    } catch (err) {
      setLoadError(true);
      notifyError(
        'No pudimos cargar el panel',
        err instanceof ApiError ? err.message : 'Error de red.',
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard(false);
  }, [loadDashboard]);

  const greetingTitle = getTimeGreeting(user?.name);
  const formattedDate = formatLongSpanishDate();

  const headerActions = (
    <>
      <button
        type="button"
        onClick={() => void loadDashboard(true)}
        disabled={refreshing}
        className="inline-flex items-center gap-1.5 h-10 px-4 rounded-full border border-outline-variant bg-surface-lowest text-xs font-semibold text-ink hover:border-ink hover:bg-surface active:scale-[0.97] disabled:opacity-60 disabled:active:scale-100 transition-[border-color,background-color,transform] duration-150 ease-[var(--ease-out)] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
      >
        <RefreshCw
          className={`w-3.5 h-3.5 text-ink-muted ${refreshing ? 'animate-spin' : ''}`}
          aria-hidden="true"
        />
        <span>{refreshing ? 'Actualizando…' : 'Actualizar'}</span>
      </button>

      <a
        href="/panel/productos"
        className="inline-flex items-center gap-1.5 h-10 px-4.5 rounded-full bg-ink text-on-primary text-xs font-semibold shadow-[0_10px_22px_-12px_rgba(14,16,20,0.45)] hover:bg-primary active:scale-[0.97] transition-[background-color,transform] duration-150 ease-[var(--ease-out)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
      >
        <Package className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Gestionar catálogo</span>
      </a>
    </>
  );

  const recentOrdersActivity = stats?.recentLogs ?? [];

  return (
    <PanelShell
      requiredModule="dashboard"
      title={greetingTitle}
      subtitle={
        formattedDate
          ? `${formattedDate} · Estado operativo del taller, facturación confirmada y actividad reciente.`
          : 'Estado operativo del taller, facturación confirmada y actividad reciente.'
      }
      headerActions={headerActions}
    >
      {loading ? (
        <DashboardSkeleton />
      ) : !stats ? (
        <section className="pf-admin-empty" role="status">
          <h2>No pudimos cargar los indicadores</h2>
          <p>Volvé a intentar para consultar los datos del taller.</p>
          <button type="button" onClick={() => void loadDashboard(true)} disabled={refreshing}>{refreshing ? "Actualizando…" : "Reintentar"}</button>
        </section>
      ) : (
        <div className="pf-dashboard flex flex-col gap-6">
          {loadError && <p className="pf-admin-refresh-warning" role="status">No se pudo actualizar. Se muestran los últimos datos disponibles.</p>}
          <div className="pf-dashboard-label"><h2>El taller en números</h2><span>{stats.scope === "global" ? "Vista general" : "Vista personal"}</span></div>
          {(stats.pedidosPendientes ?? 0) > 0 && (
            <a href="/panel/mis-pedidos" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-950">
              <span><strong>{stats.pedidosPendientes}</strong> {stats.pedidosPendientes === 1 ? 'pedido pendiente de confirmación' : 'pedidos pendientes de confirmación'}</span>
              <span className="inline-flex items-center gap-1 text-sm font-semibold">Revisar pedidos <ArrowUpRight size={15} aria-hidden="true" /></span>
            </a>
          )}
          {/* Unified 4-Cell Executive Workshop Ledger */}
          <section
            aria-label="Indicadores principales del taller"
            className="pf-dashboard-ledger rounded-2xl bg-surface-lowest border border-ink/[0.08] shadow-[0_10px_30px_-20px_rgba(14,16,20,0.16)] overflow-hidden"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-outline-variant/80">
              <a
                href="/panel/mis-pedidos"
                className="group p-5 sm:p-6 flex flex-col justify-between gap-3 hover:bg-surface/80 transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-ink-muted"><Receipt size={18} aria-hidden="true" />Facturación confirmada</span>
                  <ArrowUpRight
                    className="w-3.5 h-3.5 text-ink-muted group-hover:text-primary transition-[color,transform] duration-150 [@media(hover:hover)_and_(pointer:fine)]:group-hover:translate-x-0.5 [@media(hover:hover)_and_(pointer:fine)]:group-hover:-translate-y-0.5"
                    aria-hidden="true"
                  />
                </div>
                <div className="font-mono-tech text-[26px] leading-none font-bold tracking-[-0.03em] text-ink tabular-nums">
                  {formatARS(stats.facturacionConfirmada)}
                </div>
                <span className="text-xs text-ink-muted tabular-nums">
                  {stats.pedidosConfirmados}{' '}
                  {stats.pedidosConfirmados === 1 ? 'pedido confirmado' : 'pedidos confirmados'}
                </span>
              </a>

              <a
                href="/panel/productos"
                className="group p-5 sm:p-6 flex flex-col justify-between gap-3 hover:bg-surface/80 transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-ink-muted"><Package size={18} aria-hidden="true" />Productos activos</span>
                  <ArrowUpRight
                    className="w-3.5 h-3.5 text-ink-muted group-hover:text-primary transition-[color,transform] duration-150 [@media(hover:hover)_and_(pointer:fine)]:group-hover:translate-x-0.5 [@media(hover:hover)_and_(pointer:fine)]:group-hover:-translate-y-0.5"
                    aria-hidden="true"
                  />
                </div>
                <div className="font-mono-tech text-[26px] leading-none font-bold tracking-[-0.03em] text-ink tabular-nums">
                  {stats.productosActivos}
                </div>
                <span className="text-xs text-ink-muted">Catálogo público y ofertas</span>
              </a>

              <a
                href="/panel/productos"
                className="group p-5 sm:p-6 flex flex-col justify-between gap-3 hover:bg-surface/80 transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-ink-muted"><ShoppingBag size={18} aria-hidden="true" />Stock en taller</span>
                  <ArrowUpRight
                    className="w-3.5 h-3.5 text-ink-muted group-hover:text-primary transition-[color,transform] duration-150 [@media(hover:hover)_and_(pointer:fine)]:group-hover:translate-x-0.5 [@media(hover:hover)_and_(pointer:fine)]:group-hover:-translate-y-0.5"
                    aria-hidden="true"
                  />
                </div>
                <div className="font-mono-tech text-[26px] leading-none font-bold tracking-[-0.03em] text-ink tabular-nums">
                  {stats.stockTotal ?? "—"}
                  <span className="text-sm font-medium text-ink-muted ml-1">u.</span>
                </div>
                <span className="text-xs text-ink-muted">Unidades listas para estampar</span>
              </a>

              <a
                href="/panel/perfiles"
                className="group p-5 sm:p-6 flex flex-col justify-between gap-3 hover:bg-surface/80 transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-ink-muted"><Users size={18} aria-hidden="true" />Cuentas activas</span>
                  <ArrowUpRight
                    className="w-3.5 h-3.5 text-ink-muted group-hover:text-primary transition-[color,transform] duration-150 [@media(hover:hover)_and_(pointer:fine)]:group-hover:translate-x-0.5 [@media(hover:hover)_and_(pointer:fine)]:group-hover:-translate-y-0.5"
                    aria-hidden="true"
                  />
                </div>
                <div className="font-mono-tech text-[26px] leading-none font-bold tracking-[-0.03em] text-ink tabular-nums">
                  {stats.usuariosActivos ?? "—"}
                </div>
                <span className="text-xs text-ink-muted">Clientes y perfiles registrados</span>
              </a>
            </div>
            <div className="h-[2.5px] w-full cmyk-bar" aria-hidden="true" />
          </section>

          {/* Compact Quick-Action Strip */}
          <nav
            aria-label="Accesos rápidos del taller"
            className="pf-dashboard-shortcuts flex flex-wrap items-center gap-2"
          >
            <a
              href="/panel/productos"
              className="inline-flex items-center gap-2 h-9 px-3.5 rounded-full border border-outline-variant bg-surface-lowest text-xs font-semibold text-ink hover:border-ink active:scale-[0.97] transition-[border-color,transform] duration-150 ease-[var(--ease-out)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              <Package className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
              <span>Productos y stock</span>
            </a>
            <a
              href="/panel/productos"
              className="inline-flex items-center gap-2 h-9 px-3.5 rounded-full border border-outline-variant bg-surface-lowest text-xs font-semibold text-ink hover:border-ink active:scale-[0.97] transition-[border-color,transform] duration-150 ease-[var(--ease-out)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              <Percent className="w-3.5 h-3.5 text-ink-muted" aria-hidden="true" />
              <span>Ofertas y descuentos</span>
            </a>
            <a
              href="/panel/mis-pedidos"
              className="inline-flex items-center gap-2 h-9 px-3.5 rounded-full border border-outline-variant bg-surface-lowest text-xs font-semibold text-ink hover:border-ink active:scale-[0.97] transition-[border-color,transform] duration-150 ease-[var(--ease-out)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              <ShoppingBag className="w-3.5 h-3.5 text-ink-muted" aria-hidden="true" />
              <span>Historial de pedidos</span>
            </a>
            <a
              href="/panel/perfiles"
              className="inline-flex items-center gap-2 h-9 px-3.5 rounded-full border border-outline-variant bg-surface-lowest text-xs font-semibold text-ink hover:border-ink active:scale-[0.97] transition-[border-color,transform] duration-150 ease-[var(--ease-out)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              <Users className="w-3.5 h-3.5 text-ink-muted" aria-hidden="true" />
              <span>Perfiles registrados</span>
            </a>
          </nav>

          {/* Operations Feed: Order Movements + System Outbox */}
          <div className="pf-dashboard-label"><h2>Actividad del estudio</h2><span>Últimos registros</span></div>
          <div className="pf-dashboard-feed grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <section className="lg:col-span-7 rounded-2xl bg-surface-lowest border border-ink/[0.08] shadow-[0_10px_30px_-20px_rgba(14,16,20,0.14)] overflow-hidden">
              <div className="px-5 py-4 border-b border-outline-variant/80 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Receipt className="w-4 h-4 text-ink-muted shrink-0" aria-hidden="true" />
                  <div className="min-w-0">
                    <h2 className="text-sm font-bold text-ink leading-tight">
                      Últimos movimientos de pedidos
                    </h2>
                    <p className="text-xs text-ink-muted mt-0.5 truncate">
                      Confirmaciones, cambios de estado y reversiones de stock.
                    </p>
                  </div>
                </div>
                <a
                  href="/panel/mis-pedidos"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-ink hover:text-primary transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                >
                  <span>Ver todos</span>
                  <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              </div>

              {recentOrdersActivity.length === 0 ? (
                <div className="py-12 px-6 text-center flex flex-col items-center gap-2">
                  <Receipt className="w-5 h-5 text-ink-muted" aria-hidden="true" />
                  <p className="text-sm font-semibold text-ink">Sin movimientos recientes</p>
                  <p className="text-xs text-ink-muted max-w-[36ch]">
                    Cuando se confirme un pedido o cambie un estado de producción aparecerá acá.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-outline-variant/70">
                  {recentOrdersActivity.map((log) => {
                    const badge = formatOrderActionBadge(log.accion);
                    return (
                      <li
                        key={log.id}
                        className="px-5 py-3.5 hover:bg-surface/70 transition-colors flex items-start gap-3"
                      >
                        <span
                          className={`mt-0.5 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-semibold text-[11px] shrink-0 ${badge.classes}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${badge.dot}`} aria-hidden="true" />
                          <span>{badge.label}</span>
                        </span>
                        <div className="min-w-0 flex-1">
                          {log.numeroPedido && (
                            <span className="font-mono-tech text-xs font-semibold text-ink">
                              {log.numeroPedido}
                            </span>
                          )}
                          <p className="text-xs text-ink-muted mt-0.5 leading-relaxed">
                            {log.detalle}
                          </p>
                        </div>
                        <span className="hidden sm:inline font-mono-tech text-[11px] text-ink-muted tabular-nums shrink-0">
                          {formatShortDateAR(log.createdAt)}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {/* System Emails Outbox */}
            <section className="lg:col-span-5 rounded-2xl bg-surface-lowest border border-ink/[0.08] shadow-[0_10px_30px_-20px_rgba(14,16,20,0.14)] overflow-hidden">
              <div className="px-5 py-4 border-b border-outline-variant/80 flex items-center gap-2.5">
                <Mail className="w-4 h-4 text-ink-muted shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-ink leading-tight">Correos del sistema</h2>
                  <p className="text-xs text-ink-muted mt-0.5 truncate">
                    Verificaciones OTP y enlaces de recuperación.
                  </p>
                </div>
              </div>

              {emails.length === 0 ? (
                <div className="py-12 px-6 text-center flex flex-col items-center gap-2">
                  <Mail className="w-5 h-5 text-ink-muted" aria-hidden="true" />
                  <p className="text-sm font-semibold text-ink">Bandeja sin envíos</p>
                  <p className="text-xs text-ink-muted max-w-[34ch]">
                    Los códigos de verificación y avisos enviados a clientes se registran acá.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-outline-variant/70">
                  {emails.map((em) => {
                    const state = formatEmailState(em.estado);
                    return (
                      <li
                        key={em.id}
                        className="px-5 py-3.5 hover:bg-surface/70 transition-colors flex flex-col gap-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <strong className="text-[13px] font-semibold text-ink truncate">
                            {em.asunto}
                          </strong>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold shrink-0 ${state.classes}`}
                          >
                            {state.label}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 text-[11.5px] text-ink-muted">
                          <span className="truncate">{em.para_email}</span>
                          <span className="shrink-0 font-mono-tech tabular-nums text-[11px]">
                            {formatShortDateAR(em.created_at)}
                          </span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        </div>
      )}
    </PanelShell>
  );
}
