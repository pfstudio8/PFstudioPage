import { useEffect, useState, type SubmitEvent } from 'react';
import {
  CheckCircle2,
  Loader2,
  LockKeyhole,
  Mail,
  Phone,
  Save,
  ShieldCheck,
  User,
} from 'lucide-react';
import {
  evaluatePassword,
  PasswordField,
  PasswordStrengthMeter,
  updateOwnProfileAccount,
  useAuthSession,
} from '@features/auth';
import { isValidPhoneFormat } from '@shared/lib/validation';
import { notifyError, notifySuccess } from '@shared/ui/notifications';
import AccountShell from './AccountShell';

export default function ProfilePageView() {
  const { user } = useAuthSession();

  // Personal info state
  const [name, setName] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [savingInfo, setSavingInfo] = useState(false);
  const [infoError, setInfoError] = useState('');

  // Password change state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState('');

  useEffect(() => {
    if (!user) return;
    setName(user.name);
    setWhatsapp(user.whatsapp || '');
  }, [user]);

  const trimmedName = name.trim();
  const trimmedWhatsapp = whatsapp.trim();
  const hasInfoChanges = Boolean(
    user && (trimmedName !== user.name.trim() || trimmedWhatsapp !== (user.whatsapp || '').trim()),
  );

  const strength = evaluatePassword(newPassword);
  const passwordMismatch = confirmPassword.length > 0 && newPassword !== confirmPassword;

  async function handleSaveInfo(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    if (savingInfo || !user) return;
    setInfoError('');

    if (trimmedName.length < 2) {
      const msg = 'Ingresá tu nombre completo (mínimo 2 caracteres).';
      setInfoError(msg);
      notifyError('Nombre inválido', msg);
      return;
    }

    if (trimmedWhatsapp && !isValidPhoneFormat(trimmedWhatsapp)) {
      const msg = 'Ingresá un número de WhatsApp válido (ej: +54 9 11 4567-8900).';
      setInfoError(msg);
      notifyError('Teléfono inválido', msg);
      return;
    }

    setSavingInfo(true);
    const res = await updateOwnProfileAccount({
      name: trimmedName,
      whatsapp: trimmedWhatsapp,
    });
    setSavingInfo(false);

    if (!res.ok) {
      setInfoError(res.error);
      notifyError('No pudimos guardar los cambios', res.error);
      return;
    }

    notifySuccess('Perfil actualizado', 'Tus datos personales se guardaron correctamente.');
  }

  async function handleChangePassword(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    if (savingPassword || !user) return;
    setPasswordError('');

    if (!currentPassword) {
      const msg = 'Ingresá tu contraseña actual para confirmar el cambio.';
      setPasswordError(msg);
      notifyError('Contraseña actual requerida', msg);
      return;
    }

    if (!strength.isValid) {
      const msg = 'La nueva contraseña debe cumplir todos los requisitos de seguridad.';
      setPasswordError(msg);
      notifyError('Contraseña débil', msg);
      return;
    }

    if (newPassword !== confirmPassword) {
      const msg = 'La confirmación de contraseña no coincide.';
      setPasswordError(msg);
      notifyError('Las contraseñas no coinciden', msg);
      return;
    }

    setSavingPassword(true);
    const res = await updateOwnProfileAccount({
      name: user.name,
      whatsapp: user.whatsapp || '',
      currentPassword,
      newPassword,
      confirmPassword,
    });
    setSavingPassword(false);

    if (!res.ok) {
      setPasswordError(res.error);
      notifyError('No pudimos cambiar la contraseña', res.error);
      return;
    }

    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    notifySuccess(
      'Contraseña actualizada',
      'Tu nueva clave ya está activa y cerramos cualquier otra sesión abierta.',
    );
  }

  return (
    <AccountShell
      activeTab="profile"
      title="Mi perfil"
      subtitle="Revisá y actualizá tus datos de contacto o cambiá tu contraseña de acceso."
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Personal Info Form */}
        <section className="lg:col-span-7 rounded-2xl bg-surface-lowest border border-outline-variant p-5 sm:p-6 flex flex-col gap-5">
          <div className="flex items-start gap-3">
            <span className="w-10 h-10 rounded-xl bg-surface-low border border-outline-variant inline-flex items-center justify-center text-ink shrink-0">
              <User className="w-4.5 h-4.5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-display text-lg font-extrabold text-ink">Datos personales</h2>
              <p className="text-xs text-ink-muted mt-0.5">
                Usamos estos datos para prellenar tus pedidos y coordinar la muestra previa por
                WhatsApp.
              </p>
            </div>
          </div>

          <form onSubmit={handleSaveInfo} noValidate className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="profile-name" className="text-xs font-bold text-ink">
                Nombre y apellido *
              </label>
              <div className="flex items-center h-11 rounded-xl border border-outline-variant bg-surface-low/65 focus-within:bg-surface-lowest focus-within:border-ink transition-colors">
                <span className="pl-3.5 text-ink-muted shrink-0" aria-hidden="true">
                  <User className="w-4 h-4" />
                </span>
                <input
                  id="profile-name"
                  type="text"
                  required
                  autoComplete="name"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    setInfoError('');
                  }}
                  placeholder="Tu nombre completo"
                  className="flex-1 min-w-0 h-full px-3 bg-transparent text-sm text-ink placeholder:text-outline focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="profile-whatsapp" className="text-xs font-bold text-ink">
                WhatsApp / Teléfono
              </label>
              <div className="flex items-center h-11 rounded-xl border border-outline-variant bg-surface-low/65 focus-within:bg-surface-lowest focus-within:border-ink transition-colors">
                <span className="pl-3.5 text-ink-muted shrink-0" aria-hidden="true">
                  <Phone className="w-4 h-4" />
                </span>
                <input
                  id="profile-whatsapp"
                  type="tel"
                  autoComplete="tel"
                  inputMode="tel"
                  value={whatsapp}
                  onChange={(e) => {
                    setWhatsapp(e.target.value);
                    setInfoError('');
                  }}
                  placeholder="+54 9 11 4567-8900"
                  className="flex-1 min-w-0 h-full px-3 bg-transparent text-sm text-ink placeholder:text-outline focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="profile-email" className="text-xs font-bold text-ink">
                Correo electrónico
              </label>
              <div className="flex items-center h-11 rounded-xl border border-outline-variant/80 bg-surface-low/80 px-3.5 gap-2.5">
                <Mail className="w-4 h-4 text-ink-muted shrink-0" aria-hidden="true" />
                <input
                  id="profile-email"
                  type="email"
                  readOnly
                  value={user?.email || ''}
                  className="flex-1 min-w-0 bg-transparent text-sm text-ink-muted cursor-not-allowed focus:outline-none"
                />
                {user?.emailVerificado && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-success-container text-success text-[11px] font-bold shrink-0">
                    <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                    Verificado
                  </span>
                )}
              </div>
              <p className="text-[11px] text-ink-muted">
                El correo es el identificador único de tu cuenta y no se puede modificar desde aquí.
              </p>
            </div>

            {infoError && (
              <div
                role="alert"
                className="px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-error"
              >
                {infoError}
              </div>
            )}

            <div className="pt-1 flex items-center justify-between gap-3 flex-wrap">
              <span className="inline-flex items-center gap-1.5 text-xs text-ink-muted">
                <ShieldCheck className="w-4 h-4 text-success" aria-hidden="true" />
                <span>Cuenta activa ({user?.perfil.nombre})</span>
              </span>

              <button
                type="submit"
                disabled={savingInfo || !hasInfoChanges}
                className="inline-flex items-center justify-center gap-2 h-10 px-5 rounded-full bg-ink text-on-primary text-xs sm:text-sm font-bold hover:bg-ink/90 disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                {savingInfo ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Save className="w-4 h-4" aria-hidden="true" />
                )}
                <span>{savingInfo ? 'Guardando…' : 'Guardar cambios'}</span>
              </button>
            </div>
          </form>
        </section>

        {/* Security / Change Password Card */}
        <section className="lg:col-span-5 rounded-2xl bg-surface-lowest border border-outline-variant p-5 sm:p-6 flex flex-col gap-5">
          <div className="flex items-start gap-3">
            <span className="w-10 h-10 rounded-xl bg-surface-low border border-outline-variant inline-flex items-center justify-center text-primary shrink-0">
              <LockKeyhole className="w-4.5 h-4.5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-display text-lg font-extrabold text-ink">Seguridad y clave</h2>
              <p className="text-xs text-ink-muted mt-0.5">
                Al actualizar tu contraseña cerramos automáticamente otras sesiones activas.
              </p>
            </div>
          </div>

          <form onSubmit={handleChangePassword} noValidate className="flex flex-col gap-3.5">
            <PasswordField
              id="profile-current-password"
              label="Contraseña actual"
              value={currentPassword}
              onChange={(v) => {
                setCurrentPassword(v);
                setPasswordError('');
              }}
              visible={showCurrent}
              onToggleVisible={() => setShowCurrent((p) => !p)}
              placeholder="Ingresá tu clave actual"
              autoComplete="current-password"
            />

            <PasswordField
              id="profile-new-password"
              label="Nueva contraseña"
              value={newPassword}
              onChange={(v) => {
                setNewPassword(v);
                setPasswordError('');
              }}
              visible={showNew}
              onToggleVisible={() => setShowNew((p) => !p)}
              placeholder="Mínimo 8 caracteres"
              autoComplete="new-password"
            />

            <PasswordField
              id="profile-confirm-password"
              label="Repetir nueva contraseña"
              value={confirmPassword}
              onChange={(v) => {
                setConfirmPassword(v);
                setPasswordError('');
              }}
              visible={showConfirm}
              onToggleVisible={() => setShowConfirm((p) => !p)}
              placeholder="Confirmá tu nueva clave"
              autoComplete="new-password"
              hasError={passwordMismatch}
              statusHint={
                passwordMismatch ? (
                  <span className="text-xs font-semibold text-error">
                    Las contraseñas no coinciden
                  </span>
                ) : confirmPassword.length > 0 ? (
                  <span className="text-xs font-semibold text-success">
                    Las contraseñas coinciden
                  </span>
                ) : null
              }
            />

            {newPassword.length > 0 && (
              <PasswordStrengthMeter strength={strength} passwordLength={newPassword.length} />
            )}

            {passwordError && (
              <div
                role="alert"
                className="px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-error"
              >
                {passwordError}
              </div>
            )}

            <button
              type="submit"
              disabled={savingPassword}
              className="mt-1 w-full inline-flex items-center justify-center gap-2 h-10 px-5 rounded-full bg-primary text-on-primary text-xs sm:text-sm font-bold hover:bg-primary-hover disabled:opacity-60 transition-colors cursor-pointer"
            >
              {savingPassword ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <LockKeyhole className="w-4 h-4" aria-hidden="true" />
              )}
              <span>{savingPassword ? 'Actualizando clave…' : 'Actualizar contraseña'}</span>
            </button>
          </form>
        </section>
      </div>
    </AccountShell>
  );
}
