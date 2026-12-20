import { useEffect, type ReactNode } from 'react';
import { ArrowLeft, Loader2, LogOut, ShoppingBag, User } from 'lucide-react';
import { useAuthSession } from '@features/auth';

interface AccountShellProps {
  activeTab: 'profile' | 'orders';
  title: string;
  subtitle: string;
  children: ReactNode;
}

export default function AccountShell({
  activeTab,
  title,
  subtitle,
  children,
}: AccountShellProps) {
  const { user, hydrated, verifiedWithServer, logoutAccount } = useAuthSession();

  useEffect(() => {
    if (!hydrated || !verifiedWithServer) return;
    if (!user) {
      const next = encodeURIComponent(window.location.pathname + window.location.search);
      window.location.replace(`/acceso?next=${next}&motivo=sesion_requerida`);
    }
  }, [hydrated, verifiedWithServer, user]);

  if (!hydrated || !verifiedWithServer) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3 p-6">
        <Loader2 className="w-6 h-6 text-primary animate-spin" aria-hidden="true" />
        <p className="text-sm font-medium text-ink-muted">Verificando tu sesión…</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3 p-6">
        <Loader2 className="w-6 h-6 text-primary animate-spin" aria-hidden="true" />
        <p className="text-sm font-medium text-ink-muted">Redirigiendo al acceso…</p>
      </div>
    );
  }

  const initial = (user.name.trim().charAt(0) || 'U').toUpperCase();

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 flex flex-col gap-6">
      {/* Account Header & Section Switcher */}
      <section className="rounded-2xl bg-surface-lowest border border-outline-variant p-5 sm:p-6 flex flex-col gap-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <span className="w-12 h-12 rounded-xl bg-ink text-on-primary font-display text-lg font-extrabold inline-flex items-center justify-center shrink-0">
              {initial}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-2xl sm:text-[28px] font-extrabold text-ink tracking-tight leading-tight truncate">
                  {title}
                </h1>
                <span className="px-2.5 py-0.5 rounded-full bg-surface-low border border-outline-variant text-[11.5px] font-semibold text-ink-muted shrink-0">
                  {user.perfil.nombre}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-ink-muted mt-1">{subtitle}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 self-start sm:self-center">
            <a
              href="/catalogo"
              className="inline-flex items-center gap-1.5 h-10 px-4 rounded-full border border-outline-variant bg-surface-low/60 text-xs font-semibold text-ink hover:border-ink active:scale-[0.97] transition-[border-color,transform] duration-150 ease-[var(--ease-out)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Seguir comprando</span>
            </a>
            <button
              type="button"
              onClick={() => logoutAccount('/acceso')}
              className="inline-flex items-center gap-1.5 h-10 px-4 rounded-full border border-outline-variant bg-surface-lowest text-xs font-semibold text-ink-muted hover:text-error hover:border-error/40 active:scale-[0.97] transition-[color,border-color,transform] duration-150 ease-[var(--ease-out)] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Salir</span>
            </button>
          </div>
        </div>

        {/* Explicit Mi perfil / Mis pedidos buttons */}
        <nav
          aria-label="Secciones de tu cuenta"
          className="flex flex-wrap items-center gap-2 pt-4 border-t border-outline-variant/70"
        >
          <a
            href="/mi-perfil"
            aria-current={activeTab === 'profile' ? 'page' : undefined}
            className={`inline-flex items-center gap-2 h-10 px-4 rounded-full text-xs sm:text-sm font-bold active:scale-[0.97] transition-[background-color,border-color,color,transform] duration-150 ease-[var(--ease-out)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
              activeTab === 'profile'
                ? 'bg-ink text-on-primary shadow-xs'
                : 'bg-surface-low text-ink-muted border border-outline-variant hover:text-ink hover:border-ink'
            }`}
          >
            <User className="w-4 h-4" aria-hidden="true" />
            <span>Mi perfil</span>
          </a>

          <a
            href="/mis-pedidos"
            aria-current={activeTab === 'orders' ? 'page' : undefined}
            className={`inline-flex items-center gap-2 h-10 px-4 rounded-full text-xs sm:text-sm font-bold active:scale-[0.97] transition-[background-color,border-color,color,transform] duration-150 ease-[var(--ease-out)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
              activeTab === 'orders'
                ? 'bg-ink text-on-primary shadow-xs'
                : 'bg-surface-low text-ink-muted border border-outline-variant hover:text-ink hover:border-ink'
            }`}
          >
            <ShoppingBag className="w-4 h-4" aria-hidden="true" />
            <span>Mis pedidos</span>
          </a>
        </nav>
      </section>

      {children}
    </div>
  );
}
