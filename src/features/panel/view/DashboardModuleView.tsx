import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  KeyRound,
  LogIn,
  LogOut,
  Mail,
  RefreshCw,
  ShoppingBag,
  TrendingUp,
  UserPlus,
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

interface DashboardStats {
  scope: 'global' | 'personal';
  usuariosActivos: number | null;
  usuariosBaja: number | null;
  perfilesActivos: number | null;
  productosActivos: number;
  stockTotal: number | null;
  pedidosConfirmados: number;
  facturacionConfirmada: number;
  pedidosRevertidos: number;
  misPedidosCount: number;
}

interface AuditLogRow {
  id: string;
  usuarioNombre: string;
  usuarioEmail: string;
  evento: string;
  detalle: string;
  ip: string | null;
  createdAt: string;
}

interface AuditSummary {
  total: number;
  registros: number;
  logins: number;
  verificaciones: number;
  recuperacion: number;
  logouts: number;
  alertas: number;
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

function getAuditBadge(evento: string) {
  switch (evento) {
    case 'REGISTRO':
      return {
        label: 'Registro',
        Icon: UserPlus,
        classes: 'bg-sky-50 text-sky-700 ring-1 ring-sky-200/80',
      };
    case 'VERIFICACION_EMAIL':
      return {
        label: 'Verificado',
        Icon: CheckCircle2,
        classes: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/80',
      };
    case 'LOGIN_EXITOSO':
      return {
        label: 'Acceso',
        Icon: LogIn,
        classes: 'bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200/80',
      };
    case 'LOGOUT':
      return {
        label: 'Salida',
        Icon: LogOut,
        classes: 'bg-surface-low text-ink-muted ring-1 ring-outline-variant',
      };
    case 'SOLICITUD_RECUPERACION':
    case 'CAMBIO_CLAVE':
      return {
        label: 'Clave',
        Icon: KeyRound,
        classes: 'bg-amber-50 text-amber-700 ring-1 ring-amber-200/80',
      };
    case 'LOGIN_FALLIDO':
    case 'ALERTA_VERIFICACION':
      return {
        label: 'Alerta',
        Icon: AlertTriangle,
        classes: 'bg-rose-50 text-rose-700 ring-1 ring-rose-200/80',
      };
    default:
      return {
        label: evento.replace(/_/g, ' ').toLowerCase(),
        Icon: Activity,
        classes: 'bg-surface-low text-ink-muted ring-1 ring-outline-variant capitalize',
      };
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

function DashboardSkeleton() {
  return (
    <div className="flex flex-col gap-5 animate-pulse" aria-busy="true">
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-[132px] rounded-2xl bg-surface-lowest border border-outline-variant/80 p-5 flex flex-col justify-between"
          >
            <div className="flex items-center justify-between">
              <div className="h-3.5 w-24 rounded-full bg-surface-container" />
              <div className="w-9 h-9 rounded-xl bg-surface-container" />
            </div>
            <div className="h-8 w-24 rounded-lg bg-surface-container" />
            <div className="h-3 w-36 rounded-full bg-surface-low" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 h-[280px] rounded-2xl bg-surface-lowest border border-outline-variant/80" />
        <div className="lg:col-span-5 h-[280px] rounded-2xl bg-surface-lowest border border-outline-variant/80" />
      </div>
    </div>
  );
}

export default function DashboardModuleView() {
  const { user } = useAuthSession();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [emails, setEmails] = useState<OutboxRow[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRow[]>([]);
  const [auditSummary, setAuditSummary] = useState<AuditSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadDashboard = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true);
    else setLoading(true);
    try {
      const [dashRes, auditRes] = await Promise.all([
        apiFetch<{ stats: DashboardStats; recentEmails: OutboxRow[] }>('/api/dashboard'),
        apiFetch<{ logs: AuditLogRow[]; summary: AuditSummary }>('/api/audit/users?limit=7').catch(
          () => ({ logs: [], summary: null }),
        ),
      ]);
      setStats(dashRes.stats);
      setEmails(dashRes.recentEmails || []);
      setAuditLogs(auditRes.logs || []);
      setAuditSummary(auditRes.summary || null);
    } catch (err) {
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
        className="inline-flex items-center gap-1.5 h-10 px-4 rounded-full border border-outline-variant bg-surface-lowest text-xs font-semibold text-ink hover:border-ink hover:bg-surface disabled:opacity-60 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
      >
        <RefreshCw
          className={`w-3.5 h-3.5 text-ink-muted ${refreshing ? 'animate-spin' : ''}`}
          aria-hidden="true"
        />
        <span>{refreshing ? 'Actualizando…' : 'Actualizar'}</span>
      </button>

      <a
        href="/panel/auditoria"
        className="inline-flex items-center gap-1.5 h-10 px-4.5 rounded-full bg-ink text-on-primary text-xs font-semibold shadow-[0_8px_20px_-10px_rgba(14,16,20,0.45)] hover:bg-primary transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
      >
        <Activity className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Ver auditoría</span>
      </a>
    </>
  );

  return (
    <PanelShell
      requiredModule="dashboard"
      title={greetingTitle}
      subtitle={
        formattedDate
          ? `${formattedDate} · Resumen de cuentas registradas, auditoría de usuarios e historial de pedidos.`
          : 'Resumen de cuentas registradas, auditoría de usuarios e historial de pedidos.'
      }
      headerActions={headerActions}
    >
      {loading || !stats ? (
        <DashboardSkeleton />
      ) : (
        <div className="flex flex-col gap-5">
          {/* Row 1: 4 Focused KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <a
              href="/panel/perfiles"
              className="group rounded-2xl bg-surface-lowest border border-outline-variant/80 p-5 shadow-[0_8px_24px_-18px_rgba(14,16,20,0.14)] hover:shadow-[0_14px_30px_-16px_rgba(14,16,20,0.2)] hover:border-ink/25 hover:-translate-y-0.5 transition-[transform,box-shadow,border-color] duration-200 flex flex-col justify-between gap-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-ink-muted">Perfiles creados</span>
                <span className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 ring-1 ring-rose-200/70 inline-flex items-center justify-center shrink-0">
                  <Users className="w-4 h-4" aria-hidden="true" />
                </span>
              </div>
              <div className="font-display text-[28px] leading-none font-bold tracking-[-0.025em] text-ink tabular-nums">
                {stats.usuariosActivos ?? 1}
              </div>
              <div className="flex items-center justify-between gap-2 text-xs text-ink-muted pt-1.5 border-t border-outline-variant/60">
                <span>Cuentas activas en tienda</span>
                <ArrowUpRight className="w-3.5 h-3.5 text-ink-muted group-hover:text-primary transition-colors" aria-hidden="true" />
              </div>
            </a>

            <a
              href="/panel/auditoria"
              className="group rounded-2xl bg-surface-lowest border border-outline-variant/80 p-5 shadow-[0_8px_24px_-18px_rgba(14,16,20,0.14)] hover:shadow-[0_14px_30px_-16px_rgba(14,16,20,0.2)] hover:border-ink/25 hover:-translate-y-0.5 transition-[transform,box-shadow,border-color] duration-200 flex flex-col justify-between gap-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-ink-muted">Logs de usuarios</span>
                <span className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-200/70 inline-flex items-center justify-center shrink-0">
                  <Activity className="w-4 h-4" aria-hidden="true" />
                </span>
              </div>
              <div className="font-display text-[28px] leading-none font-bold tracking-[-0.025em] text-ink tabular-nums">
                {auditSummary?.total ?? auditLogs.length}
              </div>
              <div className="flex items-center justify-between gap-2 text-xs text-ink-muted pt-1.5 border-t border-outline-variant/60 tabular-nums">
                <span>{auditSummary?.logins ?? 0} accesos · {auditSummary?.registros ?? 0} registros</span>
                <ArrowUpRight className="w-3.5 h-3.5 text-ink-muted group-hover:text-primary transition-colors" aria-hidden="true" />
              </div>
            </a>

            <a
              href="/panel/mis-pedidos"
              className="group rounded-2xl bg-surface-lowest border border-outline-variant/80 p-5 shadow-[0_8px_24px_-18px_rgba(14,16,20,0.14)] hover:shadow-[0_14px_30px_-16px_rgba(14,16,20,0.2)] hover:border-ink/25 hover:-translate-y-0.5 transition-[transform,box-shadow,border-color] duration-200 flex flex-col justify-between gap-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-ink-muted">Pedidos registrados</span>
                <span className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200/70 inline-flex items-center justify-center shrink-0">
                  <TrendingUp className="w-4 h-4" aria-hidden="true" />
                </span>
              </div>
              <div className="font-display text-[28px] leading-none font-bold tracking-[-0.025em] text-ink tabular-nums">
                {stats.pedidosConfirmados}
              </div>
              <div className="flex items-center justify-between gap-2 text-xs text-ink-muted pt-1.5 border-t border-outline-variant/60 tabular-nums">
                <span>Acumulado {formatARS(stats.facturacionConfirmada)}</span>
                <ArrowUpRight className="w-3.5 h-3.5 text-ink-muted group-hover:text-primary transition-colors" aria-hidden="true" />
              </div>
            </a>

            <a
              href="/panel/auditoria"
              className="group rounded-2xl bg-surface-lowest border border-outline-variant/80 p-5 shadow-[0_8px_24px_-18px_rgba(14,16,20,0.14)] hover:shadow-[0_14px_30px_-16px_rgba(14,16,20,0.2)] hover:border-ink/25 hover:-translate-y-0.5 transition-[transform,box-shadow,border-color] duration-200 flex flex-col justify-between gap-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-ink-muted">Alertas de acceso</span>
                <span
                  className={`w-9 h-9 rounded-xl inline-flex items-center justify-center shrink-0 ${
                    (auditSummary?.alertas ?? 0) > 0
                      ? 'bg-rose-50 text-rose-600 ring-1 ring-rose-200/70'
                      : 'bg-sky-50 text-sky-600 ring-1 ring-sky-200/70'
                  }`}
                >
                  {(auditSummary?.alertas ?? 0) > 0 ? (
                    <AlertTriangle className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  )}
                </span>
              </div>
              <div className="font-display text-[28px] leading-none font-bold tracking-[-0.025em] text-ink tabular-nums">
                {auditSummary?.alertas ?? 0}
              </div>
              <div className="flex items-center justify-between gap-2 text-xs text-ink-muted pt-1.5 border-t border-outline-variant/60">
                <span>
                  {(auditSummary?.alertas ?? 0) > 0
                    ? 'Intentos fallidos registrados'
                    : 'Sin incidentes recientes'}
                </span>
                <ArrowUpRight className="w-3.5 h-3.5 text-ink-muted group-hover:text-primary transition-colors" aria-hidden="true" />
              </div>
            </a>
          </div>

          {/* Row 2: 3 Clean Section Shortcuts */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <a
              href="/panel/auditoria"
              className="group rounded-2xl bg-surface-lowest border border-outline-variant/80 p-5 hover:border-ink/30 hover:shadow-[0_12px_28px_-16px_rgba(14,16,20,0.18)] transition-[border-color,box-shadow] flex items-start justify-between gap-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              <div className="flex items-start gap-3.5">
                <span className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-200/70 inline-flex items-center justify-center shrink-0">
                  <Activity className="w-5 h-5" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="font-display text-[15.5px] font-bold text-ink group-hover:text-primary transition-colors">
                    Auditoría
                  </h2>
                  <p className="text-xs text-ink-muted mt-0.5 leading-relaxed">
                    Cada registro, inicio de sesión, verificación y cambio de clave de usuarios.
                  </p>
                </div>
              </div>
              <ArrowUpRight className="w-4 h-4 text-ink-muted group-hover:text-primary shrink-0 mt-0.5" aria-hidden="true" />
            </a>

            <a
              href="/panel/perfiles"
              className="group rounded-2xl bg-surface-lowest border border-outline-variant/80 p-5 hover:border-ink/30 hover:shadow-[0_12px_28px_-16px_rgba(14,16,20,0.18)] transition-[border-color,box-shadow] flex items-start justify-between gap-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              <div className="flex items-start gap-3.5">
                <span className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 ring-1 ring-rose-200/70 inline-flex items-center justify-center shrink-0">
                  <Users className="w-5 h-5" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="font-display text-[15.5px] font-bold text-ink group-hover:text-primary transition-colors">
                    Perfiles
                  </h2>
                  <p className="text-xs text-ink-muted mt-0.5 leading-relaxed">
                    Historial completo de todos los perfiles y clientes registrados en la tienda.
                  </p>
                </div>
              </div>
              <ArrowUpRight className="w-4 h-4 text-ink-muted group-hover:text-primary shrink-0 mt-0.5" aria-hidden="true" />
            </a>

            <a
              href="/panel/mis-pedidos"
              className="group rounded-2xl bg-surface-lowest border border-outline-variant/80 p-5 hover:border-ink/30 hover:shadow-[0_12px_28px_-16px_rgba(14,16,20,0.18)] transition-[border-color,box-shadow] flex items-start justify-between gap-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              <div className="flex items-start gap-3.5">
                <span className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200/70 inline-flex items-center justify-center shrink-0">
                  <ShoppingBag className="w-5 h-5" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="font-display text-[15.5px] font-bold text-ink group-hover:text-primary transition-colors">
                    Mis Pedidos
                  </h2>
                  <p className="text-xs text-ink-muted mt-0.5 leading-relaxed">
                    Historial de pedidos de los clientes con detalle de piezas y contacto directo.
                  </p>
                </div>
              </div>
              <ArrowUpRight className="w-4 h-4 text-ink-muted group-hover:text-primary shrink-0 mt-0.5" aria-hidden="true" />
            </a>
          </div>

          {/* Row 3: Recent User Audit Events + System Emails */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <section className="lg:col-span-7 rounded-2xl bg-surface-lowest border border-outline-variant/80 p-5 sm:p-6 shadow-[0_8px_24px_-18px_rgba(14,16,20,0.14)] flex flex-col gap-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="w-8 h-8 rounded-lg bg-surface-low text-ink inline-flex items-center justify-center shrink-0">
                    <Activity className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <div>
                    <h2 className="font-display text-[16px] font-bold tracking-[-0.02em] text-ink">
                      Últimos eventos de usuarios
                    </h2>
                    <p className="text-xs text-ink-muted">
                      Actividad más reciente capturada por la auditoría.
                    </p>
                  </div>
                </div>
                <a
                  href="/panel/auditoria"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-ink hover:text-primary transition-colors shrink-0"
                >
                  <span>Ver todos</span>
                  <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              </div>

              {auditLogs.length === 0 ? (
                <div className="rounded-xl bg-surface border border-dashed border-outline-variant py-10 px-4 text-center flex flex-col items-center gap-2">
                  <Activity className="w-5 h-5 text-ink-muted" aria-hidden="true" />
                  <p className="text-xs font-medium text-ink-muted">
                    Todavía no hay eventos de usuarios registrados.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-outline-variant/60">
                  {auditLogs.map((log) => {
                    const badge = getAuditBadge(log.evento);
                    const Icon = badge.Icon;
                    return (
                      <li key={log.id} className="py-3 first:pt-1 last:pb-0 flex items-start gap-3">
                        <span
                          className={`mt-0.5 px-2.5 py-0.5 rounded-full font-semibold text-[11px] shrink-0 inline-flex items-center gap-1 ${badge.classes}`}
                        >
                          <Icon className="w-3 h-3" aria-hidden="true" />
                          <span>{badge.label}</span>
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-baseline gap-x-2">
                            <span className="text-[13px] font-semibold text-ink">
                              {log.usuarioNombre}
                            </span>
                            {log.usuarioEmail && (
                              <span className="text-[11.5px] text-ink-muted truncate">
                                {log.usuarioEmail}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-ink-muted mt-0.5 leading-snug">{log.detalle}</p>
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

            {/* Recent Outbox Emails */}
            <section className="lg:col-span-5 rounded-2xl bg-surface-lowest border border-outline-variant/80 p-5 sm:p-6 shadow-[0_8px_24px_-18px_rgba(14,16,20,0.14)] flex flex-col gap-4">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-lg bg-sky-50 text-sky-600 ring-1 ring-sky-200/70 inline-flex items-center justify-center shrink-0">
                  <Mail className="w-4 h-4" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="font-display text-[16px] font-bold tracking-[-0.02em] text-ink">
                    Correos a usuarios
                  </h2>
                  <p className="text-xs text-ink-muted">
                    Códigos OTP de verificación y recuperaciones.
                  </p>
                </div>
              </div>

              {emails.length === 0 ? (
                <div className="rounded-xl bg-surface border border-dashed border-outline-variant py-10 px-4 text-center flex flex-col items-center gap-2">
                  <Mail className="w-5 h-5 text-ink-muted" aria-hidden="true" />
                  <p className="text-xs font-medium text-ink-muted">
                    Todavía no se registraron correos salientes.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-outline-variant/60">
                  {emails.map((em) => {
                    const state = formatEmailState(em.estado);
                    return (
                      <li key={em.id} className="py-3 first:pt-1 last:pb-0 flex flex-col gap-1">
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
