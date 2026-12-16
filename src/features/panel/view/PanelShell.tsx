import { useEffect, useState, type ReactNode } from 'react';
import {
  Activity,
  ArrowUpRight,
  Database,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  PanelLeftClose,
  Receipt,
  ShieldCheck,
  ShoppingBag,
  Store,
  Users,
  X,
} from 'lucide-react';
import { getDefaultAuthorizedRoute, useAuthSession, userHasModule } from '@features/auth';
import { SITE_CONFIG } from '@shared/config/site';

interface PanelShellProps {
  requiredModule: string;
  title: string;
  subtitle: string;
  headerActions?: ReactNode;
  children: ReactNode;
}

function ModuleIcon({ icon }: { icon: string }) {
  switch (icon) {
    case 'activity':
      return <Activity className="w-4 h-4 shrink-0" aria-hidden="true" />;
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
  headerActions,
  children,
}: PanelShellProps) {
  const { user, hydrated, verifiedWithServer, transition, logoutAccount } = useAuthSession();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [currentPath, setCurrentPath] = useState('/panel');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    setCurrentPath(window.location.pathname.replace(/\/+$/, '') || '/panel');
  }, []);

  useEffect(() => {
    if (!drawerOpen || typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setDrawerOpen(false);
    }
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [drawerOpen]);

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
      <div className="min-h-screen bg-surface-low flex flex-col items-center justify-center gap-3 p-6">
        <Loader2 className="w-7 h-7 text-primary animate-spin" aria-hidden="true" />
        <p className="text-sm font-medium text-ink-muted">
          Verificando sesión activa y permisos…
        </p>
      </div>
    );
  }

  if (!user || user.perfil.codigo !== 'admin' || !userHasModule(user, requiredModule)) {
    return (
      <div className="min-h-screen bg-surface-low flex flex-col items-center justify-center gap-3 p-6">
        <Loader2 className="w-6 h-6 text-primary animate-spin" aria-hidden="true" />
        <p className="text-sm font-medium text-ink-muted">Redirigiendo…</p>
      </div>
    );
  }

  const initial = (user.name.trim().charAt(0) || 'A').toUpperCase();
  const brandHref = getDefaultAuthorizedRoute(user);

  const navItems: { id: string; nombre: string; ruta: string; icono: string }[] = [];
  if (userHasModule(user, 'dashboard')) {
    navItems.push(
      { id: 'panel-general', nombre: 'Panel General', ruta: '/panel', icono: 'layout-dashboard' },
      { id: 'auditoria', nombre: 'Auditoría', ruta: '/panel/auditoria', icono: 'activity' },
    );
  }
  if (userHasModule(user, 'perfiles')) {
    navItems.push({
      id: 'perfiles',
      nombre: 'Perfiles',
      ruta: '/panel/perfiles',
      icono: 'users',
    });
  }
  if (userHasModule(user, 'mis_pedidos')) {
    navItems.push({
      id: 'mis-pedidos',
      nombre: 'Mis Pedidos',
      ruta: '/panel/mis-pedidos',
      icono: 'shopping-bag',
    });
  }

  return (
    <div className="min-h-screen bg-surface-low flex flex-col">
      <div className="h-[2.5px] w-full cmyk-bar shrink-0" aria-hidden="true" />

      {/* Top Bar */}
      <header className="sticky top-0 z-30 h-16 bg-surface-lowest/92 backdrop-blur-xl border-b border-ink/[0.07] px-4 sm:px-6 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setDrawerOpen((prev) => !prev)}
            aria-label={drawerOpen ? 'Cerrar menú de secciones' : 'Abrir menú de secciones'}
            aria-expanded={drawerOpen}
            aria-controls="panel-nav-drawer"
            className="inline-flex items-center justify-center gap-2 h-9 px-2.5 sm:px-3 rounded-xl border border-ink/[0.1] bg-surface-lowest text-xs font-semibold text-ink hover:border-ink hover:bg-surface-low transition-colors cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          >
            {drawerOpen ? (
              <PanelLeftClose className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
            ) : (
              <Menu className="w-4 h-4 shrink-0" aria-hidden="true" />
            )}
            <span className="hidden sm:inline">Menú</span>
          </button>

          <a
            href={brandHref}
            className="inline-flex items-center gap-2.5 shrink-0 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink"
          >
            <span
              className="w-7 h-7 rounded-lg bg-ink text-on-primary font-display text-xs font-extrabold inline-flex items-center justify-center tracking-tight shrink-0"
              aria-hidden="true"
            >
              PF
            </span>
            <span
              translate="no"
              className="font-display text-lg font-bold text-ink tracking-[-0.025em]"
            >
              {SITE_CONFIG.brandName}
            </span>
          </a>

          <span className="hidden sm:inline-block h-4 w-px bg-ink/[0.12]" aria-hidden="true" />
          <span className="hidden sm:inline text-xs font-medium text-ink-muted truncate">
            {title}
          </span>
        </div>

        {/* Top-Right Controls */}
        <div className="flex items-center gap-2 shrink-0">
          <a
            href="/"
            className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full border border-ink/[0.1] bg-surface-lowest text-xs font-semibold text-ink hover:border-ink hover:bg-surface-low transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          >
            <Store className="w-3.5 h-3.5 text-ink-muted" aria-hidden="true" />
            <span>Tienda</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-ink-muted" aria-hidden="true" />
          </a>

          <div
            className="inline-flex items-center gap-2 pl-1 pr-3 py-1 rounded-full border border-outline-variant/80 bg-surface"
            title={`Sesión activa: ${user.name} (${user.email})`}
          >
            <span className="w-7 h-7 rounded-full bg-ink text-on-primary text-xs font-bold inline-flex items-center justify-center shrink-0">
              {initial}
            </span>
            <div className="flex flex-col leading-tight max-w-[130px] sm:max-w-[190px]">
              <span className="text-xs font-semibold text-ink truncate">{user.name}</span>
              <span className="text-[10px] font-medium text-primary truncate">
                {user.perfil.nombre}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => logoutAccount('/acceso')}
            aria-label="Cerrar sesión"
            title="Cerrar sesión"
            className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-full border border-ink/[0.1] bg-surface-lowest text-xs font-semibold text-ink-muted hover:text-error hover:border-rose-200 hover:bg-rose-50 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden md:inline">Salir</span>
          </button>
        </div>
      </header>

      {/* Backdrop for Sliding Left-to-Right Panel Drawer */}
      <div
        onClick={() => setDrawerOpen(false)}
        aria-hidden="true"
        className={`fixed inset-0 z-40 bg-ink/35 backdrop-blur-xs transition-opacity duration-250 ${
          drawerOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      />

      {/* Unified Collapsible Slide-Out Sidebar (slides right on open, slides left on close) */}
      <aside
        id="panel-nav-drawer"
        role="dialog"
        aria-modal="true"
        aria-label="Secciones del panel"
        aria-hidden={!drawerOpen}
        inert={!drawerOpen || undefined}
        className={`fixed top-0 left-0 bottom-0 z-50 w-[280px] max-w-[85vw] bg-surface-lowest border-r border-ink/[0.08] shadow-[20px_0_48px_-24px_rgba(14,16,20,0.32)] flex flex-col overscroll-contain transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          drawerOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-[2.5px] w-full cmyk-bar shrink-0" aria-hidden="true" />

        <div className="h-16 px-4 border-b border-ink/[0.08] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-7 h-7 rounded-lg bg-ink text-on-primary font-display text-xs font-extrabold inline-flex items-center justify-center shrink-0">
              PF
            </span>
            <div className="min-w-0">
              <p translate="no" className="font-display text-sm font-bold text-ink truncate">
                {SITE_CONFIG.brandName}
              </p>
              <p className="text-[11px] text-primary font-semibold truncate">
                {user.perfil.nombre}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            aria-label="Cerrar menú"
            className="w-8 h-8 rounded-full inline-flex items-center justify-center text-ink-muted hover:text-ink hover:bg-surface-low transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3 drawer-scroll">
          <p className="px-2.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-muted/80">
            Gestión del taller
          </p>
          <nav aria-label="Módulos del sistema" className="flex flex-col gap-1">
            {navItems.map((mod) => {
              const cleanRoute = mod.ruta.replace(/\/+$/, '') || '/panel';
              const isActive = currentPath === cleanRoute;
              return (
                <a
                  key={mod.id}
                  href={mod.ruta}
                  onClick={() => setDrawerOpen(false)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`group flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-[13.5px] font-semibold transition-[background-color,color,box-shadow] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                    isActive
                      ? 'bg-ink text-on-primary shadow-[0_8px_18px_-10px_rgba(14,16,20,0.45)]'
                      : 'text-ink-muted hover:text-ink hover:bg-surface-low'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5 min-w-0">
                    <ModuleIcon icon={mod.icono} />
                    <span className="truncate">{mod.nombre}</span>
                  </span>
                  {isActive && (
                    <span className="w-1.5 h-1.5 rounded-full bg-cmyk-magenta shrink-0" aria-hidden="true" />
                  )}
                </a>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-ink/[0.07] flex flex-col gap-2.5 shrink-0">
          <a
            href="/"
            onClick={() => setDrawerOpen(false)}
            className="group flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-surface hover:bg-surface-container border border-outline-variant/80 text-xs font-semibold text-ink transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          >
            <span className="inline-flex items-center gap-2">
              <Store className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
              <span>Ver tienda pública</span>
            </span>
            <ArrowUpRight
              className="w-3.5 h-3.5 text-ink-muted group-hover:text-ink group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform"
              aria-hidden="true"
            />
          </a>
          <div className="px-2.5 py-1 flex flex-col">
            <span className="text-xs font-semibold text-ink truncate">{user.name}</span>
            <span className="text-[11px] text-ink-muted truncate">{user.email}</span>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 max-w-[1320px] w-full mx-auto">
        <header className="mb-6 sm:mb-7 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="font-display text-2xl sm:text-[30px] leading-tight font-bold text-ink tracking-[-0.025em]">
              {title}
            </h1>
            <p className="text-sm text-ink-muted text-pretty">{subtitle}</p>
          </div>
          {headerActions && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">{headerActions}</div>
          )}
        </header>
        {children}
      </main>
    </div>
  );
}
