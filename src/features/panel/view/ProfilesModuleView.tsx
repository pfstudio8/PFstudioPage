import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Mail,
  MessageCircle,
  RefreshCw,
  Search,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { ApiError, apiFetch } from '@shared/lib/api';
import { formatShortDateAR } from '@shared/lib/format';
import { notifyError } from '@shared/ui/notifications';
import PanelShell from './PanelShell';

interface RegisteredProfileRow {
  id: number;
  nombre: string;
  email: string;
  whatsapp: string;
  perfilCodigo: string;
  perfilNombre: string;
  emailVerificado: boolean;
  activo: boolean;
  createdAt: string;
  esUnicoAdmin: boolean;
}

type ProfileFilter = 'all' | 'clientes' | 'verified' | 'pending';

function toWhatsAppDirectLink(phone: string): string | null {
  const digits = phone.replace(/[^\d]/g, '');
  if (digits.length < 8) return null;
  return `https://wa.me/${digits}`;
}

export default function ProfilesModuleView() {
  const [profiles, setProfiles] = useState<RegisteredProfileRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<ProfileFilter>('all');

  const loadProfiles = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true);
    else setLoading(true);
    try {
      const res = await apiFetch<{ users: RegisteredProfileRow[] }>('/api/users?status=all');
      const ordered = [...(res.users || [])].sort((a, b) => b.id - a.id);
      setProfiles(ordered);
    } catch (err) {
      notifyError(
        'No pudimos cargar el historial de perfiles',
        err instanceof ApiError ? err.message : 'Error de conexión.',
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadProfiles(false);
  }, [loadProfiles]);

  const counts = useMemo(() => {
    const clientes = profiles.filter((p) => p.perfilCodigo !== 'admin').length;
    const verified = profiles.filter((p) => p.emailVerificado).length;
    const pending = profiles.filter((p) => !p.emailVerificado).length;
    return { total: profiles.length, clientes, verified, pending };
  }, [profiles]);

  const visibleProfiles = useMemo(() => {
    const q = search.trim().toLowerCase();
    return profiles.filter((p) => {
      if (filter === 'clientes' && p.perfilCodigo === 'admin') return false;
      if (filter === 'verified' && !p.emailVerificado) return false;
      if (filter === 'pending' && p.emailVerificado) return false;
      if (!q) return true;
      return (
        p.nombre.toLowerCase().includes(q) ||
        p.email.toLowerCase().includes(q) ||
        (p.whatsapp && p.whatsapp.toLowerCase().includes(q))
      );
    });
  }, [profiles, search, filter]);

  const headerActions = (
    <button
      type="button"
      onClick={() => void loadProfiles(true)}
      disabled={refreshing}
      className="inline-flex items-center gap-1.5 h-10 px-4 rounded-full border border-outline-variant bg-surface-lowest text-xs font-semibold text-ink hover:border-ink hover:bg-surface active:scale-[0.97] disabled:opacity-60 disabled:active:scale-100 transition-[border-color,background-color,transform] duration-150 ease-[var(--ease-out)] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
    >
      <RefreshCw
        className={`w-3.5 h-3.5 text-ink-muted ${refreshing ? 'animate-spin' : ''}`}
        aria-hidden="true"
      />
      <span>{refreshing ? 'Actualizando…' : 'Actualizar'}</span>
    </button>
  );

  return (
    <PanelShell
      requiredModule="perfiles"
      title="Historial de perfiles"
      subtitle="Listado de todos los perfiles y cuentas registradas en PFstudio, con su estado de verificación y contacto."
      headerActions={headerActions}
    >
      <div className="flex flex-col gap-5">
        {/* Unified 4-Cell Stats Ledger */}
        <div className="rounded-2xl bg-surface-lowest border border-ink/[0.08] shadow-[0_10px_30px_-20px_rgba(14,16,20,0.14)] overflow-hidden">
          <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x divide-outline-variant/80">
            <div className="p-4 sm:p-5 flex flex-col gap-1">
              <span className="text-xs font-medium text-ink-muted">Total perfiles</span>
              <span className="font-mono-tech text-2xl font-bold text-ink tabular-nums">
                {counts.total}
              </span>
            </div>
            <div className="p-4 sm:p-5 flex flex-col gap-1">
              <span className="text-xs font-medium text-ink-muted">Clientes</span>
              <span className="font-mono-tech text-2xl font-bold text-ink tabular-nums">
                {counts.clientes}
              </span>
            </div>
            <div className="p-4 sm:p-5 flex flex-col gap-1">
              <span className="text-xs font-medium text-ink-muted">Verificados</span>
              <span className="font-mono-tech text-2xl font-bold text-emerald-700 tabular-nums">
                {counts.verified}
              </span>
            </div>
            <div className="p-4 sm:p-5 flex flex-col gap-1">
              <span className="text-xs font-medium text-ink-muted">Sin verificar</span>
              <span className="font-mono-tech text-2xl font-bold text-amber-700 tabular-nums">
                {counts.pending}
              </span>
            </div>
          </div>
          <div className="h-[2.5px] w-full cmyk-bar" aria-hidden="true" />
        </div>

        {/* Search & Filter Controls */}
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
              placeholder="Buscar por nombre, correo o WhatsApp…"
              aria-label="Buscar perfiles registrados"
              className="w-full h-10 pl-10 pr-9 rounded-xl border border-outline-variant bg-surface text-sm text-ink placeholder:text-outline focus:bg-surface-lowest focus-visible:border-ink focus-visible:ring-2 focus-visible:ring-primary/15 focus-visible:outline-none transition-[border-color,background-color,box-shadow] duration-150"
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

          <div className="flex items-center gap-1.5 flex-wrap" role="tablist" aria-label="Filtrar perfiles">
            {[
              { key: 'all', label: 'Todos' },
              { key: 'clientes', label: 'Clientes' },
              { key: 'verified', label: 'Verificados' },
              { key: 'pending', label: 'Sin verificar' },
            ].map((tab) => {
              const active = filter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilter(tab.key as ProfileFilter)}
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

        {/* Registered Profiles History List */}
        <section className="rounded-2xl bg-surface-lowest border border-outline-variant/80 overflow-hidden shadow-[0_8px_24px_-18px_rgba(14,16,20,0.14)]">
          {loading ? (
            <div className="p-5 flex flex-col gap-3 animate-pulse">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="h-16 rounded-xl bg-surface-low" />
              ))}
            </div>
          ) : visibleProfiles.length === 0 ? (
            <div className="py-14 px-6 text-center flex flex-col items-center gap-2">
              <span className="w-11 h-11 rounded-full bg-surface-low text-ink-muted inline-flex items-center justify-center">
                <Users className="w-5 h-5" aria-hidden="true" />
              </span>
              <p className="font-display text-base font-bold text-ink">
                No hay perfiles con este filtro
              </p>
              <p className="text-xs text-ink-muted">
                Probá cambiar la búsqueda para ver todos los perfiles creados.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-outline-variant/70">
              {visibleProfiles.map((p) => {
                const initial = (p.nombre.trim().charAt(0) || 'U').toUpperCase();
                const waUrl = p.whatsapp ? toWhatsAppDirectLink(p.whatsapp) : null;
                return (
                  <li
                    key={p.id}
                    className="px-4 sm:px-5 py-4 hover:bg-surface/80 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <span
                        className={`w-10 h-10 rounded-full font-display text-sm font-bold inline-flex items-center justify-center shrink-0 ${
                          p.esUnicoAdmin
                            ? 'bg-ink text-on-primary'
                            : 'bg-primary-container text-on-primary-container'
                        }`}
                      >
                        {initial}
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-display text-[15px] font-bold text-ink truncate">
                            {p.nombre}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold ${
                              p.esUnicoAdmin
                                ? 'bg-ink text-on-primary'
                                : 'bg-surface-low text-ink-muted ring-1 ring-outline-variant'
                            }`}
                          >
                            {p.esUnicoAdmin && <ShieldCheck className="w-3 h-3" aria-hidden="true" />}
                            <span>{p.perfilNombre}</span>
                          </span>
                          {p.emailVerificado ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/80 text-[10.5px] font-semibold">
                              <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                              <span>Verificado</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 ring-1 ring-amber-200/80 text-[10.5px] font-semibold">
                              <Clock className="w-3 h-3" aria-hidden="true" />
                              <span>Pendiente</span>
                            </span>
                          )}
                        </div>

                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-ink-muted">
                          <span className="inline-flex items-center gap-1 truncate">
                            <Mail className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>{p.email}</span>
                          </span>
                          {p.whatsapp && <span className="tabular-nums">{p.whatsapp}</span>}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                      {waUrl && (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full border border-outline-variant bg-surface-lowest text-xs font-semibold text-ink hover:border-ink hover:bg-surface-low transition-colors"
                        >
                          <MessageCircle className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                          <span>WhatsApp</span>
                        </a>
                      )}
                      <div className="text-right">
                        <span className="block text-[11px] font-medium text-ink-muted">
                          Registrado
                        </span>
                        <span className="font-mono-tech text-xs font-medium text-ink tabular-nums">
                          {formatShortDateAR(p.createdAt)}
                        </span>
                      </div>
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
