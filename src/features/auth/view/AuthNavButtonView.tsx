import { useEffect, useRef, useState } from 'react';
import { ChevronDown, LayoutDashboard, LogOut, ShoppingBag, User } from 'lucide-react';
import { useAuthSession } from '../controller/auth.controller';
import { getDefaultAuthorizedRoute } from '../model/auth.model';

export default function AuthNavButtonView({ compact = false }: { compact?: boolean } = {}) {
  const { user, hydrated, logoutAccount } = useAuthSession();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuWrapperRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (menuWrapperRef.current && !menuWrapperRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
        triggerRef.current?.focus({ preventScroll: true });
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  if (hydrated && user) {
    const trimmedName = user.name.trim();
    const initial = (trimmedName.charAt(0) || 'U').toUpperCase();
    const firstName = trimmedName.split(/\s+/)[0] || 'Cuenta';
    const isAdminPanelUser = user.perfil.codigo === 'admin' && user.modulos.length > 0;
    const panelHref = getDefaultAuthorizedRoute(user);

    return (
      <div className="inline-flex items-center gap-1.5 min-w-0">
        {isAdminPanelUser && !compact && (
          <a
            href={panelHref}
            className="hidden xl:inline-flex items-center justify-center gap-1.5 h-10 px-3 sm:px-3.5 rounded-full border border-outline-variant bg-surface-lowest text-ink font-semibold text-xs sm:text-[13px] whitespace-nowrap shrink-0 hover:border-ink active:scale-[0.97] transition-[border-color,transform] duration-150 ease-[var(--ease-out)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            title="Ir al panel de administración"
          >
            <LayoutDashboard className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
            <span>Panel</span>
          </a>
        )}

        <div ref={menuWrapperRef} className="relative min-w-0">
          <button
            ref={triggerRef}
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            aria-controls="header-account-menu"
            aria-label="Mi cuenta"
            data-account-trigger
            data-compact={compact || undefined}
            title={isAdminPanelUser ? `${user.name} (Administrador)` : `${user.name} — Mi cuenta`}
            className={`inline-flex items-center gap-1.5 h-10 min-w-0 px-1.5 sm:pr-3 rounded-full border bg-surface-lowest active:scale-[0.97] transition-[border-color,background-color,transform] duration-150 ease-[var(--ease-out)] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
              menuOpen ? 'border-ink bg-surface-low/60' : 'border-outline-variant hover:border-ink'
            }`}
          >
            {compact ? <User size={22} strokeWidth={1.85} aria-hidden="true" /> : <>
            <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-ink text-on-primary text-[11px] font-bold shrink-0">
              {initial}
            </span>
            <span className="hidden min-[1280px]:inline text-xs font-semibold text-ink truncate max-w-[78px] sm:max-w-[96px]">
              {firstName}
            </span>
            <ChevronDown
              className={`hidden sm:block w-3.5 h-3.5 text-ink-muted shrink-0 transition-transform duration-200 ${
                menuOpen ? 'rotate-180 text-ink' : ''
              }`}
              aria-hidden="true"
            />
            </>}
          </button>

          <div
            id="header-account-menu"
            role="menu"
            aria-label="Menú de cuenta"
            aria-hidden={!menuOpen || undefined}
            inert={!menuOpen || undefined}
            className={`absolute ${compact ? "right-0" : "-right-18 sm:right-0"} mt-2 w-60 rounded-xl border border-outline-variant bg-surface-lowest shadow-xl shadow-ink/10 overflow-hidden z-40 origin-top-right transition-[opacity,transform] ease-[var(--ease-out)] motion-reduce:transition-opacity ${
              menuOpen
                ? 'opacity-100 scale-100 translate-y-0 duration-180 pointer-events-auto'
                : 'opacity-0 scale-95 -translate-y-1 duration-120 pointer-events-none'
            }`}
          >
            <div className="px-3.5 py-3 border-b border-outline-variant bg-surface-low/60">
              <p className="text-xs font-bold text-ink truncate">{user.name}</p>
              <p className="text-[11px] text-ink-muted truncate">{user.email}</p>
            </div>

            <div className="p-1.5 flex flex-col gap-0.5">
              {isAdminPanelUser && (
                <a href={panelHref} role="menuitem" className={`${compact ? "flex" : "xl:hidden flex"} gap-3 p-3 text-sm font-bold text-ink hover:bg-surface-low`}>
                  <LayoutDashboard size={18} aria-hidden="true" /> Panel de administración
                </a>
              )}
              <a
                href="/mi-perfil"
                role="menuitem"
                onClick={() => setMenuOpen(false)}
                className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left hover:bg-surface-low transition-colors focus-visible:outline-2 focus-visible:outline-ink"
              >
                <span className="w-7 h-7 rounded-md bg-surface-low border border-outline-variant/70 inline-flex items-center justify-center text-ink shrink-0">
                  <User className="w-3.5 h-3.5" aria-hidden="true" />
                </span>
                <span className="flex flex-col min-w-0">
                  <span className="text-xs font-bold text-ink leading-tight">Mi perfil</span>
                  <span className="text-[11px] text-ink-muted leading-tight truncate">
                    Editar tus datos y clave
                  </span>
                </span>
              </a>

              <a
                href="/mis-pedidos"
                role="menuitem"
                onClick={() => setMenuOpen(false)}
                className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left hover:bg-surface-low transition-colors focus-visible:outline-2 focus-visible:outline-ink"
              >
                <span className="w-7 h-7 rounded-md bg-surface-low border border-outline-variant/70 inline-flex items-center justify-center text-primary shrink-0">
                  <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
                </span>
                <span className="flex flex-col min-w-0">
                  <span className="text-xs font-bold text-ink leading-tight">Mis pedidos</span>
                  <span className="text-[11px] text-ink-muted leading-tight truncate">
                    Estado e historial de compras
                  </span>
                </span>
              </a>
            </div>

            <div className="p-1.5 border-t border-outline-variant">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  logoutAccount();
                }}
                className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-semibold text-error hover:bg-red-50 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-ink"
              >
                <LogOut className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Cerrar sesión</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <a
      href="/acceso"
      aria-label="Ingresar"
      data-account-trigger
      data-compact={compact || undefined}
      className="grid size-10 place-items-center rounded-full hover:text-primary hover:bg-surface-low active:scale-95 transition-[background-color,color,transform] duration-150 ease-[var(--ease-out)]"
    >
      <User size={23} strokeWidth={1.85} aria-hidden="true" />
    </a>
  );
}
