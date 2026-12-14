import { LayoutDashboard, LogOut, User } from 'lucide-react';
import { useAuthSession } from '../controller/auth.controller';
import { getDefaultAuthorizedRoute } from '../model/auth.model';

export default function AuthNavButtonView() {
  const { user, hydrated, logoutAccount } = useAuthSession();

  if (hydrated && user) {
    const trimmedName = user.name.trim();
    const initial = (trimmedName.charAt(0) || 'U').toUpperCase();
    const firstName = trimmedName.split(/\s+/)[0] || 'Cuenta';
    const isAdminPanelUser = user.perfil.codigo === 'admin' && user.modulos.length > 0;
    const panelHref = getDefaultAuthorizedRoute(user);

    if (isAdminPanelUser) {
      return (
        <div className="inline-flex items-center gap-1.5 min-w-0">
          <a
            href={panelHref}
            className="inline-flex items-center justify-center gap-1.5 h-[38px] px-2.5 sm:px-3 rounded-sm border border-outline-variant bg-surface-lowest text-ink font-medium text-xs sm:text-[13px] whitespace-nowrap shrink-0 hover:border-ink transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            title="Ir al panel de administración"
          >
            <LayoutDashboard className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
            <span>Panel</span>
          </a>

          <div className="inline-flex items-center h-[38px] min-w-0 rounded-sm border border-outline-variant bg-surface-lowest p-0.5">
            <span
              className="inline-flex items-center gap-1.5 h-full min-w-0 pl-1 pr-1.5 xl:pr-2"
              title={`${user.name} (Administrador)`}
            >
              <span className="inline-flex items-center justify-center w-[26px] h-[26px] rounded-xs bg-ink text-on-primary text-[11px] font-bold shrink-0">
                {initial}
              </span>
              <span className="hidden xl:inline text-xs font-semibold text-ink truncate max-w-[92px]">
                {firstName}
              </span>
            </span>
            <span className="w-px h-4 bg-outline-variant mx-0.5 shrink-0" aria-hidden="true" />
            <button
              type="button"
              onClick={() => logoutAccount()}
              aria-label="Cerrar sesión"
              title="Cerrar sesión"
              className="inline-flex items-center justify-center w-[30px] h-[30px] rounded-xs text-ink-muted hover:text-error hover:bg-surface-low transition-colors cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      );
    }

    return (
      <div className="inline-flex items-center h-[38px] min-w-0 rounded-sm border border-outline-variant bg-surface-lowest p-0.5">
        <a
          href="/"
          className="inline-flex items-center gap-1.5 h-full min-w-0 pl-1 pr-2 rounded-xs hover:bg-surface-low transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          title={user.name}
        >
          <span className="inline-flex items-center justify-center w-[26px] h-[26px] rounded-xs bg-ink text-on-primary text-[11px] font-bold shrink-0">
            {initial}
          </span>
          <span className="hidden min-[380px]:inline text-xs font-semibold text-ink truncate max-w-[74px] sm:max-w-[92px]">
            {firstName}
          </span>
        </a>
        <span className="w-px h-4 bg-outline-variant mx-0.5 shrink-0" aria-hidden="true" />
        <button
          type="button"
          onClick={() => logoutAccount()}
          aria-label="Cerrar sesión"
          title="Cerrar sesión"
          className="inline-flex items-center justify-center w-[30px] h-[30px] rounded-xs text-ink-muted hover:text-error hover:bg-surface-low transition-colors cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>
    );
  }

  return (
    <a
      href="/acceso"
      className="inline-flex items-center justify-center gap-1.5 h-[38px] px-2.5 sm:px-3.5 rounded-sm border border-outline-variant bg-surface-lowest text-ink font-medium text-xs sm:text-[13px] whitespace-nowrap shrink-0 hover:border-ink transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
    >
      <User className="w-3.5 h-3.5 text-ink-muted shrink-0" aria-hidden="true" />
      <span>Ingresar</span>
    </a>
  );
}
