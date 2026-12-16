import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  KeyRound,
  LogIn,
  LogOut,
  RefreshCw,
  Search,
  UserPlus,
  X,
} from 'lucide-react';
import { ApiError, apiFetch } from '@shared/lib/api';
import { formatShortDateAR } from '@shared/lib/format';
import { notifyError } from '@shared/ui/notifications';
import PanelShell from './PanelShell';

interface AuditLogRow {
  id: string;
  usuarioId: number | null;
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

const EVENT_FILTERS = [
  { key: 'all', label: 'Todos' },
  { key: 'LOGIN_EXITOSO', label: 'Inicios de sesión' },
  { key: 'REGISTRO', label: 'Registros' },
  { key: 'VERIFICACION_EMAIL', label: 'Verificaciones' },
  { key: 'LOGOUT', label: 'Cierres de sesión' },
  { key: 'RECUPERACION', label: 'Recuperación' },
  { key: 'ALERTAS', label: 'Alertas' },
] as const;

function getEventBadge(evento: string) {
  switch (evento) {
    case 'REGISTRO':
      return {
        label: 'Registro',
        Icon: UserPlus,
        classes: 'bg-sky-50 text-sky-700 ring-1 ring-sky-200/80',
      };
    case 'VERIFICACION_EMAIL':
      return {
        label: 'Email verificado',
        Icon: CheckCircle2,
        classes: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/80',
      };
    case 'LOGIN_EXITOSO':
      return {
        label: 'Inicio de sesión',
        Icon: LogIn,
        classes: 'bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200/80',
      };
    case 'LOGOUT':
      return {
        label: 'Cierre de sesión',
        Icon: LogOut,
        classes: 'bg-surface-low text-ink-muted ring-1 ring-outline-variant',
      };
    case 'SOLICITUD_RECUPERACION':
      return {
        label: 'Pidió recuperación',
        Icon: KeyRound,
        classes: 'bg-amber-50 text-amber-700 ring-1 ring-amber-200/80',
      };
    case 'CAMBIO_CLAVE':
      return {
        label: 'Cambió contraseña',
        Icon: KeyRound,
        classes: 'bg-violet-50 text-violet-700 ring-1 ring-violet-200/80',
      };
    case 'LOGIN_FALLIDO':
      return {
        label: 'Acceso fallido',
        Icon: AlertTriangle,
        classes: 'bg-rose-50 text-rose-700 ring-1 ring-rose-200/80',
      };
    case 'ALERTA_VERIFICACION':
      return {
        label: 'OTP bloqueado',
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

export default function AuditModuleView() {
  const [logs, setLogs] = useState<AuditLogRow[]>([]);
  const [summary, setSummary] = useState<AuditSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [eventFilter, setEventFilter] = useState('all');
  const reqSeqRef = useRef(0);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  const loadAudit = useCallback(
    async (isManual = false) => {
      const seq = ++reqSeqRef.current;
      if (isManual) setRefreshing(true);
      else setLoading(true);
      try {
        const params = new URLSearchParams();
        if (debouncedSearch) params.set('search', debouncedSearch);
        if (eventFilter !== 'all') params.set('evento', eventFilter);
        params.set('limit', '150');

        const res = await apiFetch<{ logs: AuditLogRow[]; summary: AuditSummary }>(
          `/api/audit/users?${params.toString()}`,
        );
        if (seq !== reqSeqRef.current) return;
        setLogs(res.logs || []);
        setSummary(res.summary || null);
      } catch (err) {
        if (seq !== reqSeqRef.current) return;
        notifyError(
          'No pudimos cargar la auditoría',
          err instanceof ApiError ? err.message : 'Error de red.',
        );
      } finally {
        if (seq === reqSeqRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [debouncedSearch, eventFilter],
  );

  useEffect(() => {
    void loadAudit(false);
  }, [loadAudit]);

  const headerActions = (
    <button
      type="button"
      onClick={() => void loadAudit(true)}
      disabled={refreshing}
      className="inline-flex items-center gap-1.5 h-10 px-4 rounded-full border border-outline-variant bg-surface-lowest text-xs font-semibold text-ink hover:border-ink hover:bg-surface disabled:opacity-60 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
    >
      <RefreshCw
        className={`w-3.5 h-3.5 text-ink-muted ${refreshing ? 'animate-spin' : ''}`}
        aria-hidden="true"
      />
      <span>{refreshing ? 'Actualizando…' : 'Actualizar logs'}</span>
    </button>
  );

  return (
    <PanelShell
      requiredModule="dashboard"
      title="Auditoría de usuarios"
      subtitle="Registro detallado de registros, verificaciones, inicios de sesión, cierres y alertas de seguridad."
      headerActions={headerActions}
    >
      <div className="flex flex-col gap-5">
        {/* Compact Summary KPIs */}
        {summary && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="rounded-2xl bg-surface-lowest border border-outline-variant/80 p-4 flex flex-col gap-1">
              <span className="text-xs font-medium text-ink-muted">Total de eventos</span>
              <span className="font-display text-2xl font-bold text-ink tabular-nums">
                {summary.total}
              </span>
            </div>
            <div className="rounded-2xl bg-surface-lowest border border-outline-variant/80 p-4 flex flex-col gap-1">
              <span className="text-xs font-medium text-ink-muted">Registros</span>
              <span className="font-display text-2xl font-bold text-ink tabular-nums">
                {summary.registros}
              </span>
            </div>
            <div className="rounded-2xl bg-surface-lowest border border-outline-variant/80 p-4 flex flex-col gap-1">
              <span className="text-xs font-medium text-ink-muted">Inicios de sesión</span>
              <span className="font-display text-2xl font-bold text-ink tabular-nums">
                {summary.logins}
              </span>
            </div>
            <div className="rounded-2xl bg-surface-lowest border border-outline-variant/80 p-4 flex flex-col gap-1">
              <span className="text-xs font-medium text-ink-muted">Alertas / Fallidos</span>
              <span
                className={`font-display text-2xl font-bold tabular-nums ${
                  summary.alertas > 0 ? 'text-rose-600' : 'text-emerald-600'
                }`}
              >
                {summary.alertas}
              </span>
            </div>
          </div>
        )}

        {/* Search & Event Filter Bar */}
        <div className="rounded-2xl bg-surface-lowest border border-outline-variant/80 p-4 flex flex-col gap-3.5">
          <div className="relative">
            <Search
              className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por nombre, correo, detalle o IP…"
              aria-label="Buscar eventos de auditoría"
              className="w-full h-10 pl-10 pr-9 rounded-xl border border-outline-variant bg-surface text-sm text-ink placeholder:text-outline focus-visible:bg-surface-lowest focus-visible:border-ink focus-visible:outline-none transition-colors"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Limpiar búsqueda"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full inline-flex items-center justify-center text-ink-muted hover:text-ink hover:bg-surface-low cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 flex-wrap" role="tablist" aria-label="Filtrar por tipo de evento">
            {EVENT_FILTERS.map((f) => {
              const active = eventFilter === f.key;
              return (
                <button
                  key={f.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setEventFilter(f.key)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                    active
                      ? 'bg-ink text-on-primary'
                      : 'bg-surface text-ink-muted border border-outline-variant/80 hover:border-ink hover:text-ink'
                  }`}
                >
                  {f.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Audit Event Timeline List */}
        <section className="rounded-2xl bg-surface-lowest border border-outline-variant/80 overflow-hidden shadow-[0_8px_24px_-18px_rgba(14,16,20,0.14)]">
          {loading ? (
            <div className="p-5 flex flex-col gap-3 animate-pulse">
              {[0, 1, 2, 3, 4].map((i) => (
                <div key={i} className="h-14 rounded-xl bg-surface-low" />
              ))}
            </div>
          ) : logs.length === 0 ? (
            <div className="py-14 px-6 text-center flex flex-col items-center gap-2">
              <span className="w-11 h-11 rounded-full bg-surface-low text-ink-muted inline-flex items-center justify-center">
                <Activity className="w-5 h-5" aria-hidden="true" />
              </span>
              <p className="font-display text-base font-bold text-ink">
                No se encontraron registros
              </p>
              <p className="text-xs text-ink-muted max-w-[38ch]">
                Probá cambiar el filtro o limpiar la búsqueda para ver todos los eventos de usuarios.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-outline-variant/70">
              {logs.map((row) => {
                const badge = getEventBadge(row.evento);
                const Icon = badge.Icon;
                return (
                  <li
                    key={row.id}
                    className="px-4 sm:px-5 py-3.5 hover:bg-surface/80 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <span
                        className={`mt-0.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold shrink-0 ${badge.classes}`}
                      >
                        <Icon className="w-3 h-3 shrink-0" aria-hidden="true" />
                        <span>{badge.label}</span>
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                          <span className="text-[13.5px] font-semibold text-ink">
                            {row.usuarioNombre}
                          </span>
                          {row.usuarioEmail && (
                            <span className="text-xs text-ink-muted truncate">
                              {row.usuarioEmail}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-ink-muted mt-0.5 leading-relaxed">
                          {row.detalle}
                        </p>
                      </div>
                    </div>

                    <div className="flex sm:flex-col items-center sm:items-end justify-between gap-1 text-[11px] text-ink-muted tabular-nums shrink-0 pl-0 sm:pl-4">
                      <span className="font-mono-tech">{formatShortDateAR(row.createdAt)}</span>
                      {row.ip && (
                        <span className="font-mono-tech px-2 py-0.5 rounded-md bg-surface-low text-[10.5px] font-medium text-ink-muted">
                          IP {row.ip}
                        </span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </PanelShell>
  );
}
