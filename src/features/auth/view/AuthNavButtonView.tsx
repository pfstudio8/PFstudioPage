import { LayoutDashboard, LogOut, User } from 'lucide-react';
import { useAuthSession } from '../controller/auth.controller';
import { getDefaultAuthorizedRoute } from '../model/auth.model';

export default function AuthNavButtonView() {
  const { user, hydrated, logoutAccount } = useAuthSession();

  if (hydrated && user) {
    const initial = (user.name.trim().charAt(0) || 'U').toUpperCase();
    const hasPanelModules = user.modulos.length > 0;
    const panelHref = getDefaultAuthorizedRoute(user);

    return (
      <div className="inline-flex items-center gap-0.5 sm:gap-1 min-w-0 max-w-[126px] min-[400px]:max-w-[156px] sm:max-w-none rounded-full border border-outline-variant bg-surface-lowest p-0.5 sm:p-1 shadow-xs">
        <a
          href={panelHref}
          className="inline-flex items-center gap-1.5 sm:gap-2 min-w-0 pl-1 pr-1.5 sm:pl-1.5 sm:pr-2.5 py-0.5 sm:py-1 rounded-full hover:bg-surface-low transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          title={
            hasPanelModules
              ? `Conectado como ${user.name} (${user.perfil.nombre}) · Ir al panel`
              : `Conectado como ${user.name} (${user.perfil.nombre})`
          }
        >
          <span className="inline-flex items-center justify-center w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-primary-container text-on-primary-container text-[11px] sm:text-xs font-extrabold shrink-0">
            {initial}
          </span>
          <div className="flex flex-col leading-tight text-left min-w-0 max-w-[56px] min-[400px]:max-w-[84px] sm:max-w-[165px]">
            <span className="text-[11px] sm:text-sm font-bold text-ink truncate">{user.name}</span>
            <span className="hidden sm:inline text-[10px] font-semibold text-primary truncate">
              {user.perfil.nombre}
            </span>
          </div>
          {hasPanelModules && (
            <LayoutDashboard
              className="hidden md:inline w-3.5 h-3.5 text-ink-muted shrink-0"
              aria-hidden="true"
            />
          )}
        </a>
        <button
          type="button"
          onClick={() => logoutAccount()}
          aria-label="Cerrar sesión"
          title="Cerrar sesión"
          className="inline-flex items-center justify-center w-7 h-7 sm:w-8 sm:h-8 rounded-full text-ink-muted hover:text-error hover:bg-surface-container transition-colors cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>
    );
  }

  return (
    <a
      href="/acceso"
      className="inline-flex items-center justify-center gap-1.5 sm:gap-2 min-h-[38px] sm:min-h-[42px] px-2.5 sm:px-4 rounded-full border border-outline-variant bg-surface-lowest text-ink font-bold text-xs sm:text-sm whitespace-nowrap shrink-0 shadow-xs hover:bg-surface-container transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    >
      <User className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-ink-muted shrink-0" aria-hidden="true" />
      <span>Ingresar</span>
    </a>
  );
}
