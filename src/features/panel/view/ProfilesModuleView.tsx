import { useCallback, useEffect, useState, type SubmitEvent } from 'react';
import {
  Check,
  Loader2,
  Lock,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { refreshSessionFromServer } from '@features/auth';
import { ApiError, apiFetch } from '@shared/lib/api';
import { isValidCodeFormat } from '@shared/lib/validation';
import { notifyError, notifySuccess, requestConfirm } from '@shared/ui/notifications';
import PanelShell from './PanelShell';

interface SystemModule {
  id: number;
  codigo: string;
  nombre: string;
  descripcion: string;
  ruta: string;
}

interface ProfileRow {
  id: number;
  codigo: string;
  nombre: string;
  descripcion: string;
  esSistema: boolean;
  activo: boolean;
  usuariosActivos: number;
  moduloIds: number[];
}

export default function ProfilesModuleView() {
  const [profiles, setProfiles] = useState<ProfileRow[]>([]);
  const [modules, setModules] = useState<SystemModule[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingModulesId, setSavingModulesId] = useState<number | null>(null);
  const [draftModules, setDraftModules] = useState<Record<number, number[]>>({});

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingProfile, setEditingProfile] = useState<ProfileRow | null>(null);
  const [formCodigo, setFormCodigo] = useState('');
  const [formNombre, setFormNombre] = useState('');
  const [formDescripcion, setFormDescripcion] = useState('');
  const [formModuloIds, setFormModuloIds] = useState<number[]>([]);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [pRes, mRes] = await Promise.all([
        apiFetch<{ profiles: ProfileRow[] }>('/api/profiles'),
        apiFetch<{ modules: SystemModule[] }>('/api/modules'),
      ]);
      setProfiles(pRes.profiles);
      setModules(mRes.modules);
      const nextDraft: Record<number, number[]> = {};
      for (const p of pRes.profiles) {
        nextDraft[p.id] = [...p.moduloIds];
      }
      setDraftModules(nextDraft);
    } catch (err) {
      notifyError(
        'Error al cargar perfiles',
        err instanceof ApiError ? err.message : 'Error de conexión.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  function openCreate() {
    setEditingProfile(null);
    setFormCodigo('');
    setFormNombre('');
    setFormDescripcion('');
    const dashboardMod = modules.find((m) => m.codigo === 'dashboard');
    setFormModuloIds(dashboardMod ? [dashboardMod.id] : []);
    setFormError('');
    setModalOpen(true);
  }

  function openEdit(p: ProfileRow) {
    setEditingProfile(p);
    setFormCodigo(p.codigo);
    setFormNombre(p.nombre);
    setFormDescripcion(p.descripcion);
    setFormModuloIds([...p.moduloIds]);
    setFormError('');
    setModalOpen(true);
  }

  function toggleDraftModule(profileId: number, modId: number) {
    setDraftModules((prev) => {
      const current = prev[profileId] || [];
      const next = current.includes(modId)
        ? current.filter((id) => id !== modId)
        : [...current, modId];
      return { ...prev, [profileId]: next };
    });
  }

  async function saveProfileModules(p: ProfileRow) {
    setSavingModulesId(p.id);
    try {
      await apiFetch(`/api/profiles/${p.id}/modules`, {
        method: 'PUT',
        json: { moduloIds: draftModules[p.id] || [] },
      });
      notifySuccess(
        'Módulos actualizados',
        `Se guardaron los permisos de rutas para "${p.nombre}".`,
      );
      await Promise.all([loadData(), refreshSessionFromServer()]);
    } catch (err) {
      notifyError(
        'No se pudieron guardar los módulos',
        err instanceof ApiError ? err.message : 'Error inesperado.',
      );
      await loadData();
    } finally {
      setSavingModulesId(null);
    }
  }

  async function handleSaveProfile(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    const failValidation = (msg: string) => {
      setFormError(msg);
      notifyError('Revisá los datos del perfil', msg);
    };

    if (!editingProfile && !isValidCodeFormat(formCodigo)) {
      failValidation('El código solo admite minúsculas, números, guiones y guion bajo (mín. 2).');
      return;
    }
    if (formNombre.trim().length < 2) {
      failValidation('El nombre del perfil es obligatorio (mínimo 2 caracteres).');
      return;
    }

    setSaving(true);
    setFormError('');
    try {
      if (editingProfile) {
        await apiFetch(`/api/profiles/${editingProfile.id}`, {
          method: 'PUT',
          json: {
            nombre: formNombre,
            descripcion: formDescripcion,
            moduloIds: formModuloIds,
          },
        });
        notifySuccess('Perfil actualizado', `"${formNombre}" fue modificado correctamente.`);
      } else {
        await apiFetch('/api/profiles', {
          method: 'POST',
          json: {
            codigo: formCodigo.trim().toLowerCase(),
            nombre: formNombre,
            descripcion: formDescripcion,
            moduloIds: formModuloIds,
          },
        });
        notifySuccess('Perfil creado', `"${formNombre}" fue agregado al sistema.`);
      }
      setModalOpen(false);
      await Promise.all([loadData(), refreshSessionFromServer()]);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'No pudimos guardar el perfil.';
      setFormError(msg);
      notifyError('Error al guardar perfil', msg);
    } finally {
      setSaving(false);
    }
  }

  async function handleSoftDelete(p: ProfileRow) {
    const { confirmed } = await requestConfirm({
      title: 'Dar de baja perfil',
      message: `¿Querés dar de baja lógica el perfil "${p.nombre}"? Solo es posible si no tiene usuarios activos asignados.`,
      confirmLabel: 'Dar de baja',
      tone: 'danger',
    });
    if (!confirmed) return;

    try {
      await apiFetch(`/api/profiles/${p.id}`, { method: 'DELETE' });
      notifySuccess('Perfil dado de baja', `"${p.nombre}" fue desactivado.`);
      await loadData();
    } catch (err) {
      notifyError(
        'No pudimos dar de baja el perfil',
        err instanceof ApiError ? err.message : 'Error inesperado.',
      );
    }
  }

  async function handleRestore(p: ProfileRow) {
    try {
      await apiFetch(`/api/profiles/${p.id}/restore`, { method: 'POST' });
      notifySuccess('Perfil reactivado', `"${p.nombre}" volvió a estar disponible.`);
      await loadData();
    } catch (err) {
      notifyError(
        'Error al reactivar',
        err instanceof ApiError ? err.message : 'Error inesperado.',
      );
    }
  }

  return (
    <PanelShell
      requiredModule="perfiles"
      title="ABM de Perfiles y Asignación de Módulos"
      subtitle="Administrá los roles del sistema y definí exactamente a qué módulos y rutas puede acceder cada perfil."
    >
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-ink-muted">
            Módulos establecidos en el sistema:{' '}
            <strong className="text-ink">{modules.length}</strong>
          </p>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 h-10 px-5 rounded-full bg-primary text-on-primary text-sm font-bold hover:bg-primary-hover transition-colors shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Nuevo perfil</span>
          </button>
        </div>

        {loading ? (
          <div className="py-16 flex items-center justify-center gap-2 text-ink-muted">
            <Loader2 className="w-5 h-5 animate-spin text-primary" />
            <span className="text-sm font-semibold">Cargando perfiles y módulos...</span>
          </div>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
            {profiles.map((p) => {
              const selected = draftModules[p.id] || [];
              const changed =
                selected.length !== p.moduloIds.length ||
                selected.some((id) => !p.moduloIds.includes(id));

              return (
                <article
                  key={p.id}
                  className={`rounded-2xl bg-surface-lowest border border-outline-variant p-5 flex flex-col gap-4 ${
                    !p.activo ? 'opacity-70' : ''
                  }`}
                >
                  <header className="flex items-start justify-between gap-3">
                    <div className="flex flex-col gap-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <ShieldCheck className="w-4 h-4 text-primary shrink-0" />
                        <h2 className="font-display text-lg font-extrabold text-ink">{p.nombre}</h2>
                        <span className="px-2 py-0.5 rounded-md bg-surface-low font-mono text-[11px] text-ink-muted">
                          {p.codigo}
                        </span>
                        {p.esSistema && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary-container text-primary text-[10px] font-bold">
                            <Lock className="w-3 h-3" />
                            Sistema
                          </span>
                        )}
                        {!p.activo && (
                          <span className="px-2 py-0.5 rounded-full bg-red-100 text-error text-[10px] font-bold">
                            Baja lógica
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-ink-muted">{p.descripcion || 'Sin descripción'}</p>
                      <p className="text-[11px] font-semibold text-ink-muted">
                        Usuarios activos asignados: <strong className="text-ink">{p.usuariosActivos}</strong>
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEdit(p)}
                        title="Editar datos del perfil"
                        className="w-8 h-8 rounded-full border border-outline-variant inline-flex items-center justify-center text-ink hover:bg-surface-container cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      {p.activo ? (
                        !p.esSistema && (
                          <button
                            type="button"
                            onClick={() => handleSoftDelete(p)}
                            title="Dar de baja"
                            className="w-8 h-8 rounded-full border border-error/30 bg-red-50 inline-flex items-center justify-center text-error hover:bg-red-100 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleRestore(p)}
                          title="Reactivar perfil"
                          className="px-2.5 h-8 rounded-full bg-primary text-on-primary text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Activar</span>
                        </button>
                      )}
                    </div>
                  </header>

                  {/* Module assignment checkboxes */}
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                        Módulos asignados ({selected.length}/{modules.length})
                      </span>
                      {changed && (
                        <button
                          type="button"
                          disabled={savingModulesId === p.id}
                          onClick={() => saveProfileModules(p)}
                          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary text-on-primary text-xs font-bold hover:bg-primary-hover disabled:opacity-60 cursor-pointer"
                        >
                          {savingModulesId === p.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Save className="w-3.5 h-3.5" />
                          )}
                          <span>Guardar módulos</span>
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {modules.map((m) => {
                        const checked = selected.includes(m.id);
                        return (
                          <label
                            key={m.id}
                            className={`flex items-start gap-2.5 p-2.5 rounded-xl border text-xs transition-colors cursor-pointer select-none ${
                              checked
                                ? 'bg-primary-container/45 border-primary/40 text-ink'
                                : 'bg-surface-low/50 border-outline-variant/70 text-ink-muted hover:border-outline'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={!p.activo}
                              onChange={() => toggleDraftModule(p.id, m.id)}
                              className="mt-0.5 accent-primary"
                            />
                            <div className="min-w-0">
                              <div className="font-bold text-ink flex items-center gap-1">
                                <span>{m.nombre}</span>
                                {checked && <Check className="w-3 h-3 text-primary shrink-0" />}
                              </div>
                              <div className="text-[11px] text-ink-muted font-mono">{m.ruta}</div>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Create / Edit Profile Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-ink/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setModalOpen(false);
          }}
        >
          <div className="w-full max-w-lg rounded-3xl bg-surface-lowest border border-outline-variant shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="h-1 w-full cmyk-bar" />
            <div className="px-6 py-4 border-b border-outline-variant flex items-center justify-between">
              <h2 className="font-display text-lg font-extrabold text-ink">
                {editingProfile ? `Editar perfil: ${editingProfile.nombre}` : 'Nuevo perfil'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="w-8 h-8 rounded-full inline-flex items-center justify-center text-ink-muted hover:bg-surface-container cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleSaveProfile}
              noValidate
              className="p-6 overflow-y-auto flex flex-col gap-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="flex flex-col gap-1">
                  <label className="text-xs font-bold text-ink">Código único *</label>
                  <input
                    type="text"
                    required
                    disabled={Boolean(editingProfile)}
                    value={formCodigo}
                    onChange={(e) => setFormCodigo(e.target.value)}
                    placeholder="ej: vendedor"
                    className="h-10 px-3 rounded-xl border border-outline-variant bg-surface-low/65 text-sm font-mono text-ink disabled:opacity-60 focus:bg-surface-lowest focus:border-primary focus:outline-none"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-xs font-bold text-ink">Nombre del perfil *</label>
                  <input
                    type="text"
                    required
                    value={formNombre}
                    onChange={(e) => setFormNombre(e.target.value)}
                    placeholder="ej: Vendedor Mayorista"
                    className="h-10 px-3 rounded-xl border border-outline-variant bg-surface-low/65 text-sm text-ink focus:bg-surface-lowest focus:border-primary focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-xs font-bold text-ink">Descripción</label>
                <input
                  type="text"
                  value={formDescripcion}
                  onChange={(e) => setFormDescripcion(e.target.value)}
                  placeholder="Responsabilidades de este perfil..."
                  className="h-10 px-3 rounded-xl border border-outline-variant bg-surface-low/65 text-sm text-ink focus:bg-surface-lowest focus:border-primary focus:outline-none"
                />
              </div>

              <div className="flex flex-col gap-2">
                <label className="text-xs font-bold text-ink">Módulos habilitados</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {modules.map((m) => {
                    const checked = formModuloIds.includes(m.id);
                    return (
                      <label
                        key={m.id}
                        className="flex items-center gap-2 p-2.5 rounded-xl border border-outline-variant bg-surface-low/50 text-xs font-semibold text-ink cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setFormModuloIds((prev) =>
                              prev.includes(m.id)
                                ? prev.filter((id) => id !== m.id)
                                : [...prev, m.id],
                            )
                          }
                          className="accent-primary"
                        />
                        <span>{m.nombre}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {formError && (
                <div
                  role="alert"
                  className="px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-error"
                >
                  {formError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2.5 rounded-full border border-outline-variant text-sm font-bold text-ink hover:bg-surface-container cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-primary text-on-primary text-sm font-bold hover:bg-primary-hover disabled:opacity-60 cursor-pointer"
                >
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  <span>Guardar perfil</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </PanelShell>
  );
}
