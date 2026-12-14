import { useEffect, useState, type ReactNode } from 'react';
import {
  Database,
  ExternalLink,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  Receipt,
  ShieldCheck,
  ShoppingBag,
  Users,
  X,
} from 'lucide-react';
import { getDefaultAuthorizedRoute, useAuthSession, userHasModule } from '@features/auth';
import { SITE_CONFIG } from '@shared/config/site';

interface PanelShellProps {
  requiredModule: string;
  title: string;
  subtitle: string;
  children: ReactNode;
}

function ModuleIcon({ icon }: { icon: string }) {
  switch (icon) {
    case 'users':
      return <Users className="w-4 h-4 shrink-0" aria-hidden="true" />;
    case 'shield-check':
      return <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />;
    case 'database':
      return <Database className="w-4 h-4 shrink-0" aria-hidden="true" />;
    case 'receipt':
      return <Receipt className="w-4 h-4 shrink-0" aria-hidden="true" />;
    case 'shopping-bag':
      return <ShoppingBag className="w-4 h-4 shrink-0" aria-hidden="true" />;
    default:
      return <LayoutDashboard className="w-4 h-4 shrink-0" aria-hidden="true" />;
  }
}

export default function PanelShell({
  requiredModule,
  title,
  subtitle,
  children,
}: PanelShellProps) {
  const { user, hydrated, verifiedWithServer, transition, logoutAccount } = useAuthSession();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [currentPath, setCurrentPath] = useState('/panel');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    setCurrentPath(window.location.pathname.replace(/\/+$/, '') || '/panel');
  }, []);

  useEffect(() => {
    if (
      typeof window === 'undefined' ||
      !hydrated ||
      !verifiedWithServer ||
      transition?.kind === 'logout'
    ) {
      return;
    }

    if (!user) {
      const next = encodeURIComponent(window.location.pathname + window.location.search);
      window.location.replace(`/acceso?next=${next}&motivo=sesion_requerida`);
      return;
    }

    if (user.perfil.codigo !== 'admin' || !userHasModule(user, requiredModule)) {
      const allowedTarget =
        user.perfil.codigo === 'admin'
          ? (userHasModule(user, 'dashboard') && requiredModule !== 'dashboard'
              ? '/panel'
              : user.modulos.find((m) => m.codigo !== requiredModule)?.ruta) || '/'
          : '/';
      window.location.replace(
        `${allowedTarget}?acceso_denegado=${encodeURIComponent(requiredModule)}`,
      );
    }
  }, [hydrated, verifiedWithServer, user, transition?.kind, requiredModule]);

  if (!hydrated || !verifiedWithServer) {
    return (
      <div className="min-h-screen bg-surface flex flex-col items-center justify-center gap-3 p-6">
        <Loader2 className="w-8 h-8 text-primary animate-spin" aria-hidden="true" />
        <p className="text-sm font-semibold text-ink-muted">
          Verificando sesión activa y permisos de perfil...
        </p>
      </div>
    );
  }

  if (!user || user.perfil.codigo !== 'admin' || !userHasModule(user, requiredModule)) {
    return (
      <div className="min-h-screen bg-surface flex flex-col items-center justify-center gap-3 p-6">
        <Loader2 className="w-7 h-7 text-primary animate-spin" aria-hidden="true" />
        <p className="text-sm font-semibold text-ink-muted">Redirigiendo...</p>
      </div>
    );
  }

  const initial = (user.name.trim().charAt(0) || 'U').toUpperCase();
  const brandHref = getDefaultAuthorizedRoute(user);

  function renderNavLinks(onClickItem?: () => void) {
    return (
      <nav aria-label="Módulos del sistema" className="flex flex-col gap-1">
        {user!.modulos.map((mod) => {
          const cleanRoute = mod.ruta.replace(/\/+$/, '') || '/panel';
          const isActive = currentPath === cleanRoute;
          return (
            <a
              key={mod.id}
              href={mod.ruta}
              onClick={onClickItem}
              className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-bold transition-colors ${
                isActive
                  ? 'bg-primary text-on-primary shadow-xs'
                  : 'text-ink-muted hover:text-ink hover:bg-surface-container'
              }`}
            >
              <ModuleIcon icon={mod.icono} />
              <span className="truncate">{mod.nombre}</span>
            </a>
          );
        })}
      </nav>
    );
  }

  return (
    <div className="min-h-screen bg-surface flex flex-col">
      {/* Top Bar — always shows user's name in top-right corner */}
      <header className="sticky top-0 z-30 h-[68px] bg-surface-lowest/95 backdrop-blur-md border-b border-outline-variant/80 px-4 sm:px-6 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Abrir menú de módulos"
            className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded-xl border border-outline-variant bg-surface-lowest text-ink hover:bg-surface-container cursor-pointer shrink-0"
          >
            <Menu className="w-5 h-5" />
          </button>

          <a href={brandHref} className="inline-flex items-center gap-2 shrink-0">
            <span className="flex items-center gap-1" aria-hidden="true">
              <span className="w-2 h-2 rounded-full bg-cmyk-cyan" />
              <span className="w-2 h-2 rounded-full bg-cmyk-magenta" />
              <span className="w-2 h-2 rounded-full bg-cmyk-yellow" />
            </span>
            <span className="font-display text-lg sm:text-xl font-extrabold text-ink tracking-tight">
              {SITE_CONFIG.brandName}
            </span>
          </a>

          <span className="hidden sm:inline-block h-5 w-px bg-outline-variant" aria-hidden="true" />
          <a
            href="/"
            className="hidden sm:inline-flex items-center gap-1.5 text-xs font-bold text-ink-muted hover:text-primary transition-colors"
          >
            <span>Tienda pública</span>
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          </a>
        </div>

        {/* Top-Right: Logged-in user name (cached in localStorage + verified) & logout */}
        <div className="flex items-center gap-2 shrink-0">
          <div
            className="inline-flex items-center gap-2.5 pl-1.5 pr-3 py-1 rounded-full border border-outline-variant bg-surface-low"
            title={`Sesión activa: ${user.name} (${user.email})`}
          >
            <span className="w-8 h-8 rounded-full bg-primary-container text-on-primary-container text-xs font-extrabold inline-flex items-center justify-center shrink-0">
              {initial}
            </span>
            <div className="flex flex-col leading-tight max-w-[140px] sm:max-w-[210px]">
              <span className="text-xs sm:text-sm font-bold text-ink truncate">{user.name}</span>
              <span className="text-[10px] font-semibold text-primary truncate">
                {user.perfil.nombre}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => logoutAccount('/acceso')}
            aria-label="Cerrar sesión"
            title="Cerrar sesión"
            className="inline-flex items-center justify-center gap-1.5 h-10 px-3 rounded-full border border-outline-variant bg-surface-lowest text-xs font-bold text-ink-muted hover:text-error hover:border-error/40 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            <span className="hidden md:inline">Salir</span>
          </button>
        </div>
      </header>

      <div className="flex-1 flex min-w-0">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:flex w-64 shrink-0 flex-col justify-between border-r border-outline-variant/80 bg-surface-lowest p-4">
          <div className="flex flex-col gap-4">
            <div className="px-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                Módulos habilitados
              </p>
              <p className="text-xs text-ink-muted mt-0.5">
                Perfil: <strong className="text-ink">{user.perfil.nombre}</strong>
              </p>
            </div>
            {renderNavLinks()}
          </div>

          <div className="rounded-2xl bg-surface-low border border-outline-variant/70 p-3.5 text-xs text-ink-muted">
            <p className="font-bold text-ink">Sesión protegida</p>
            <p className="mt-1 leading-relaxed">
              Las rutas y operaciones se validan en el servidor según tu perfil asignado.
            </p>
          </div>
        </aside>

        {/* Mobile Drawer Sidebar */}
        {mobileMenuOpen && (
          <div
            className="lg:hidden fixed inset-0 z-50 bg-ink/45 backdrop-blur-xs flex"
            onClick={(e) => {
              if (e.target === e.currentTarget) setMobileMenuOpen(false);
            }}
          >
            <aside className="w-72 max-w-[85vw] bg-surface-lowest h-full shadow-2xl p-4 flex flex-col gap-5">
              <div className="flex items-center justify-between border-b border-outline-variant pb-3">
                <div>
                  <p className="font-display text-base font-extrabold text-ink">
                    {SITE_CONFIG.brandName}
                  </p>
                  <p className="text-xs text-primary font-semibold">{user.perfil.nombre}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Cerrar menú"
                  className="w-9 h-9 rounded-full inline-flex items-center justify-center text-ink-muted hover:bg-surface-container cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              {renderNavLinks(() => setMobileMenuOpen(false))}
              <a
                href="/"
                className="mt-auto inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-full border border-outline-variant text-xs font-bold text-ink hover:bg-surface-container"
              >
                <span>Volver a la tienda pública</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </aside>
          </div>
        )}

        {/* Main Content Area */}
        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 max-w-[1320px] w-full mx-auto">
          <header className="mb-6 flex flex-col gap-1">
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-ink tracking-tight">
              {title}
            </h1>
            <p className="text-sm text-ink-muted">{subtitle}</p>
          </header>
          {children}
        </main>
      </div>
    </div>
  );
}
