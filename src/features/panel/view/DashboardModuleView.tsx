import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Database,
  History,
  Loader2,
  Mail,
  Package,
  Receipt,
  RotateCcw,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { useAuthSession } from '@features/auth';
import { ApiError, apiFetch } from '@shared/lib/api';
import { formatARS } from '@shared/lib/format';
import { notifyError } from '@shared/ui/notifications';
import PanelShell from './PanelShell';

interface DashboardLog {
  id: number;
  numeroPedido: string | null;
  usuarioNombre: string | null;
  accion: string;
  detalle: string;
  createdAt: string;
}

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
  tablasCount: number | null;
  modulosCount: number | null;
  recentLogs: DashboardLog[];
}

export default function DashboardModuleView() {
  const { user } = useAuthSession();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [emails, setEmails] = useState<OutboxRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<{ stats: DashboardStats; recentEmails: OutboxRow[] }>('/api/dashboard')
      .then((res) => {
        setStats(res.stats);
        setEmails(res.recentEmails || []);
      })
      .catch((err) => {
        notifyError(
          'No pudimos cargar las métricas',
          err instanceof ApiError ? err.message : 'Error de red.',
        );
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <PanelShell
      requiredModule="dashboard"
      title="Panel General"
      subtitle="Vista consolidada de usuarios, perfiles, tablas maestras y transacciones del sistema."
    >
      {loading || !stats ? (
        <div className="py-16 flex items-center justify-center gap-2 text-ink-muted">
          <Loader2 className="w-5 h-5 animate-spin text-primary" />
          <span className="text-sm font-semibold">Cargando resumen operativo...</span>
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          {/* KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {stats.usuariosActivos !== null ? (
              <div className="rounded-2xl bg-surface-lowest border border-outline-variant p-5 flex flex-col gap-2">
                <div className="flex items-center justify-between text-ink-muted">
                  <span className="text-xs font-bold uppercase tracking-wider">Usuarios</span>
                  <Users className="w-4 h-4 text-primary" />
                </div>
                <div className="font-display text-3xl font-extrabold text-ink tabular-nums">
                  {stats.usuariosActivos}
                </div>
                <p className="text-xs text-ink-muted">
                  Activos · {stats.usuariosBaja ?? 0} dado(s) de baja lógica ·{' '}
                  {stats.perfilesActivos ?? 0} perfiles
                </p>
              </div>
            ) : (
              <div className="rounded-2xl bg-surface-lowest border border-outline-variant p-5 flex flex-col gap-2">
                <div className="flex items-center justify-between text-ink-muted">
                  <span className="text-xs font-bold uppercase tracking-wider">Tu perfil</span>
                  <ShieldCheck className="w-4 h-4 text-primary" />
                </div>
                <div className="font-display text-2xl font-extrabold text-ink truncate">
                  {user?.perfil.nombre || 'Cliente'}
                </div>
                <p className="text-xs text-ink-muted">
                  {user?.modulos.length || 0} módulo(s) habilitados para tu cuenta
                </p>
              </div>
            )}

            <div className="rounded-2xl bg-surface-lowest border border-outline-variant p-5 flex flex-col gap-2">
              <div className="flex items-center justify-between text-ink-muted">
                <span className="text-xs font-bold uppercase tracking-wider">
                  {stats.stockTotal !== null ? 'Catálogo y Stock' : 'Catálogo'}
                </span>
                <Package className="w-4 h-4 text-cmyk-cyan" />
              </div>
              <div className="font-display text-3xl font-extrabold text-ink tabular-nums">
                {stats.stockTotal !== null ? `${stats.stockTotal} u.` : `${stats.productosActivos} prod.`}
              </div>
              <p className="text-xs text-ink-muted">
                {stats.stockTotal !== null
                  ? `${stats.productosActivos} productos activos en tablas maestras`
                  : 'Productos disponibles en la tienda'}
              </p>
            </div>

            <div className="rounded-2xl bg-surface-lowest border border-outline-variant p-5 flex flex-col gap-2">
              <div className="flex items-center justify-between text-ink-muted">
                <span className="text-xs font-bold uppercase tracking-wider">
                  {stats.scope === 'global' ? 'Pedidos Activos' : 'Mis Pedidos Activos'}
                </span>
                <Receipt className="w-4 h-4 text-success" />
              </div>
              <div className="font-display text-3xl font-extrabold text-ink tabular-nums">
                {stats.pedidosConfirmados}
              </div>
              <p className="text-xs text-ink-muted">
                {stats.scope === 'global' ? 'Facturación: ' : 'Total acumulado: '}
                <strong className="text-ink">{formatARS(stats.facturacionConfirmada)}</strong> ·{' '}
                {stats.pedidosRevertidos} rollback(s)
              </p>
            </div>

            {stats.tablasCount !== null ? (
              <div className="rounded-2xl bg-surface-lowest border border-outline-variant p-5 flex flex-col gap-2">
                <div className="flex items-center justify-between text-ink-muted">
                  <span className="text-xs font-bold uppercase tracking-wider">Arquitectura BD</span>
                  <Database className="w-4 h-4 text-amber-600" />
                </div>
                <div className="font-display text-3xl font-extrabold text-ink tabular-nums">
                  {stats.tablasCount} tablas
                </div>
                <p className="text-xs text-ink-muted">
                  {stats.modulosCount ?? 0} módulos establecidos · ACID con ROLLBACK
                </p>
              </div>
            ) : (
              <div className="rounded-2xl bg-surface-lowest border border-outline-variant p-5 flex flex-col gap-2">
                <div className="flex items-center justify-between text-ink-muted">
                  <span className="text-xs font-bold uppercase tracking-wider">Mi cuenta</span>
                  <ShieldCheck className="w-4 h-4 text-amber-600" />
                </div>
                <div className="font-display text-3xl font-extrabold text-ink tabular-nums">
                  {stats.misPedidosCount}
                </div>
                <p className="text-xs text-ink-muted">
                  Pedidos registrados en tu historial personal
                </p>
              </div>
            )}
          </div>

          {/* User's Available Modules Grid */}
          <section className="rounded-2xl bg-surface-lowest border border-outline-variant p-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="font-display text-lg font-extrabold text-ink">
                  Tus módulos asignados
                </h2>
                <p className="text-xs text-ink-muted">
                  Acceso determinado dinámicamente por tu perfil{' '}
                  <strong className="text-ink">{user?.perfil.nombre}</strong>.
                </p>
              </div>
              <ShieldCheck className="w-5 h-5 text-primary" />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {user?.modulos.map((mod) => (
                <a
                  key={mod.id}
                  href={mod.ruta}
                  className="group rounded-xl border border-outline-variant/80 bg-surface-low/50 hover:bg-surface-lowest hover:border-primary/50 p-4 flex flex-col justify-between gap-2 transition-all"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-sm font-extrabold text-ink group-hover:text-primary transition-colors">
                        {mod.nombre}
                      </span>
                      <ArrowRight className="w-4 h-4 text-ink-muted group-hover:text-primary group-hover:translate-x-0.5 transition-all" />
                    </div>
                    <p className="text-xs text-ink-muted mt-1 leading-relaxed">{mod.descripcion}</p>
                  </div>
                  <span className="text-[11px] font-mono text-ink-muted">{mod.ruta}</span>
                </a>
              ))}
            </div>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Recent Transactions Audit */}
            <section className="rounded-2xl bg-surface-lowest border border-outline-variant p-5 flex flex-col gap-3">
              <div className="flex items-center gap-2">
                <History className="w-4 h-4 text-primary" />
                <h2 className="font-display text-base font-extrabold text-ink">
                  Actividad transaccional reciente
                </h2>
              </div>

              {stats.recentLogs.length === 0 ? (
                <p className="text-xs text-ink-muted py-6 text-center">
                  Todavía no hay transacciones registradas. Creá un pedido desde la tienda o el módulo Transacciones.
                </p>
              ) : (
                <ul className="divide-y divide-outline-variant/60">
                  {stats.recentLogs.map((log) => {
                    const isRollback = log.accion.includes('ROLLBACK');
                    return (
                      <li key={log.id} className="py-2.5 flex items-start gap-2.5 text-xs">
                        <span
                          className={`mt-0.5 px-2 py-0.5 rounded-full font-bold text-[10px] shrink-0 ${
                            isRollback
                              ? 'bg-red-100 text-error'
                              : 'bg-success-container text-success'
                          }`}
                        >
                          {isRollback ? (
                            <span className="inline-flex items-center gap-1">
                              <RotateCcw className="w-3 h-3" />
                              {log.accion}
                            </span>
                          ) : (
                            log.accion
                          )}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-ink leading-snug">{log.detalle}</p>
                          <p className="text-[11px] text-ink-muted mt-0.5">
                            {log.usuarioNombre || 'Sistema'} · {log.createdAt}
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {/* Recent Outbox Emails (Admins) */}
            {emails.length > 0 && (
              <section className="rounded-2xl bg-surface-lowest border border-outline-variant p-5 flex flex-col gap-3">
                <div className="flex items-center gap-2">
                  <Mail className="w-4 h-4 text-cmyk-cyan" />
                  <h2 className="font-display text-base font-extrabold text-ink">
                    Correos de verificación y recuperación
                  </h2>
                </div>
                <ul className="divide-y divide-outline-variant/60">
                  {emails.map((em) => (
                    <li key={em.id} className="py-2.5 flex flex-col gap-1 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <strong className="text-ink truncate">{em.asunto}</strong>
                        <span className="px-2 py-0.5 rounded-full bg-surface-low text-[10px] font-bold text-ink-muted shrink-0">
                          {em.estado}
                        </span>
                      </div>
                      <span className="text-ink-muted">Para: {em.para_email}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        </div>
      )}
    </PanelShell>
  );
}
