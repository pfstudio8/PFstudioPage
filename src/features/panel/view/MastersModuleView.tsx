import { useCallback, useEffect, useState, type SubmitEvent } from 'react';
import {
  CreditCard,
  FolderTree,
  ListChecks,
  Loader2,
  Package,
  Pencil,
  Percent,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { ApiError, apiFetch } from '@shared/lib/api';
import { applyDiscount, formatARS } from '@shared/lib/format';
import { isValidCodeFormat, isValidHexColor } from '@shared/lib/validation';
import { notifyError, notifySuccess, requestConfirm } from '@shared/ui/notifications';
import PanelShell from './PanelShell';

type MasterTab = 'categories' | 'products' | 'payment-methods' | 'order-statuses';

interface CategoryRow {
  id: number;
  codigo: string;
  nombre: string;
  descripcion: string;
  activo: boolean;
  productosCount: number;
}

interface VariantRow {
  id?: number;
  codigo: string;
  label: string;
  extraPrice: number;
  stock: number;
}

interface ProductRow {
  id: number;
  codigo: string;
  nombre: string;
  categoriaId: number;
  categoriaNombre: string;
  detalle: string;
  spec: string;
  precioBase: number;
  descuentoPct: number;
  badge: string | null;
  activo: boolean;
  variantes: VariantRow[];
}

interface PaymentMethodRow {
  id: number;
  codigo: string;
  nombre: string;
  descripcion: string;
  descuentoPct: number;
  activo: boolean;
}

interface OrderStatusRow {
  id: number;
  codigo: string;
  nombre: string;
  color: string;
  orden: number;
  esFinal: boolean;
  activo: boolean;
}

export default function MastersModuleView() {
  const [tab, setTab] = useState<MasterTab>('categories');
  const [loading, setLoading] = useState(true);

  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethodRow[]>([]);
  const [orderStatuses, setOrderStatuses] = useState<OrderStatusRow[]>([]);

  // Shared modal state
  const [modalKind, setModalKind] = useState<MasterTab | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  // Form fields
  const [codigo, setCodigo] = useState('');
  const [nombre, setNombre] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [categoriaId, setCategoriaId] = useState<number | ''>('');
  const [precioBase, setPrecioBase] = useState('0');
  const [enDescuento, setEnDescuento] = useState(false);
  const [productoDescuentoPct, setProductoDescuentoPct] = useState('15');
  const [spec, setSpec] = useState('');
  const [badge, setBadge] = useState('');
  const [variantes, setVariantes] = useState<VariantRow[]>([]);
  const [descuentoPct, setDescuentoPct] = useState('0');
  const [color, setColor] = useState('#0284C7');
  const [orden, setOrden] = useState('10');
  const [esFinal, setEsFinal] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [cRes, pRes, pmRes, osRes] = await Promise.all([
        apiFetch<{ categories: CategoryRow[] }>('/api/masters/categories'),
        apiFetch<{ products: ProductRow[] }>('/api/masters/products'),
        apiFetch<{ paymentMethods: PaymentMethodRow[] }>('/api/masters/payment-methods'),
        apiFetch<{ orderStatuses: OrderStatusRow[] }>('/api/masters/order-statuses'),
      ]);
      setCategories(cRes.categories);
      setProducts(pRes.products);
      setPaymentMethods(pmRes.paymentMethods);
      setOrderStatuses(osRes.orderStatuses);
    } catch (err) {
      notifyError(
        'Error al cargar tablas maestras',
        err instanceof ApiError ? err.message : 'Error de red.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (!modalKind) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setModalKind(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalKind]);

  function openNewModal(kind: MasterTab) {
    setModalKind(kind);
    setEditingId(null);
    setFormError('');
    setCodigo('');
    setNombre('');
    setDescripcion('');
    setCategoriaId(categories.find((c) => c.activo)?.id ?? '');
    setPrecioBase('8500');
    setEnDescuento(false);
    setProductoDescuentoPct('15');
    setSpec('');
    setBadge('');
    setVariantes([{ codigo: 'estandar', label: 'Estándar', extraPrice: 0, stock: 25 }]);
    setDescuentoPct('0');
    setColor('#0284C7');
    setOrden('10');
    setEsFinal(false);
  }

  function openEditCategory(c: CategoryRow) {
    setModalKind('categories');
    setEditingId(c.id);
    setCodigo(c.codigo);
    setNombre(c.nombre);
    setDescripcion(c.descripcion);
    setFormError('');
  }

  function openEditProduct(p: ProductRow) {
    setModalKind('products');
    setEditingId(p.id);
    setCodigo(p.codigo);
    setNombre(p.nombre);
    setDescripcion(p.detalle);
    setCategoriaId(p.categoriaId);
    setPrecioBase(String(p.precioBase));
    const hasDiscount = Number(p.descuentoPct || 0) > 0;
    setEnDescuento(hasDiscount);
    setProductoDescuentoPct(hasDiscount ? String(p.descuentoPct) : '15');
    setSpec(p.spec);
    setBadge(p.badge || '');
    setVariantes(p.variantes.map((v) => ({ ...v })));
    setFormError('');
  }

  function openEditPaymentMethod(pm: PaymentMethodRow) {
    setModalKind('payment-methods');
    setEditingId(pm.id);
    setCodigo(pm.codigo);
    setNombre(pm.nombre);
    setDescripcion(pm.descripcion);
    setDescuentoPct(String(pm.descuentoPct));
    setFormError('');
  }

  function openEditOrderStatus(st: OrderStatusRow) {
    setModalKind('order-statuses');
    setEditingId(st.id);
    setCodigo(st.codigo);
    setNombre(st.nombre);
    setColor(st.color);
    setOrden(String(st.orden));
    setEsFinal(st.esFinal);
    setFormError('');
  }

  async function handleSubmit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!modalKind) return;

    const failValidation = (msg: string) => {
      setFormError(msg);
      notifyError('Revisá el formulario', msg);
    };

    if (!editingId && !isValidCodeFormat(codigo)) {
      failValidation('El código solo admite minúsculas, números, guiones y guion bajo (mín. 2).');
      return;
    }
    if (nombre.trim().length < 2) {
      failValidation('El nombre es obligatorio (mínimo 2 caracteres).');
      return;
    }

    let endpoint = `/api/masters/${modalKind}`;
    if (editingId) endpoint += `/${editingId}`;
    let body: Record<string, unknown> = {};

    if (modalKind === 'categories') {
      body = { codigo: codigo.trim().toLowerCase(), nombre, descripcion };
    } else if (modalKind === 'products') {
      const parsedPrice = Number(precioBase);
      if (!categoriaId) {
        failValidation('Seleccioná una categoría.');
        return;
      }
      if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
        failValidation('El precio base debe ser un número mayor o igual a 0.');
        return;
      }
      const parsedProductDiscount = enDescuento ? Number(productoDescuentoPct) : 0;
      if (
        enDescuento &&
        (!Number.isFinite(parsedProductDiscount) ||
          parsedProductDiscount < 1 ||
          parsedProductDiscount > 99)
      ) {
        failValidation('El porcentaje de descuento del producto debe estar entre 1 y 99.');
        return;
      }
      if (variantes.length === 0) {
        failValidation('Agregá al menos una variante con stock.');
        return;
      }
      const seenVarCodes = new Set<string>();
      for (const v of variantes) {
        const cleanCode = v.codigo.trim().toLowerCase();
        if (!v.id && !isValidCodeFormat(cleanCode)) {
          failValidation(
            `El código de variante "${v.codigo || '(vacío)'}" solo admite minúsculas, números, guiones y guion bajo (mín. 2).`,
          );
          return;
        }
        if (seenVarCodes.has(cleanCode)) {
          failValidation(`Código de variante duplicado: "${cleanCode}".`);
          return;
        }
        seenVarCodes.add(cleanCode);
        if (!v.label.trim()) {
          failValidation('Cada variante debe tener un nombre válido.');
          return;
        }
        const extra = Number(v.extraPrice);
        if (!Number.isFinite(extra) || extra < 0) {
          failValidation(`El recargo de la variante "${v.label}" debe ser un número mayor o igual a 0.`);
          return;
        }
        const stk = Number(v.stock);
        if (!Number.isInteger(stk) || stk < 0) {
          failValidation(`El stock de la variante "${v.label}" debe ser un número entero mayor o igual a 0.`);
          return;
        }
      }
      body = {
        codigo: codigo.trim().toLowerCase(),
        nombre,
        categoriaId: Number(categoriaId),
        precioBase: parsedPrice,
        descuentoPct: parsedProductDiscount,
        detalle: descripcion,
        spec,
        badge: badge || null,
        variantes: variantes.map((v) => ({
          id: v.id,
          codigo: v.codigo.trim().toLowerCase(),
          label: v.label.trim(),
          extraPrice: Number(v.extraPrice),
          stock: Number(v.stock),
        })),
      };
    } else if (modalKind === 'payment-methods') {
      const pct = Number(descuentoPct);
      if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
        failValidation('El porcentaje de descuento debe estar entre 0 y 100.');
        return;
      }
      body = { codigo: codigo.trim().toLowerCase(), nombre, descripcion, descuentoPct: pct };
    } else if (modalKind === 'order-statuses') {
      if (!isValidHexColor(color)) {
        failValidation('El color debe tener formato hexadecimal #RRGGBB.');
        return;
      }
      const ord = Number(orden);
      if (!Number.isInteger(ord) || ord < 0 || ord > 999) {
        failValidation('El orden debe ser un entero entre 0 y 999.');
        return;
      }
      body = {
        codigo: codigo.trim().toLowerCase(),
        nombre,
        color,
        orden: ord,
        esFinal,
      };
    }

    setSaving(true);
    setFormError('');
    try {
      await apiFetch(endpoint, {
        method: editingId ? 'PUT' : 'POST',
        json: body,
      });
      notifySuccess(
        editingId ? 'Registro actualizado' : 'Registro creado',
        `"${nombre}" se guardó correctamente en la tabla maestra.`,
      );
      setModalKind(null);
      await loadAll();
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'No pudimos guardar el registro.';
      setFormError(msg);
      notifyError('Error en tabla maestra', msg);
    } finally {
      setSaving(false);
    }
  }

  async function handleToggle(kind: MasterTab, id: number, label: string, currentlyActive: boolean) {
    if (currentlyActive) {
      const { confirmed } = await requestConfirm({
        title: 'Dar de baja registro maestro',
        message: `¿Querés dar de baja lógica "${label}"? Podrás reactivarlo cuando lo necesites.`,
        confirmLabel: 'Dar de baja',
        tone: 'danger',
      });
      if (!confirmed) return;
    }

    try {
      if (currentlyActive) {
        await apiFetch(`/api/masters/${kind}/${id}`, { method: 'DELETE' });
        notifySuccess('Registro dado de baja', `"${label}" fue desactivado.`);
      } else {
        await apiFetch(`/api/masters/${kind}/${id}/restore`, { method: 'POST' });
        notifySuccess('Registro reactivado', `"${label}" volvió a estar activo.`);
      }
      await loadAll();
    } catch (err) {
      notifyError(
        'Operación rechazada',
        err instanceof ApiError ? err.message : 'No pudimos actualizar el estado.',
      );
    }
  }

  const tabs: { id: MasterTab; label: string; count: number; icon: typeof FolderTree }[] = [
    { id: 'categories', label: 'Categorías', count: categories.length, icon: FolderTree },
    { id: 'products', label: 'Productos y Stock', count: products.length, icon: Package },
    { id: 'payment-methods', label: 'Métodos de Pago', count: paymentMethods.length, icon: CreditCard },
    { id: 'order-statuses', label: 'Estados de Pedido', count: orderStatuses.length, icon: ListChecks },
  ];

  return (
    <PanelShell
      requiredModule="tablas_maestras"
      title="Tablas Maestras"
      subtitle="Administración completa con validación de formatos, unicidad y baja lógica para todas las tablas maestras del e-commerce."
    >
      <div className="flex flex-col gap-5">
        {/* Tabs & Action Button */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2" role="tablist">
            {tabs.map((t) => {
              const Icon = t.icon;
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTab(t.id)}
                  className={`inline-flex items-center gap-2 h-10 px-4 rounded-full text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                    active
                      ? 'bg-primary text-on-primary shadow-xs'
                      : 'bg-surface-lowest border border-outline-variant text-ink hover:bg-surface-container'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{t.label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[11px] tabular-nums ${
                      active ? 'bg-white/20 text-white' : 'bg-surface-low text-ink-muted'
                    }`}
                  >
                    {t.count}
                  </span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => openNewModal(tab)}
            className="inline-flex items-center justify-center gap-2 h-10 px-5 rounded-full bg-ink text-on-primary text-sm font-bold hover:bg-ink/90 transition-colors cursor-pointer self-start md:self-auto"
          >
            <Plus className="w-4 h-4" />
            <span>Nuevo registro</span>
          </button>
        </div>

        {/* Table Content */}
        <div className="rounded-2xl bg-surface-lowest border border-outline-variant overflow-hidden">
          {loading ? (
            <div className="py-16 flex items-center justify-center gap-2 text-ink-muted">
              <Loader2 className="w-5 h-5 animate-spin text-primary" />
              <span className="text-sm font-semibold">Cargando tabla maestra…</span>
            </div>
          ) : tab === 'categories' ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm border-collapse">
                <thead>
                  <tr className="border-b border-outline-variant bg-surface-low/80 text-xs uppercase text-ink-muted">
                    <th className="py-3 px-4 font-bold">Código</th>
                    <th className="py-3 px-4 font-bold">Nombre</th>
                    <th className="py-3 px-4 font-bold">Productos activos</th>
                    <th className="py-3 px-4 font-bold">Estado</th>
                    <th className="py-3 px-4 font-bold text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/60">
                  {categories.map((c) => (
                    <tr key={c.id} className={!c.activo ? 'opacity-65 bg-surface-low/40' : ''}>
                      <td className="py-3 px-4 font-mono text-xs text-ink-muted">{c.codigo}</td>
                      <td className="py-3 px-4">
                        <div className="font-bold text-ink">{c.nombre}</div>
                        <div className="text-xs text-ink-muted">{c.descripcion}</div>
                      </td>
                      <td className="py-3 px-4 tabular-nums font-semibold">{c.productosCount}</td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                            c.activo ? 'bg-success-container text-success' : 'bg-red-100 text-error'
                          }`}
                        >
                          {c.activo ? 'Activa' : 'Baja lógica'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditCategory(c)}
                            aria-label={`Editar categoría ${c.nombre}`}
                            className="p-2 rounded-full border border-outline-variant hover:bg-surface-container cursor-pointer"
                            title="Editar"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggle('categories', c.id, c.nombre, c.activo)}
                            aria-label={`${c.activo ? 'Dar de baja' : 'Reactivar'} categoría ${c.nombre}`}
                            className={`p-2 rounded-full border cursor-pointer ${
                              c.activo
                                ? 'border-error/30 bg-red-50 text-error hover:bg-red-100'
                                : 'border-primary/30 bg-primary-container text-primary'
                            }`}
                            title={c.activo ? 'Dar de baja' : 'Reactivar'}
                          >
                            {c.activo ? <Trash2 className="w-3.5 h-3.5" /> : <RotateCcw className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : tab === 'products' ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm border-collapse">
                <thead>
                  <tr className="border-b border-outline-variant bg-surface-low/80 text-xs uppercase text-ink-muted">
                    <th className="py-3 px-4 font-bold">Producto</th>
                    <th className="py-3 px-4 font-bold">Categoría</th>
                    <th className="py-3 px-4 font-bold">Precio / Descuento</th>
                    <th className="py-3 px-4 font-bold">Variantes y stock</th>
                    <th className="py-3 px-4 font-bold text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/60">
                  {products.map((p) => (
                    <tr key={p.id} className={!p.activo ? 'opacity-65 bg-surface-low/40' : ''}>
                      <td className="py-3 px-4">
                        <div className="font-bold text-ink">{p.nombre}</div>
                        <div className="text-xs font-mono text-ink-muted">{p.codigo}</div>
                      </td>
                      <td className="py-3 px-4 text-xs font-semibold text-ink-muted">
                        {p.categoriaNombre}
                      </td>
                      <td className="py-3 px-4 tabular-nums">
                        {p.descuentoPct > 0 ? (
                          <div className="flex flex-col gap-0.5">
                            <div className="inline-flex items-center gap-1.5 flex-wrap">
                              <span className="font-bold text-rose-600">
                                {formatARS(applyDiscount(p.precioBase, p.descuentoPct))}
                              </span>
                              <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-bold">
                                {p.descuentoPct}% OFF
                              </span>
                            </div>
                            <span className="text-[11px] text-ink-muted line-through">
                              {formatARS(p.precioBase)}
                            </span>
                          </div>
                        ) : (
                          <span className="font-bold text-ink">{formatARS(p.precioBase)}</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex flex-wrap gap-1.5">
                          {p.variantes.map((v) => (
                            <span
                              key={v.id || v.codigo}
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold border ${
                                v.stock <= 5
                                  ? 'bg-amber-50 border-amber-300 text-amber-800'
                                  : 'bg-surface-low border-outline-variant text-ink'
                              }`}
                            >
                              <span>{v.label}:</span>
                              <strong className="tabular-nums">{v.stock} u.</strong>
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditProduct(p)}
                            aria-label={`Editar producto ${p.nombre}`}
                            className="p-2 rounded-full border border-outline-variant hover:bg-surface-container cursor-pointer"
                            title="Editar producto y stock"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggle('products', p.id, p.nombre, p.activo)}
                            aria-label={`${p.activo ? 'Dar de baja' : 'Reactivar'} producto ${p.nombre}`}
                            className={`p-2 rounded-full border cursor-pointer ${
                              p.activo
                                ? 'border-error/30 bg-red-50 text-error hover:bg-red-100'
                                : 'border-primary/30 bg-primary-container text-primary'
                            }`}
                            title={p.activo ? 'Dar de baja' : 'Reactivar'}
                          >
                            {p.activo ? <Trash2 className="w-3.5 h-3.5" /> : <RotateCcw className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : tab === 'payment-methods' ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm border-collapse">
                <thead>
                  <tr className="border-b border-outline-variant bg-surface-low/80 text-xs uppercase text-ink-muted">
                    <th className="py-3 px-4 font-bold">Código</th>
                    <th className="py-3 px-4 font-bold">Método de pago</th>
                    <th className="py-3 px-4 font-bold">Descuento</th>
                    <th className="py-3 px-4 font-bold">Estado</th>
                    <th className="py-3 px-4 font-bold text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/60">
                  {paymentMethods.map((pm) => (
                    <tr key={pm.id} className={!pm.activo ? 'opacity-65 bg-surface-low/40' : ''}>
                      <td className="py-3 px-4 font-mono text-xs text-ink-muted">{pm.codigo}</td>
                      <td className="py-3 px-4">
                        <div className="font-bold text-ink">{pm.nombre}</div>
                        <div className="text-xs text-ink-muted">{pm.descripcion}</div>
                      </td>
                      <td className="py-3 px-4 font-bold text-success tabular-nums">
                        {pm.descuentoPct}% OFF
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                            pm.activo ? 'bg-success-container text-success' : 'bg-red-100 text-error'
                          }`}
                        >
                          {pm.activo ? 'Activo' : 'Baja lógica'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditPaymentMethod(pm)}
                            aria-label={`Editar método de pago ${pm.nombre}`}
                            className="p-2 rounded-full border border-outline-variant hover:bg-surface-container cursor-pointer"
                            title="Editar"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggle('payment-methods', pm.id, pm.nombre, pm.activo)}
                            aria-label={`${pm.activo ? 'Dar de baja' : 'Reactivar'} método de pago ${pm.nombre}`}
                            className={`p-2 rounded-full border cursor-pointer ${
                              pm.activo
                                ? 'border-error/30 bg-red-50 text-error hover:bg-red-100'
                                : 'border-primary/30 bg-primary-container text-primary'
                            }`}
                            title={pm.activo ? 'Dar de baja' : 'Reactivar'}
                          >
                            {pm.activo ? <Trash2 className="w-3.5 h-3.5" /> : <RotateCcw className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm border-collapse">
                <thead>
                  <tr className="border-b border-outline-variant bg-surface-low/80 text-xs uppercase text-ink-muted">
                    <th className="py-3 px-4 font-bold">Orden</th>
                    <th className="py-3 px-4 font-bold">Estado</th>
                    <th className="py-3 px-4 font-bold">Tipo</th>
                    <th className="py-3 px-4 font-bold">Activo</th>
                    <th className="py-3 px-4 font-bold text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/60">
                  {orderStatuses.map((st) => (
                    <tr key={st.id} className={!st.activo ? 'opacity-65 bg-surface-low/40' : ''}>
                      <td className="py-3 px-4 font-mono text-xs tabular-nums">{st.orden}</td>
                      <td className="py-3 px-4">
                        <div className="inline-flex items-center gap-2">
                          <span
                            className="w-3 h-3 rounded-full shrink-0"
                            style={{ backgroundColor: st.color }}
                          />
                          <span className="font-bold text-ink">{st.nombre}</span>
                          <span className="font-mono text-xs text-ink-muted">({st.codigo})</span>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs font-semibold text-ink-muted">
                        {st.esFinal ? 'Estado final' : 'En curso'}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                            st.activo ? 'bg-success-container text-success' : 'bg-red-100 text-error'
                          }`}
                        >
                          {st.activo ? 'Activo' : 'Baja lógica'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditOrderStatus(st)}
                            aria-label={`Editar estado ${st.nombre}`}
                            className="p-2 rounded-full border border-outline-variant hover:bg-surface-container cursor-pointer"
                            title="Editar"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggle('order-statuses', st.id, st.nombre, st.activo)}
                            aria-label={`${st.activo ? 'Dar de baja' : 'Reactivar'} estado ${st.nombre}`}
                            className={`p-2 rounded-full border cursor-pointer ${
                              st.activo
                                ? 'border-error/30 bg-red-50 text-error hover:bg-red-100'
                                : 'border-primary/30 bg-primary-container text-primary'
                            }`}
                            title={st.activo ? 'Dar de baja' : 'Reactivar'}
                          >
                            {st.activo ? <Trash2 className="w-3.5 h-3.5" /> : <RotateCcw className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Create / Edit Modal */}
      {modalKind && (
        <div
          className="fixed inset-0 z-50 bg-ink/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="master-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setModalKind(null);
          }}
        >
          <div className="w-full max-w-xl rounded-3xl bg-surface-lowest border border-outline-variant shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="h-1 w-full cmyk-bar" />
            <div className="px-6 py-4 border-b border-outline-variant flex items-center justify-between">
              <h2 id="master-modal-title" className="font-display text-lg font-extrabold text-ink">
                {editingId ? 'Editar registro maestro' : 'Nuevo registro maestro'}
              </h2>
              <button
                type="button"
                onClick={() => setModalKind(null)}
                aria-label="Cerrar modal"
                className="w-8 h-8 rounded-full inline-flex items-center justify-center text-ink-muted hover:bg-surface-container cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleSubmit}
              noValidate
              className="p-6 overflow-y-auto overscroll-contain flex flex-col gap-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="flex flex-col gap-1">
                  <label htmlFor="master-form-codigo" className="text-xs font-bold text-ink">
                    Código único *
                  </label>
                  <input
                    id="master-form-codigo"
                    type="text"
                    required
                    spellCheck={false}
                    disabled={Boolean(editingId)}
                    value={codigo}
                    onChange={(e) => setCodigo(e.target.value)}
                    placeholder="ej: promos_vip"
                    className="h-10 px-3 rounded-xl border border-outline-variant bg-surface-low/65 text-sm font-mono text-ink disabled:opacity-60 focus:bg-surface-lowest focus:border-primary focus:outline-none"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="master-form-nombre" className="text-xs font-bold text-ink">
                    Nombre *
                  </label>
                  <input
                    id="master-form-nombre"
                    type="text"
                    required
                    value={nombre}
                    onChange={(e) => setNombre(e.target.value)}
                    className="h-10 px-3 rounded-xl border border-outline-variant bg-surface-low/65 text-sm text-ink focus:bg-surface-lowest focus:border-primary focus:outline-none"
                  />
                </div>
              </div>

              {(modalKind === 'categories' || modalKind === 'payment-methods') && (
                <div className="flex flex-col gap-1">
                  <label htmlFor="master-form-descripcion" className="text-xs font-bold text-ink">
                    Descripción
                  </label>
                  <input
                    id="master-form-descripcion"
                    type="text"
                    value={descripcion}
                    onChange={(e) => setDescripcion(e.target.value)}
                    className="h-10 px-3 rounded-xl border border-outline-variant bg-surface-low/65 text-sm text-ink focus:bg-surface-lowest focus:border-primary focus:outline-none"
                  />
                </div>
              )}

              {modalKind === 'payment-methods' && (
                <div className="flex flex-col gap-1">
                  <label htmlFor="master-form-descuento" className="text-xs font-bold text-ink">
                    Descuento automático (%) *
                  </label>
                  <input
                    id="master-form-descuento"
                    type="number"
                    min={0}
                    max={100}
                    step="0.5"
                    value={descuentoPct}
                    onChange={(e) => setDescuentoPct(e.target.value)}
                    className="h-10 px-3 rounded-xl border border-outline-variant bg-surface-low/65 text-sm text-ink focus:bg-surface-lowest focus:border-primary focus:outline-none"
                  />
                </div>
              )}

              {modalKind === 'order-statuses' && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 items-end">
                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-bold text-ink">Color (#RRGGBB) *</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={isValidHexColor(color) ? color : '#0284C7'}
                        onChange={(e) => setColor(e.target.value.toUpperCase())}
                        className="h-10 w-12 rounded-lg border border-outline-variant cursor-pointer"
                      />
                      <input
                        type="text"
                        value={color}
                        onChange={(e) => setColor(e.target.value.toUpperCase())}
                        className="h-10 flex-1 min-w-0 px-2.5 rounded-xl border border-outline-variant bg-surface-low/65 text-xs font-mono"
                      />
                    </div>
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-bold text-ink">Orden *</label>
                    <input
                      type="number"
                      min={0}
                      value={orden}
                      onChange={(e) => setOrden(e.target.value)}
                      className="h-10 px-3 rounded-xl border border-outline-variant bg-surface-low/65 text-sm"
                    />
                  </div>
                  <label className="inline-flex items-center gap-2 h-10 text-xs font-bold text-ink cursor-pointer">
                    <input
                      type="checkbox"
                      checked={esFinal}
                      onChange={(e) => setEsFinal(e.target.checked)}
                      className="accent-primary"
                    />
                    <span>Estado final</span>
                  </label>
                </div>
              )}

              {modalKind === 'products' && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div className="flex flex-col gap-1">
                      <label className="text-xs font-bold text-ink">Categoría *</label>
                      <select
                        value={categoriaId}
                        onChange={(e) => setCategoriaId(Number(e.target.value))}
                        className="h-10 px-3 rounded-xl border border-outline-variant bg-surface-low/65 text-sm font-semibold"
                      >
                        {categories
                          .filter((c) => c.activo || c.id === categoriaId)
                          .map((c) => (
                            <option key={c.id} value={c.id} disabled={!c.activo}>
                              {c.nombre}
                              {!c.activo ? ' (inactiva)' : ''}
                            </option>
                          ))}
                      </select>
                    </div>
                    <div className="flex flex-col gap-1">
                      <label htmlFor="master-product-price" className="text-xs font-bold text-ink">
                        Precio lista (ARS) *
                      </label>
                      <input
                        id="master-product-price"
                        type="number"
                        min={0}
                        value={precioBase}
                        onChange={(e) => setPrecioBase(e.target.value)}
                        className="h-10 px-3 rounded-xl border border-outline-variant bg-surface-low/65 text-sm tabular-nums"
                      />
                    </div>
                  </div>

                  {/* Product Percentage Discount Control */}
                  <div className="rounded-2xl border border-outline-variant bg-surface-low/60 p-3.5 flex flex-col gap-3">
                    <div className="flex items-center justify-between gap-3 flex-wrap">
                      <label className="inline-flex items-center gap-2.5 text-xs font-bold text-ink cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={enDescuento}
                          onChange={(e) => setEnDescuento(e.target.checked)}
                          className="w-4 h-4 accent-primary cursor-pointer"
                        />
                        <Percent className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
                        <span>Producto en descuento</span>
                      </label>
                      {enDescuento && Number(productoDescuentoPct) >= 1 && Number(productoDescuentoPct) <= 99 ? (
                        <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[11px] font-bold tabular-nums">
                          {Number(productoDescuentoPct)}% OFF activo
                        </span>
                      ) : (
                        <span className="text-[11px] text-ink-muted">Sin oferta</span>
                      )}
                    </div>

                    {enDescuento ? (
                      <div className="flex flex-col gap-2.5 pt-2 border-t border-outline-variant/70">
                        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                          <div className="flex items-center gap-2">
                            <label
                              htmlFor="master-product-discount"
                              className="text-xs font-semibold text-ink-muted whitespace-nowrap"
                            >
                              Descuento (%)
                            </label>
                            <input
                              id="master-product-discount"
                              type="number"
                              inputMode="decimal"
                              min={1}
                              max={99}
                              step="1"
                              value={productoDescuentoPct}
                              onChange={(e) => setProductoDescuentoPct(e.target.value)}
                              className="w-20 h-9 px-2.5 rounded-lg border border-outline-variant bg-surface-lowest text-sm font-bold text-ink tabular-nums focus:border-primary focus:outline-none"
                            />
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Porcentajes rápidos">
                            {[10, 15, 20, 25, 30, 50].map((preset) => {
                              const selected = Number(productoDescuentoPct) === preset;
                              return (
                                <button
                                  key={preset}
                                  type="button"
                                  aria-pressed={selected}
                                  onClick={() => setProductoDescuentoPct(String(preset))}
                                  className={`px-2 py-1 rounded-full text-[11px] font-bold tabular-nums border transition-colors cursor-pointer ${
                                    selected
                                      ? 'bg-primary text-on-primary border-primary'
                                      : 'bg-surface-lowest text-ink-muted border-outline-variant hover:border-ink hover:text-ink'
                                  }`}
                                >
                                  {preset}%
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {Number.isFinite(Number(precioBase)) &&
                          Number(precioBase) > 0 &&
                          Number.isFinite(Number(productoDescuentoPct)) &&
                          Number(productoDescuentoPct) >= 1 &&
                          Number(productoDescuentoPct) <= 99 && (
                            <div className="flex items-center justify-between gap-2 text-xs px-3 py-2 rounded-xl bg-surface-lowest border border-outline-variant/80">
                              <span className="text-ink-muted">Precio final en catálogo</span>
                              <span className="inline-flex items-baseline gap-2 tabular-nums">
                                <span className="text-ink-muted line-through">
                                  {formatARS(Number(precioBase))}
                                </span>
                                <strong className="font-mono text-sm text-rose-600">
                                  {formatARS(applyDiscount(Number(precioBase), Number(productoDescuentoPct)))}
                                </strong>
                              </span>
                            </div>
                          )}
                      </div>
                    ) : (
                      <p className="text-[11.5px] text-ink-muted leading-relaxed">
                        Activá esta opción para aplicar un % OFF visible en el catálogo y cobrado automáticamente en el carrito.
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div className="flex flex-col gap-1">
                      <label className="text-xs font-bold text-ink">Especificación</label>
                      <input
                        type="text"
                        value={spec}
                        onChange={(e) => setSpec(e.target.value)}
                        placeholder="ej: 325 ml · Apta microondas"
                        className="h-10 px-3 rounded-xl border border-outline-variant bg-surface-low/65 text-sm"
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="text-xs font-bold text-ink">Etiqueta (opcional)</label>
                      <input
                        type="text"
                        value={badge}
                        onChange={(e) => setBadge(e.target.value)}
                        placeholder="ej: Nuevo"
                        className="h-10 px-3 rounded-xl border border-outline-variant bg-surface-low/65 text-sm"
                      />
                    </div>
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-bold text-ink">Descripción</label>
                    <input
                      type="text"
                      value={descripcion}
                      onChange={(e) => setDescripcion(e.target.value)}
                      className="h-10 px-3 rounded-xl border border-outline-variant bg-surface-low/65 text-sm"
                    />
                  </div>

                  {/* Variants editor */}
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-ink">Variantes y Stock *</span>
                      <button
                        type="button"
                        onClick={() =>
                          setVariantes((prev) => [
                            ...prev,
                            {
                              codigo: `var_${prev.length + 1}`,
                              label: `Variante ${prev.length + 1}`,
                              extraPrice: 0,
                              stock: 10,
                            },
                          ])
                        }
                        className="text-xs font-bold text-primary hover:underline cursor-pointer"
                      >
                        + Agregar variante
                      </button>
                    </div>
                    <div className="flex flex-col gap-2">
                      {variantes.map((v, idx) => (
                        <div
                          key={v.id || idx}
                          className="grid grid-cols-12 gap-2 items-center p-2.5 rounded-xl bg-surface-low border border-outline-variant/70"
                        >
                          <input
                            type="text"
                            disabled={Boolean(v.id)}
                            value={v.codigo}
                            onChange={(e) =>
                              setVariantes((prev) =>
                                prev.map((it, i) =>
                                  i === idx ? { ...it, codigo: e.target.value } : it,
                                ),
                              )
                            }
                            placeholder="código"
                            className="col-span-3 h-8 px-2 rounded-lg border border-outline-variant bg-surface-lowest text-xs font-mono disabled:opacity-60"
                          />
                          <input
                            type="text"
                            value={v.label}
                            onChange={(e) =>
                              setVariantes((prev) =>
                                prev.map((it, i) =>
                                  i === idx ? { ...it, label: e.target.value } : it,
                                ),
                              )
                            }
                            placeholder="Nombre"
                            className="col-span-4 h-8 px-2 rounded-lg border border-outline-variant bg-surface-lowest text-xs"
                          />
                          <input
                            type="number"
                            min={0}
                            value={v.extraPrice}
                            onChange={(e) =>
                              setVariantes((prev) =>
                                prev.map((it, i) =>
                                  i === idx ? { ...it, extraPrice: Number(e.target.value) } : it,
                                ),
                              )
                            }
                            title="Recargo ($)"
                            placeholder="+$"
                            className="col-span-2 h-8 px-2 rounded-lg border border-outline-variant bg-surface-lowest text-xs"
                          />
                          <input
                            type="number"
                            min={0}
                            step={1}
                            value={v.stock}
                            onChange={(e) =>
                              setVariantes((prev) =>
                                prev.map((it, i) =>
                                  i === idx ? { ...it, stock: Number(e.target.value) } : it,
                                ),
                              )
                            }
                            title="Stock"
                            placeholder="Stock"
                            className={`${!v.id && variantes.length > 1 ? 'col-span-2' : 'col-span-3'} h-8 px-2 rounded-lg border border-outline-variant bg-surface-lowest text-xs font-bold`}
                          />
                          {!v.id && variantes.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setVariantes((prev) => prev.filter((_, i) => i !== idx))
                              }
                              aria-label="Quitar variante"
                              title="Quitar variante"
                              className="col-span-1 h-8 rounded-lg border border-outline-variant bg-surface-lowest text-ink-muted hover:text-error inline-flex items-center justify-center cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}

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
                  onClick={() => setModalKind(null)}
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
                  <span>Guardar</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </PanelShell>
  );
}
