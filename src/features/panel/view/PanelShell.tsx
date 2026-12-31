import { useEffect, useState, type ReactNode } from 'react';
import {
  ArrowUpRight,
  Database,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  Package,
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
import './PanelStudio.css';

interface PanelShellProps {
  requiredModule: string;
  title: string;
  subtitle: string;
  headerActions?: ReactNode;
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
    case 'package':
      return <Package className="w-4 h-4 shrink-0" aria-hidden="true" />;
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
    navItems.push({
      id: 'panel-general',
      nombre: 'Panel General',
      ruta: '/panel',
      icono: 'layout-dashboard',
    });
  }
  if (userHasModule(user, 'perfiles')) {
    navItems.push({
      id: 'perfiles',
      nombre: 'Perfiles',
      ruta: '/panel/perfiles',
      icono: 'users',
    });
  }
  if (userHasModule(user, 'tablas_maestras')) {
    navItems.push({
      id: 'productos',
      nombre: 'Productos',
      ruta: '/panel/productos',
      icono: 'package',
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

  function renderNavLinks(onSelect?: () => void) {
    return (
      <nav aria-label="Módulos del sistema" className="flex flex-col gap-1">
        {navItems.map((mod) => {
          const cleanRoute = mod.ruta.replace(/\/+$/, '') || '/panel';
          const isActive = currentPath === cleanRoute;
          return (
            <a
              key={mod.id}
              href={mod.ruta}
              onClick={onSelect}
              aria-current={isActive ? 'page' : undefined}
              className={`group flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-[13.5px] font-semibold active:scale-[0.98] transition-[background-color,color,transform] duration-150 ease-[var(--ease-out)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                isActive
                  ? 'bg-surface-lowest text-ink shadow-[0_8px_20px_-10px_rgba(0,0,0,0.45)]'
                  : 'text-white/70 hover:text-white hover:bg-white/[0.08]'
              }`}
            >
              <span className="inline-flex items-center gap-2.5 min-w-0">
                <ModuleIcon icon={mod.icono} />
                <span className="truncate">{mod.nombre}</span>
              </span>
              {isActive && (
                <span
                  className="w-1.5 h-1.5 rounded-full bg-cmyk-magenta shrink-0"
                  aria-hidden="true"
                />
              )}
            </a>
          );
        })}
      </nav>
    );
  }

  return (
    <div className="pf-admin min-h-screen bg-surface-low text-ink flex">
      {/* Persistent Desktop Press-Ink Sidebar (lg+) */}
      <aside
        aria-label="Navegación lateral del panel"
        className="pf-admin-sidebar hidden lg:flex lg:flex-col lg:w-[256px] lg:shrink-0 sticky top-0 h-screen bg-ink text-on-primary border-r border-white/[0.08]"
      >
        <div className="h-[3px] w-full cmyk-bar shrink-0" aria-hidden="true" />

        {/* Sidebar Studio Identity */}
        <div className="h-16 px-5 border-b border-white/[0.09] flex items-center justify-between gap-2 shrink-0">
          <a
            href={brandHref}
            className="inline-flex items-center gap-2.5 min-w-0 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
          >
            <span
              className="w-8 h-8 rounded-lg bg-surface-lowest text-ink font-display text-xs font-extrabold inline-flex items-center justify-center tracking-tight shrink-0"
              aria-hidden="true"
            >
              PF
            </span>
            <div className="min-w-0 flex flex-col leading-tight">
              <span
                translate="no"
                className="font-display text-[15px] font-bold tracking-[-0.025em] text-on-primary truncate"
              >
                {SITE_CONFIG.brandName}
              </span>
              <span className="text-[11px] font-medium text-white/55 truncate">
                Consola / Admin
              </span>
            </div>
          </a>
        </div>

        {/* Navigation Links */}
        <div className="flex-1 overflow-y-auto px-3.5 py-5 flex flex-col gap-3 drawer-scroll">
          <span className="px-3 text-[11px] font-medium text-white/45">Gestión del taller</span>
          {renderNavLinks()}
          <div className="pf-admin-sidebar-edition" aria-hidden="true"><span>PF.</span><small>ESTUDIO DE IMPRESIÓN<br/>FORMOSA, AR</small></div>
        </div>

        {/* Bottom Dock: Public Store + Active Operator */}
        <div className="p-3.5 border-t border-white/[0.09] flex flex-col gap-2.5 shrink-0">
          <a
            href="/"
            className="group flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] text-xs font-semibold text-white/90 active:scale-[0.98] transition-[background-color,transform] duration-150 ease-[var(--ease-out)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <span className="inline-flex items-center gap-2">
              <Store className="w-3.5 h-3.5 text-cmyk-magenta" aria-hidden="true" />
              <span>Ver tienda pública</span>
            </span>
            <ArrowUpRight
              className="w-3.5 h-3.5 text-white/60 transition-transform duration-180 ease-[var(--ease-out)] [@media(hover:hover)_and_(pointer:fine)]:group-hover:translate-x-0.5 [@media(hover:hover)_and_(pointer:fine)]:group-hover:-translate-y-0.5"
              aria-hidden="true"
            />
          </a>

          <div className="px-2.5 py-2 rounded-xl bg-white/[0.04] flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-full bg-primary text-on-primary text-xs font-bold inline-flex items-center justify-center shrink-0">
              {initial}
            </span>
            <div className="min-w-0 flex-1 leading-tight">
              <p className="text-xs font-semibold text-white truncate">{user.name}</p>
              <p className="text-[11px] text-white/55 truncate">{user.email}</p>
            </div>
            <button
              type="button"
              onClick={() => logoutAccount('/acceso')}
              aria-label="Cerrar sesión"
              title="Cerrar sesión"
              className="w-8 h-8 rounded-full inline-flex items-center justify-center text-white/65 hover:text-white hover:bg-white/[0.1] active:scale-[0.94] transition-[background-color,color,transform] duration-150 ease-[var(--ease-out)] cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile / Tablet Backdrop for Collapsible Drawer */}
      <div
        onClick={() => setDrawerOpen(false)}
        aria-hidden="true"
        className={`lg:hidden fixed inset-0 z-40 bg-ink/45 backdrop-blur-xs transition-opacity duration-200 ${
          drawerOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      />

      {/* Collapsible Slide-Out Navigation Drawer (< lg) */}
      <aside
        id="panel-nav-drawer"
        role="dialog"
        aria-modal="true"
        aria-label="Secciones del panel"
        aria-hidden={!drawerOpen}
        inert={!drawerOpen || undefined}
        className={`pf-admin-drawer lg:hidden fixed top-0 left-0 bottom-0 z-50 w-[280px] max-w-[85vw] bg-ink text-on-primary border-r border-white/[0.1] shadow-[20px_0_48px_-24px_rgba(14,16,20,0.45)] flex flex-col overscroll-contain transition-transform ease-[var(--ease-drawer)] motion-reduce:transition-none ${
          drawerOpen ? 'translate-x-0 duration-300' : '-translate-x-full duration-200'
        }`}
      >
        <div className="h-[3px] w-full cmyk-bar shrink-0" aria-hidden="true" />

        <div className="h-16 px-4 border-b border-white/[0.09] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-lg bg-surface-lowest text-ink font-display text-xs font-extrabold inline-flex items-center justify-center shrink-0">
              PF
            </span>
            <div className="min-w-0">
              <p translate="no" className="font-display text-sm font-bold text-white truncate">
                {SITE_CONFIG.brandName}
              </p>
              <p className="text-[11px] text-white/60 font-medium truncate">
                {user.perfil.nombre}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            aria-label="Cerrar menú"
            className="w-9 h-9 rounded-full inline-flex items-center justify-center text-white/75 hover:text-white hover:bg-white/[0.1] active:scale-[0.94] transition-[background-color,color,transform] duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3 drawer-scroll">
          <span className="px-3 text-[11px] font-medium text-white/45">Gestión del taller</span>
          {renderNavLinks(() => setDrawerOpen(false))}
        </div>

        <div className="p-4 border-t border-white/[0.09] flex flex-col gap-2.5 shrink-0 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <a
            href="/"
            onClick={() => setDrawerOpen(false)}
            className="group flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] text-xs font-semibold text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <span className="inline-flex items-center gap-2">
              <Store className="w-3.5 h-3.5 text-cmyk-magenta" aria-hidden="true" />
              <span>Ver tienda pública</span>
            </span>
            <ArrowUpRight className="w-3.5 h-3.5 text-white/60" aria-hidden="true" />
          </a>
          <div className="px-2 py-1 flex flex-col">
            <span className="text-xs font-semibold text-white truncate">{user.name}</span>
            <span className="text-[11px] text-white/55 truncate">{user.email}</span>
          </div>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
        {/* Top Utility Bar */}
        <header className="pf-admin-top sticky top-0 z-30 h-16 bg-surface-lowest/94 backdrop-blur-md border-b border-outline-variant/85 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3 pt-[env(safe-area-inset-top)]">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen((prev) => !prev)}
              aria-label={drawerOpen ? 'Cerrar menú de secciones' : 'Abrir menú de secciones'}
              aria-expanded={drawerOpen}
              aria-controls="panel-nav-drawer"
              className="lg:hidden inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-full border border-outline-variant bg-surface-lowest text-xs font-semibold text-ink hover:border-ink active:scale-[0.96] transition-[border-color,transform] duration-150 ease-[var(--ease-out)] cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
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
              className="inline-flex items-center gap-2 shrink-0 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink"
            >
              <span
                className="lg:hidden w-7 h-7 rounded-lg bg-ink text-on-primary font-display text-xs font-extrabold inline-flex items-center justify-center tracking-tight shrink-0"
                aria-hidden="true"
              >
                PF
              </span>
              <span
                translate="no"
                className="font-display text-[15px] sm:text-base font-bold text-ink tracking-[-0.025em] lg:text-ink-muted lg:hover:text-ink lg:transition-colors"
              >
                {SITE_CONFIG.brandName}
              </span>
            </a>

            <span className="text-outline-variant font-light select-none" aria-hidden="true">
              /
            </span>
            <span className="text-xs sm:text-[13.5px] font-semibold text-ink truncate">
              {title}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <a
              href="/"
              className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full border border-outline-variant bg-surface-lowest text-xs font-semibold text-ink hover:border-ink active:scale-[0.97] transition-[border-color,transform] duration-150 ease-[var(--ease-out)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              <Store className="w-3.5 h-3.5 text-ink-muted" aria-hidden="true" />
              <span>Tienda</span>
              <ArrowUpRight className="w-3.5 h-3.5 text-ink-muted" aria-hidden="true" />
            </a>

            <div
              className="hidden md:inline-flex items-center gap-2 pl-1 pr-3 py-1 rounded-full border border-outline-variant/80 bg-surface"
              title={`Sesión activa: ${user.name} (${user.email})`}
            >
              <span className="w-6.5 h-6.5 rounded-full bg-ink text-on-primary text-[11px] font-bold inline-flex items-center justify-center shrink-0">
                {initial}
              </span>
              <span className="text-xs font-semibold text-ink truncate max-w-[140px]">
                {user.name}
              </span>
            </div>

            <button
              type="button"
              onClick={() => logoutAccount('/acceso')}
              aria-label="Cerrar sesión"
              title="Cerrar sesión"
              className="lg:hidden inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-full border border-outline-variant bg-surface-lowest text-xs font-semibold text-ink-muted hover:text-error hover:border-rose-200 hover:bg-rose-50 active:scale-[0.97] transition-[color,border-color,background-color,transform] duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Salir</span>
            </button>
          </div>
        </header>

        {/* Main Workspace Stage */}
        <main
          id="contenido-principal"
          className="pf-admin-main flex-1 min-w-0 px-4 py-6 sm:px-6 sm:py-7 lg:px-8 lg:py-8 max-w-[1280px] w-full mx-auto"
        >
          <header className="pf-admin-heading mb-6 sm:mb-7 pb-5 border-b border-outline-variant/80 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="flex flex-col gap-1 min-w-0">
              <span className="pf-admin-kicker"><span aria-hidden="true" /> PFSTUDIO / ESPACIO DE GESTIÓN</span>
              <h1 className="font-display text-2xl sm:text-[26px] leading-tight font-bold text-ink tracking-[-0.025em]">
                {title}
              </h1>
              <p className="text-sm text-ink-muted text-pretty max-w-[68ch]">{subtitle}</p>
            </div>
            {headerActions && (
              <div className="flex flex-wrap items-center gap-2 shrink-0">{headerActions}</div>
            )}
          </header>
          {children}
        </main>
      </div>
    </div>
  );
}
