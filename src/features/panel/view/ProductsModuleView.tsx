import { useCallback, useEffect, useMemo, useState, type SubmitEvent } from 'react';
import {
  ArrowLeft,
  Check,
  Loader2,
  Package,
  Pencil,
  Percent,
  Plus,
  RotateCcw,
  Save,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { ApiError, apiFetch } from '@shared/lib/api';
import { applyDiscount, formatARS } from '@shared/lib/format';
import { isValidCodeFormat, safeImagePreviewUrl } from '@shared/lib/validation';
import AnimatedNumber from '@shared/ui/AnimatedNumber';
import { notifyError, notifySuccess, requestConfirm } from '@shared/ui/notifications';
import PanelShell from './PanelShell';

interface CategoryRow {
  id: number;
  codigo: string;
  nombre: string;
  activo: boolean;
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
  imagen: string;
  alt: string;
  activo: boolean;
  variantes: VariantRow[];
}

type ViewMode = 'catalog' | 'discounts';
type StatusFilter = 'all' | 'discounted' | 'active' | 'inactive';

const DISCOUNT_PRESETS = [10, 15, 20, 25, 30, 50] as const;
const PRESET_ACCENTS = [
  'bg-cmyk-cyan',
  'bg-cmyk-magenta',
  'bg-cmyk-yellow',
  'bg-cmyk-cyan',
  'bg-cmyk-magenta',
  'bg-ink',
] as const;

export default function ProductsModuleView() {
  const [viewMode, setViewMode] = useState<ViewMode>('catalog');
  const [loading, setLoading] = useState(true);
  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [products, setProducts] = useState<ProductRow[]>([]);

  // Catalog table filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<number | 'all'>('all');

  // Product ABM modal state
  const [abmOpen, setAbmOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [savingAbm, setSavingAbm] = useState(false);
  const [abmError, setAbmError] = useState('');

  // Product ABM form fields
  const [codigo, setCodigo] = useState('');
  const [nombre, setNombre] = useState('');
  const [categoriaId, setCategoriaId] = useState<number | ''>('');
  const [precioBase, setPrecioBase] = useState('8500');
  const [imagen, setImagen] = useState('/images/product-taza.jpg');
  const [spec, setSpec] = useState('');
  const [badge, setBadge] = useState('');
  const [detalle, setDetalle] = useState('');
  const [variantes, setVariantes] = useState<VariantRow[]>([]);

  // "Aplicar Descuentos" workbench state
  const [targetDiscountPct, setTargetDiscountPct] = useState<number>(15);
  const [selectedProductIds, setSelectedProductIds] = useState<number[]>([]);
  const [discountCategoryFilter, setDiscountCategoryFilter] = useState<number | 'all'>('all');
  const [discountSearch, setDiscountSearch] = useState('');
  const [onlyCurrentlyDiscounted, setOnlyCurrentlyDiscounted] = useState(false);
  const [savingDiscounts, setSavingDiscounts] = useState(false);
  const [discountError, setDiscountError] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [cRes, pRes] = await Promise.all([
        apiFetch<{ categories: CategoryRow[] }>('/api/masters/categories'),
        apiFetch<{ products: ProductRow[] }>('/api/masters/products'),
      ]);
      setCategories(cRes.categories);
      setProducts(pRes.products);
    } catch (err) {
      notifyError(
        'Error al cargar productos',
        err instanceof ApiError ? err.message : 'Error de red.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!abmOpen && viewMode !== 'discounts') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (abmOpen) setAbmOpen(false);
        else if (viewMode === 'discounts') setViewMode('catalog');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [abmOpen, viewMode]);

  // Derived workshop stats
  const stats = useMemo(() => {
    const active = products.filter((p) => p.activo);
    const discounted = active.filter((p) => p.descuentoPct > 0);
    const totalStock = active.reduce(
      (sum, p) => sum + p.variantes.reduce((acc, v) => acc + v.stock, 0),
      0,
    );
    const lowStockVariants = active.reduce(
      (sum, p) => sum + p.variantes.filter((v) => v.stock <= 5).length,
      0,
    );
    return {
      totalCount: products.length,
      activeCount: active.length,
      discountedCount: discounted.length,
      totalStock,
      lowStockVariants,
    };
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (statusFilter === 'active' && !p.activo) return false;
      if (statusFilter === 'inactive' && p.activo) return false;
      if (statusFilter === 'discounted' && !(p.activo && p.descuentoPct > 0)) return false;
      if (categoryFilter !== 'all' && p.categoriaId !== categoryFilter) return false;
      if (!q) return true;
      const haystack = [
        p.nombre,
        p.codigo,
        p.categoriaNombre,
        p.spec,
        p.badge || '',
        ...p.variantes.map((v) => v.label),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [products, searchQuery, statusFilter, categoryFilter]);

  const activeProducts = useMemo(() => products.filter((p) => p.activo), [products]);

  const discountWorkbenchProducts = useMemo(() => {
    const q = discountSearch.trim().toLowerCase();
    return activeProducts.filter((p) => {
      if (onlyCurrentlyDiscounted && p.descuentoPct <= 0) return false;
      if (discountCategoryFilter !== 'all' && p.categoriaId !== discountCategoryFilter) {
        return false;
      }
      if (!q) return true;
      return `${p.nombre} ${p.codigo} ${p.categoriaNombre} ${p.spec}`.toLowerCase().includes(q);
    });
  }, [activeProducts, onlyCurrentlyDiscounted, discountCategoryFilter, discountSearch]);

  const selectedProductsList = useMemo(
    () => activeProducts.filter((p) => selectedProductIds.includes(p.id)),
    [activeProducts, selectedProductIds],
  );

  // --------------------------------------------------------------------------
  // ABM Actions
  // --------------------------------------------------------------------------

  function openNewProductModal() {
    setEditingId(null);
    setAbmError('');
    setCodigo('');
    setNombre('');
    setCategoriaId(categories.find((c) => c.activo)?.id ?? '');
    setPrecioBase('8500');
    setImagen('/images/product-taza.jpg');
    setSpec('');
    setBadge('');
    setDetalle('');
    setVariantes([{ codigo: 'estandar', label: 'Estándar', extraPrice: 0, stock: 25 }]);
    setAbmOpen(true);
  }

  function openEditProductModal(p: ProductRow) {
    setEditingId(p.id);
    setAbmError('');
    setCodigo(p.codigo);
    setNombre(p.nombre);
    setCategoriaId(p.categoriaId);
    setPrecioBase(String(p.precioBase));
    setImagen(p.imagen || '/images/product-taza.jpg');
    setSpec(p.spec);
    setBadge(p.badge || '');
    setDetalle(p.detalle);
    setVariantes(p.variantes.map((v) => ({ ...v })));
    setAbmOpen(true);
  }

  async function handleAbmSubmit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    const fail = (msg: string) => {
      setAbmError(msg);
      notifyError('Revisá los datos del producto', msg);
    };

    if (!editingId && !isValidCodeFormat(codigo)) {
      fail('El código solo admite minúsculas, números, guiones y guion bajo (mín. 2 caracteres).');
      return;
    }
    if (nombre.trim().length < 2) {
      fail('El nombre del producto es obligatorio (mínimo 2 caracteres).');
      return;
    }
    if (!categoriaId) {
      fail('Seleccioná una categoría.');
      return;
    }
    const parsedPrice = Number(precioBase);
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      fail('El precio lista debe ser un número mayor o igual a 0.');
      return;
    }
    if (variantes.length === 0) {
      fail('Agregá al menos una variante con stock.');
      return;
    }

    const seenVarCodes = new Set<string>();
    for (const v of variantes) {
      const cleanCode = v.codigo.trim().toLowerCase();
      if (!v.id && !isValidCodeFormat(cleanCode)) {
        fail(
          `El código de variante "${v.codigo || '(vacío)'}" solo admite minúsculas, números, guiones y guion bajo (mín. 2).`,
        );
        return;
      }
      if (seenVarCodes.has(cleanCode)) {
        fail(`Código de variante duplicado: "${cleanCode}".`);
        return;
      }
      seenVarCodes.add(cleanCode);
      if (!v.label.trim()) {
        fail('Cada variante debe tener un nombre válido.');
        return;
      }
      if (!Number.isFinite(Number(v.extraPrice)) || Number(v.extraPrice) < 0) {
        fail(`El recargo de la variante "${v.label}" debe ser mayor o igual a 0.`);
        return;
      }
      if (!Number.isInteger(Number(v.stock)) || Number(v.stock) < 0) {
        fail(`El stock de la variante "${v.label}" debe ser un entero mayor o igual a 0.`);
        return;
      }
    }

    setSavingAbm(true);
    setAbmError('');
    try {
      const endpoint = editingId
        ? `/api/masters/products/${editingId}`
        : '/api/masters/products';
      await apiFetch(endpoint, {
        method: editingId ? 'PUT' : 'POST',
        json: {
          codigo: codigo.trim().toLowerCase(),
          nombre: nombre.trim(),
          categoriaId: Number(categoriaId),
          precioBase: parsedPrice,
          imagen: imagen.trim() || '/images/product-taza.jpg',
          detalle: detalle.trim(),
          spec: spec.trim(),
          badge: badge.trim() || null,
          variantes: variantes.map((v) => ({
            id: v.id,
            codigo: v.codigo.trim().toLowerCase(),
            label: v.label.trim(),
            extraPrice: Number(v.extraPrice),
            stock: Number(v.stock),
          })),
        },
      });
      notifySuccess(
        editingId ? 'Producto actualizado' : 'Producto creado',
        `"${nombre.trim()}" ya está actualizado en el catálogo.`,
      );
      setAbmOpen(false);
      await loadData();
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'No pudimos guardar el producto.';
      setAbmError(msg);
      notifyError('Error al guardar producto', msg);
    } finally {
      setSavingAbm(false);
    }
  }

  async function handleToggleProductActive(p: ProductRow) {
    if (p.activo) {
      const { confirmed } = await requestConfirm({
        title: 'Dar de baja producto',
        message: `¿Querés dar de baja lógica "${p.nombre}"? Dejará de mostrarse en la tienda pública hasta que lo reactives.`,
        confirmLabel: 'Dar de baja',
        tone: 'danger',
      });
      if (!confirmed) return;
    }

    try {
      if (p.activo) {
        await apiFetch(`/api/masters/products/${p.id}`, { method: 'DELETE' });
        notifySuccess('Producto dado de baja', `"${p.nombre}" fue ocultado de la tienda.`);
      } else {
        await apiFetch(`/api/masters/products/${p.id}/restore`, { method: 'POST' });
        notifySuccess('Producto reactivado', `"${p.nombre}" volvió a estar activo en la tienda.`);
      }
      await loadData();
    } catch (err) {
      notifyError(
        'No se pudo cambiar el estado',
        err instanceof ApiError ? err.message : 'Error inesperado.',
      );
    }
  }

  // --------------------------------------------------------------------------
  // "Aplicar Descuentos" Studio Workbench Actions
  // --------------------------------------------------------------------------

  function openDiscountsWorkbench(preselectedProduct?: ProductRow) {
    setDiscountError('');
    setDiscountCategoryFilter('all');
    setDiscountSearch('');
    setOnlyCurrentlyDiscounted(false);

    if (preselectedProduct) {
      setSelectedProductIds([preselectedProduct.id]);
      setTargetDiscountPct(
        preselectedProduct.descuentoPct > 0 ? Math.round(preselectedProduct.descuentoPct) : 15,
      );
    } else {
      const currentlyDiscounted = activeProducts.filter((p) => p.descuentoPct > 0);
      setSelectedProductIds(currentlyDiscounted.map((p) => p.id));
      setTargetDiscountPct(
        currentlyDiscounted.length === 1 ? Math.round(currentlyDiscounted[0].descuentoPct) : 15,
      );
    }
    setViewMode('discounts');
  }

  function toggleSelectedProduct(id: number) {
    setSelectedProductIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  function selectAllVisibleInWorkbench() {
    const visibleIds = discountWorkbenchProducts.map((p) => p.id);
    setSelectedProductIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
  }

  function clearDiscountSelection() {
    setSelectedProductIds([]);
  }

  async function executeBatchDiscount(
    pctToApply: number,
    idsToUpdate = selectedProductIds,
    returnToCatalogOnApply = false,
  ) {
    if (idsToUpdate.length === 0) {
      const msg = 'Marcá al menos un producto en la lista de la izquierda.';
      setDiscountError(msg);
      notifyError('Sin productos seleccionados', msg);
      return;
    }
    if (!Number.isFinite(pctToApply) || pctToApply < 0 || pctToApply > 99) {
      const msg = 'El porcentaje de descuento debe estar entre 1% y 99%.';
      setDiscountError(msg);
      notifyError('Porcentaje inválido', msg);
      return;
    }

    setSavingDiscounts(true);
    setDiscountError('');
    try {
      const res = await apiFetch<{ products: ProductRow[] }>('/api/masters/products/discounts', {
        method: 'PATCH',
        json: {
          productIds: idsToUpdate,
          descuentoPct: pctToApply,
        },
      });
      setProducts(res.products);
      if (pctToApply > 0) {
        notifySuccess(
          `${pctToApply}% OFF aplicado en tienda`,
          `Actualizamos ${idsToUpdate.length} ${idsToUpdate.length === 1 ? 'producto' : 'productos'} en el catálogo público.`,
        );
        if (returnToCatalogOnApply) {
          setViewMode('catalog');
        }
      } else {
        notifySuccess(
          'Precio lista restaurado',
          `Se quitó el descuento en ${idsToUpdate.length} ${idsToUpdate.length === 1 ? 'producto' : 'productos'}.`,
        );
      }
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'No pudimos actualizar los descuentos.';
      setDiscountError(msg);
      notifyError('Error al aplicar descuentos', msg);
    } finally {
      setSavingDiscounts(false);
    }
  }

  async function handleClearAllStoreDiscounts() {
    const allDiscountedIds = activeProducts.filter((p) => p.descuentoPct > 0).map((p) => p.id);
    if (allDiscountedIds.length === 0) return;

    const { confirmed } = await requestConfirm({
      title: 'Quitar todos los descuentos activos',
      message: `¿Querés restaurar el precio de lista original en los ${allDiscountedIds.length} productos que hoy están en oferta?`,
      confirmLabel: 'Quitar descuentos',
      tone: 'danger',
    });
    if (!confirmed) return;

    await executeBatchDiscount(0, allDiscountedIds, false);
    setSelectedProductIds([]);
  }

  const safePct = Math.min(99, Math.max(1, Math.round(targetDiscountPct || 1)));
  const sliderClampedPct = Math.min(70, Math.max(5, safePct));
  const sliderFillPct = Math.round(((sliderClampedPct - 5) / 65) * 100);

  const selectedHaveActiveDiscount = selectedProductsList.some((p) => p.descuentoPct > 0);
  const totalListSumSelected = selectedProductsList.reduce((sum, p) => sum + p.precioBase, 0);
  const totalPromoSumSelected = selectedProductsList.reduce(
    (sum, p) => sum + applyDiscount(p.precioBase, safePct),
    0,
  );
  const totalUnitSavingsSelected = Math.max(0, totalListSumSelected - totalPromoSumSelected);

  const allVisibleSelected =
    discountWorkbenchProducts.length > 0 &&
    discountWorkbenchProducts.every((p) => selectedProductIds.includes(p.id));

  const headerActions =
    viewMode === 'discounts' ? (
      <button
        type="button"
        onClick={() => setViewMode('catalog')}
        className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-full border border-outline-variant bg-surface-lowest text-ink text-xs sm:text-sm font-semibold hover:border-ink hover:bg-surface active:scale-[0.97] transition-[border-color,background-color,transform] duration-150 ease-[var(--ease-out)] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
      >
        <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>Volver a Productos</span>
      </button>
    ) : (
      <>
        <button
          type="button"
          onClick={() => openDiscountsWorkbench()}
          className="inline-flex items-center justify-center gap-2 h-10 px-4.5 rounded-full bg-primary text-on-primary text-xs sm:text-sm font-semibold shadow-[0_10px_22px_-12px_rgba(31,76,245,0.55)] hover:bg-primary-hover active:scale-[0.97] transition-[background-color,transform] duration-150 ease-[var(--ease-out)] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          <Percent className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Aplicar Descuentos</span>
          {stats.discountedCount > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-white/20 text-white font-mono-tech text-[11px] font-semibold tabular-nums">
              {stats.discountedCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={openNewProductModal}
          className="inline-flex items-center justify-center gap-2 h-10 px-4.5 rounded-full bg-ink text-on-primary text-xs sm:text-sm font-semibold shadow-[0_10px_22px_-12px_rgba(14,16,20,0.45)] hover:bg-ink/90 active:scale-[0.97] transition-[background-color,transform] duration-150 ease-[var(--ease-out)] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Nuevo producto</span>
        </button>
      </>
    );

  return (
    <PanelShell
      requiredModule="tablas_maestras"
      title={viewMode === 'discounts' ? 'Aplicar Descuentos' : 'Productos'}
      subtitle={
        viewMode === 'discounts'
          ? 'Seleccioná las piezas del catálogo, calibrá el porcentaje de oferta y previsualizá el impacto exacto antes de publicar.'
          : 'Alta, baja y modificación de tus productos sublimables, variantes con stock y precios de tienda.'
      }
      headerActions={headerActions}
    >
      {viewMode === 'discounts' ? (
        /* ===================================================================
           WORKSPACE B: PRINT-STUDIO DISCOUNT WORKBENCH (12-Column Split Sheet)
           =================================================================== */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT PANE (7 cols): Visual Product Selector */}
          <div className="lg:col-span-7 rounded-2xl border border-ink/[0.08] bg-surface-lowest shadow-[0_10px_30px_-20px_rgba(14,16,20,0.14)] overflow-hidden flex flex-col">
            {/* Top Bar of Product Selector */}
            <div className="px-5 py-4 bg-surface border-b border-outline-variant/80 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="w-2 h-2 rounded-full bg-primary" aria-hidden="true" />
                <h2 className="text-sm font-bold text-ink">
                  1. Elegí los productos a promocionar
                </h2>
              </div>

              <div className="flex items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={
                    allVisibleSelected ? clearDiscountSelection : selectAllVisibleInWorkbench
                  }
                  className="px-3 py-1.5 rounded-full border border-outline-variant bg-surface-lowest font-semibold text-ink hover:border-ink active:scale-[0.97] transition-[border-color,transform] duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                >
                  {allVisibleSelected
                    ? 'Desmarcar todos'
                    : `Marcar visibles (${discountWorkbenchProducts.length})`}
                </button>
                {selectedProductIds.length > 0 && !allVisibleSelected && (
                  <button
                    type="button"
                    onClick={clearDiscountSelection}
                    className="px-2 py-1 text-ink-muted hover:text-ink font-medium cursor-pointer"
                  >
                    Limpiar
                  </button>
                )}
              </div>
            </div>

            {/* Search + Category Filter Strip */}
            <div className="p-4 border-b border-outline-variant/80 bg-surface-lowest flex flex-col gap-3">
              <div className="flex flex-col sm:flex-row gap-2.5">
                <div className="relative flex-1 min-w-0">
                  <Search
                    className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={discountSearch}
                    onChange={(e) => setDiscountSearch(e.target.value)}
                    aria-label="Buscar producto para aplicar descuento"
                    placeholder="Buscar pieza por nombre o código…"
                    className="w-full h-10 pl-10 pr-3 rounded-xl border border-outline-variant bg-surface text-xs sm:text-sm text-ink placeholder:text-outline focus:bg-surface-lowest focus-visible:border-ink focus-visible:ring-2 focus-visible:ring-primary/15 focus-visible:outline-none transition-[border-color,background-color,box-shadow] duration-150"
                  />
                </div>

                <button
                  type="button"
                  aria-pressed={onlyCurrentlyDiscounted}
                  onClick={() => setOnlyCurrentlyDiscounted((prev) => !prev)}
                  className={`h-10 px-3.5 rounded-full border text-xs font-semibold whitespace-nowrap active:scale-[0.97] transition-[background-color,border-color,color,transform] duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                    onlyCurrentlyDiscounted
                      ? 'bg-ink text-on-primary border-ink'
                      : 'bg-surface text-ink-muted border-outline-variant hover:border-ink hover:text-ink'
                  }`}
                >
                  Solo con oferta ({stats.discountedCount})
                </button>
              </div>

              {/* Category Filter Tabs */}
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                <button
                  type="button"
                  aria-pressed={discountCategoryFilter === 'all'}
                  onClick={() => setDiscountCategoryFilter('all')}
                  className={`px-3 py-1 rounded-full text-xs font-semibold border whitespace-nowrap active:scale-[0.97] transition-[background-color,border-color,color,transform] duration-150 cursor-pointer ${
                    discountCategoryFilter === 'all'
                      ? 'bg-ink text-on-primary border-ink'
                      : 'bg-surface text-ink-muted border-outline-variant hover:text-ink'
                  }`}
                >
                  Todas ({activeProducts.length})
                </button>
                {categories
                  .filter((c) => c.activo)
                  .map((c) => {
                    const count = activeProducts.filter((p) => p.categoriaId === c.id).length;
                    if (count === 0) return null;
                    const active = discountCategoryFilter === c.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setDiscountCategoryFilter(c.id)}
                        className={`px-3 py-1 rounded-full text-xs font-semibold border whitespace-nowrap active:scale-[0.97] transition-[background-color,border-color,color,transform] duration-150 cursor-pointer ${
                          active
                            ? 'bg-ink text-on-primary border-ink'
                            : 'bg-surface text-ink-muted border-outline-variant hover:text-ink'
                        }`}
                      >
                        {c.nombre} ({count})
                      </button>
                    );
                  })}
              </div>
            </div>

              {/* Selectable Product Cards List */}
              {loading ? (
                <div className="py-16 flex items-center justify-center gap-2 text-ink-muted">
                  <Loader2 className="w-5 h-5 animate-spin text-primary" aria-hidden="true" />
                  <span className="text-sm font-medium">Cargando catálogo…</span>
                </div>
              ) : discountWorkbenchProducts.length === 0 ? (
                <div className="py-14 px-6 text-center flex flex-col items-center gap-2">
                  <Package className="w-6 h-6 text-ink-muted" aria-hidden="true" />
                  <p className="font-display text-sm font-bold text-ink">
                    No hay productos activos que coincidan con el filtro
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setDiscountSearch('');
                      setDiscountCategoryFilter('all');
                      setOnlyCurrentlyDiscounted(false);
                    }}
                    className="text-xs font-semibold text-primary underline underline-offset-4 cursor-pointer"
                  >
                    Mostrar todos los productos
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-outline-variant/80">
                  {discountWorkbenchProducts.map((p) => {
                    const isSelected = selectedProductIds.includes(p.id);
                    const simulatedSalePrice = applyDiscount(p.precioBase, safePct);
                    const currentEffectivePrice =
                      p.descuentoPct > 0 ? applyDiscount(p.precioBase, p.descuentoPct) : p.precioBase;
                    const unitSaved = Math.max(0, p.precioBase - simulatedSalePrice);

                    return (
                      <div
                        key={p.id}
                        className={`relative px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 transition-colors ${
                          isSelected ? 'bg-primary-container/30' : 'hover:bg-surface/80'
                        }`}
                      >
                        {isSelected && (
                          <span
                            aria-hidden="true"
                            className="absolute inset-y-0 left-0 w-[3px] bg-primary"
                          />
                        )}

                        <label className="flex items-center gap-3.5 min-w-0 flex-1 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleSelectedProduct(p.id)}
                            className="sr-only"
                          />

                          {/* Custom Checkbox */}
                          <span
                            aria-hidden="true"
                            className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                              isSelected
                                ? 'bg-ink border-ink text-on-primary'
                                : 'bg-surface-lowest border-outline hover:border-ink'
                            }`}
                          >
                            {isSelected && <Check className="w-3.5 h-3.5 stroke-[2.6]" />}
                          </span>

                          <img
                            src={p.imagen || '/images/product-taza.jpg'}
                            alt=""
                            aria-hidden="true"
                            width={52}
                            height={52}
                            loading="lazy"
                            className="w-12 h-12 rounded-xl object-cover border border-ink/[0.08] bg-surface-low shrink-0"
                          />

                          <div className="min-w-0 flex flex-col gap-0.5">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-sm font-bold text-ink truncate">
                                {p.nombre}
                              </span>
                              {p.descuentoPct > 0 && (
                                <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white font-mono-tech text-[10.5px] font-semibold tabular-nums">
                                  Actual -{p.descuentoPct}%
                                </span>
                              )}
                            </div>
                            <span className="text-xs text-ink-muted truncate">
                              {p.categoriaNombre} ·{' '}
                              <span className="font-mono-tech">{p.variantes.length} var.</span>
                            </span>
                          </div>
                        </label>

                        {/* Right Price Transformation & Quick Clear */}
                        <div className="flex items-center gap-3 shrink-0">
                          {isSelected ? (
                            <div className="text-right tabular-nums">
                              <div className="flex items-baseline justify-end gap-1.5">
                                <span className="font-mono-tech text-xs text-ink-muted line-through">
                                  {formatARS(p.precioBase)}
                                </span>
                                <span className="font-mono-tech text-sm sm:text-base font-bold text-primary">
                                  {formatARS(simulatedSalePrice)}
                                </span>
                              </div>
                              <span className="block font-mono-tech text-[11px] font-medium text-success">
                                Ahorra {formatARS(unitSaved)} (-{safePct}%)
                              </span>
                            </div>
                          ) : (
                            <div className="text-right tabular-nums">
                              <span
                                className={`font-mono-tech text-sm font-semibold ${
                                  p.descuentoPct > 0 ? 'text-rose-600' : 'text-ink'
                                }`}
                              >
                                {formatARS(currentEffectivePrice)}
                              </span>
                              {p.descuentoPct > 0 && (
                                <span className="block font-mono-tech text-[11px] text-ink-muted line-through">
                                  {formatARS(p.precioBase)}
                                </span>
                              )}
                            </div>
                          )}

                          {p.descuentoPct > 0 && (
                            <button
                              type="button"
                              disabled={savingDiscounts}
                              onClick={() => void executeBatchDiscount(0, [p.id], false)}
                              title={`Restaurar precio lista en ${p.nombre}`}
                              className="h-8 px-3 rounded-full border border-outline-variant bg-surface-lowest text-[11px] font-semibold text-ink-muted hover:text-error hover:border-error/50 active:scale-[0.96] transition-[color,border-color,transform] duration-150 cursor-pointer"
                            >
                              Quitar
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
          </div>

          {/* RIGHT PANE (5 cols, sticky): Studio Discount Sheet & Live Summary */}
          <div className="lg:col-span-5 lg:sticky lg:top-20 overflow-hidden rounded-2xl border border-ink/[0.08] bg-surface-lowest shadow-[0_14px_38px_-20px_rgba(14,16,20,0.2)]">
            <div className="px-5 py-4 bg-surface border-b border-outline-variant/80 flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-ink">
                2. Hoja de calibración de oferta
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-surface-lowest border border-outline-variant font-mono-tech text-[11px] font-semibold text-ink-muted tabular-nums">
                {selectedProductIds.length} selec.
              </span>
            </div>

            <div className="p-5 sm:p-6 flex flex-col gap-6">
              {/* Percentage Dial + Direct Numeric Input */}
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between gap-3">
                  <label htmlFor="studio-discount-pct" className="text-xs font-semibold text-ink">
                    Porcentaje a aplicar
                  </label>
                  <div className="inline-flex items-baseline gap-1 rounded-xl border border-outline-variant bg-surface px-3 py-1.5 focus-within:bg-surface-lowest focus-within:border-ink focus-within:ring-2 focus-within:ring-primary/15 transition-[border-color,background-color,box-shadow] duration-150">
                    <input
                      id="studio-discount-pct"
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={99}
                      step={1}
                      value={targetDiscountPct}
                      onChange={(e) => {
                        const parsed = Number(e.target.value);
                        if (Number.isFinite(parsed)) {
                          setTargetDiscountPct(Math.min(99, Math.max(0, Math.floor(parsed))));
                        }
                      }}
                      onBlur={() =>
                        setTargetDiscountPct((prev) => Math.min(99, Math.max(1, prev || 15)))
                      }
                      aria-label="Porcentaje exacto de descuento"
                      className="w-12 bg-transparent text-right font-mono-tech text-xl font-bold text-primary tabular-nums focus:outline-none"
                    />
                    <span className="font-mono-tech text-xs font-bold text-ink">% OFF</span>
                  </div>
                </div>

                {/* Tactile Range Slider (5% to 70%) */}
                <input
                  type="range"
                  min={5}
                  max={70}
                  step={1}
                  value={sliderClampedPct}
                  aria-label="Deslizador de porcentaje de descuento"
                  aria-valuetext={`${safePct}% de descuento`}
                  onChange={(e) => setTargetDiscountPct(Number(e.target.value))}
                  style={{
                    background: `linear-gradient(to right, var(--color-primary) 0%, var(--color-primary) ${sliderFillPct}%, var(--color-outline-variant) ${sliderFillPct}%, var(--color-outline-variant) 100%)`,
                  }}
                  className="pf-range w-full focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink"
                />

                {/* 6 Studio Preset Cards with CMYK Hairlines */}
                <div
                  className="grid grid-cols-3 gap-2 pt-1"
                  role="group"
                  aria-label="Escalas rápidas de descuento"
                >
                  {DISCOUNT_PRESETS.map((preset, idx) => {
                    const active = safePct === preset;
                    return (
                      <button
                        key={preset}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setTargetDiscountPct(preset)}
                        className={`text-left p-2.5 rounded-xl border active:scale-[0.97] transition-[background-color,border-color,color,transform] duration-150 ease-[var(--ease-out)] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                          active
                            ? 'bg-ink text-on-primary border-ink'
                            : 'bg-surface text-ink border-outline-variant hover:border-ink'
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`block w-5 h-[2px] rounded-full mb-1.5 ${PRESET_ACCENTS[idx]}`}
                        />
                        <span className="block font-mono-tech text-sm font-bold tabular-nums leading-none">
                          {preset}% OFF
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Live Impact Ledger */}
              <div className="pt-4 border-t border-outline-variant/80 flex flex-col gap-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-ink">Vista previa en tienda</span>
                  <span className="font-mono-tech text-ink-muted tabular-nums">
                    {selectedProductsList.length === 0
                      ? 'Sin selección'
                      : `${selectedProductsList.length} ${selectedProductsList.length === 1 ? 'pieza' : 'piezas'}`}
                  </span>
                </div>

                {selectedProductsList.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-outline-variant bg-surface p-4 text-xs text-ink-muted leading-relaxed">
                    Marcá uno o más productos en la columna izquierda para simular sus nuevos
                    precios promocionales y publicarlos de una sola vez.
                  </div>
                ) : (
                  <>
                    <ul className="divide-y divide-outline-variant/70 border-y border-outline-variant/80">
                      {selectedProductsList.slice(0, 4).map((item) => (
                        <li
                          key={item.id}
                          className="py-2 flex items-center justify-between gap-2 text-xs"
                        >
                          <span className="font-medium text-ink truncate">{item.nombre}</span>
                          <span className="inline-flex items-baseline gap-1.5 shrink-0 font-mono-tech tabular-nums">
                            <span className="text-[11px] text-ink-muted line-through">
                              {formatARS(item.precioBase)}
                            </span>
                            <strong className="text-primary">
                              <AnimatedNumber
                                value={applyDiscount(item.precioBase, safePct)}
                                format={formatARS}
                                durationMs={200}
                              />
                            </strong>
                          </span>
                        </li>
                      ))}
                    </ul>

                    {selectedProductsList.length > 4 && (
                      <p className="text-[11.5px] text-ink-muted">
                        + {selectedProductsList.length - 4} productos adicionales incluidos en el
                        lote.
                      </p>
                    )}

                    <div className="rounded-xl bg-surface p-3 border border-outline-variant/80 flex items-center justify-between gap-2 text-xs">
                      <span className="text-ink-muted">Ahorro unitario acumulado</span>
                      <AnimatedNumber
                        value={totalUnitSavingsSelected}
                        format={(v) => `- ${formatARS(v)}`}
                        durationMs={220}
                        className="font-mono-tech font-bold text-success tabular-nums"
                      />
                    </div>
                  </>
                )}
              </div>

              {discountError && (
                <div
                  role="alert"
                  className="px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-error"
                >
                  {discountError}
                </div>
              )}

              {/* Action Buttons */}
              <div className="flex flex-col gap-2.5">
                <button
                  type="button"
                  disabled={savingDiscounts || selectedProductIds.length === 0}
                  onClick={() => void executeBatchDiscount(safePct, selectedProductIds, true)}
                  className="w-full min-h-[46px] px-5 rounded-full bg-ink text-on-primary font-semibold text-sm inline-flex items-center justify-center gap-2 hover:bg-primary active:scale-[0.97] disabled:opacity-45 disabled:hover:bg-ink disabled:active:scale-100 transition-[background-color,transform] duration-150 ease-[var(--ease-out)] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                >
                  {savingDiscounts ? (
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Percent className="w-4 h-4" aria-hidden="true" />
                  )}
                  <span>
                    {selectedProductIds.length > 0
                      ? `Publicar ${safePct}% OFF en ${selectedProductIds.length} ${selectedProductIds.length === 1 ? 'producto' : 'productos'}`
                      : 'Seleccioná productos para aplicar'}
                  </span>
                </button>

                {selectedHaveActiveDiscount && (
                  <button
                    type="button"
                    disabled={savingDiscounts}
                    onClick={() => void executeBatchDiscount(0, selectedProductIds, false)}
                    className="w-full min-h-[40px] px-4 rounded-full border border-outline-variant bg-surface text-xs font-semibold text-ink hover:border-error hover:text-error active:scale-[0.97] transition-[border-color,color,transform] duration-150 cursor-pointer"
                  >
                    Quitar descuento a seleccionados (0%)
                  </button>
                )}

                {stats.discountedCount > 0 && (
                  <button
                    type="button"
                    disabled={savingDiscounts}
                    onClick={() => void handleClearAllStoreDiscounts()}
                    className="pt-1 text-[11.5px] font-medium text-ink-muted hover:text-error underline decoration-outline-variant underline-offset-4 transition-colors cursor-pointer"
                  >
                    Finalizar todas las ofertas activas ({stats.discountedCount})
                  </button>
                )}
              </div>
            </div>

            <div className="h-[3px] w-full cmyk-bar" aria-hidden="true" />
          </div>
        </div>
      ) : (
        /* ===================================================================
           WORKSPACE A: CATALOG ABM VIEW
           =================================================================== */
        <div className="flex flex-col gap-5">
          {/* Unified 3-Cell Workshop Proof Ledger */}
          <div className="rounded-2xl border border-ink/[0.08] bg-surface-lowest shadow-[0_10px_30px_-20px_rgba(14,16,20,0.14)] overflow-hidden">
            <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-outline-variant/80">
              <div className="px-5 py-4.5 flex items-center justify-between gap-3">
                <div>
                  <span className="text-xs font-medium text-ink-muted">Catálogo activo</span>
                  <div className="font-mono-tech text-2xl font-bold text-ink tabular-nums mt-0.5">
                    {stats.activeCount}
                    <span className="text-sm font-normal text-ink-muted"> / {stats.totalCount}</span>
                  </div>
                </div>
                <Package className="w-4.5 h-4.5 text-ink-muted shrink-0" aria-hidden="true" />
              </div>

              <button
                type="button"
                onClick={() => openDiscountsWorkbench()}
                className="px-5 py-4.5 flex items-center justify-between gap-3 text-left hover:bg-surface/80 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ink"
              >
                <div>
                  <span className="text-xs font-medium text-ink-muted">Piezas en descuento</span>
                  <div className="font-mono-tech text-2xl font-bold text-primary tabular-nums mt-0.5">
                    {stats.discountedCount}
                  </div>
                </div>
                <span className="px-3 py-1 rounded-full bg-primary-container text-on-primary-container text-xs font-semibold">
                  Configurar %
                </span>
              </button>

              <div className="px-5 py-4.5 flex items-center justify-between gap-3">
                <div>
                  <span className="text-xs font-medium text-ink-muted">Stock en taller</span>
                  <div className="font-mono-tech text-2xl font-bold text-ink tabular-nums mt-0.5">
                    {stats.totalStock}{' '}
                    <span className="text-xs font-normal text-ink-muted">u.</span>
                  </div>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold tabular-nums ${
                    stats.lowStockVariants > 0
                      ? 'bg-amber-50 text-amber-800 ring-1 ring-amber-200/80'
                      : 'bg-success-container text-success'
                  }`}
                >
                  {stats.lowStockVariants > 0
                    ? `${stats.lowStockVariants} var. stock bajo`
                    : 'Stock al día'}
                </span>
              </div>
            </div>
            <div className="h-[2.5px] w-full cmyk-bar" aria-hidden="true" />
          </div>

          {/* Search & Filter Toolbar */}
          <div className="rounded-2xl bg-surface-lowest border border-ink/[0.08] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="relative flex-1 min-w-0">
              <Search
                className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Buscar productos"
                placeholder="Buscar por nombre, código, especificación o variante…"
                className="w-full h-10 pl-10 pr-3 rounded-xl border border-outline-variant bg-surface text-sm text-ink placeholder:text-outline focus:bg-surface-lowest focus-visible:border-ink focus-visible:ring-2 focus-visible:ring-primary/15 focus-visible:outline-none transition-[border-color,background-color,box-shadow] duration-150"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: 'all', label: 'Todos' },
                  { id: 'discounted', label: `En oferta (${stats.discountedCount})` },
                  { id: 'active', label: 'Activos' },
                  { id: 'inactive', label: 'Baja lógica' },
                ] as const
              ).map((pill) => {
                const active = statusFilter === pill.id;
                return (
                  <button
                    key={pill.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setStatusFilter(pill.id)}
                    className={`h-9 px-3.5 rounded-full text-xs font-semibold border active:scale-[0.97] transition-[background-color,border-color,color,transform] duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                      active
                        ? 'bg-ink text-on-primary border-ink'
                        : 'bg-surface border-outline-variant text-ink-muted hover:border-ink hover:text-ink'
                    }`}
                  >
                    {pill.label}
                  </button>
                );
              })}

              <select
                aria-label="Filtrar por categoría"
                value={categoryFilter}
                onChange={(e) =>
                  setCategoryFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))
                }
                className="h-9 px-3.5 rounded-xl border border-outline-variant bg-surface text-ink text-xs font-semibold cursor-pointer focus-visible:border-ink focus-visible:ring-2 focus-visible:ring-primary/15 focus-visible:outline-none"
              >
                <option value="all">Todas las categorías</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id} className="bg-surface-lowest text-ink">
                    {c.nombre}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Products ABM Table */}
          <div className="rounded-2xl bg-surface-lowest border border-ink/[0.08] shadow-[0_10px_30px_-20px_rgba(14,16,20,0.14)] overflow-hidden">
            {loading ? (
              <div className="py-16 flex items-center justify-center gap-2 text-ink-muted">
                <Loader2 className="w-5 h-5 animate-spin text-primary" aria-hidden="true" />
                <span className="text-sm font-medium">Cargando catálogo de productos…</span>
              </div>
            ) : filteredProducts.length === 0 ? (
              <div className="py-14 px-6 text-center flex flex-col items-center gap-2.5">
                <Package className="w-7 h-7 text-ink-muted" aria-hidden="true" />
                <p className="font-display text-base font-bold text-ink">
                  No encontramos productos con ese filtro
                </p>
                <p className="text-xs text-ink-muted max-w-sm">
                  Probá limpiando la búsqueda o agregá una nueva pieza con el botón superior.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm border-collapse">
                  <thead>
                    <tr className="border-b border-outline-variant bg-surface text-xs font-semibold text-ink-muted">
                      <th className="py-3 px-4">Producto</th>
                      <th className="py-3 px-4">Categoría</th>
                      <th className="py-3 px-4">Precio tienda</th>
                      <th className="py-3 px-4">Variantes y stock</th>
                      <th className="py-3 px-4">Estado</th>
                      <th className="py-3 px-4 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant/70">
                    {filteredProducts.map((p) => (
                      <tr
                        key={p.id}
                        className={
                          !p.activo
                            ? 'opacity-60 bg-surface-low/40'
                            : 'hover:bg-surface/60 transition-colors'
                        }
                      >
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3.5 min-w-[220px]">
                              <img
                              src={p.imagen || '/images/product-taza.jpg'}
                              alt={p.alt || p.nombre}
                              width={48}
                              height={48}
                              loading="lazy"
                              className="w-12 h-12 rounded-xl object-cover border border-ink/[0.08] bg-surface-low shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-semibold text-ink">{p.nombre}</span>
                                {p.badge && (
                                  <span className="px-2 py-0.5 rounded-full bg-ink text-on-primary text-[10.5px] font-semibold">
                                    {p.badge}
                                  </span>
                                )}
                              </div>
                              <div className="text-xs text-ink-muted truncate mt-0.5">
                                <span className="font-mono-tech">{p.codigo}</span>
                                {p.spec ? ` · ${p.spec}` : ''}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="py-3.5 px-4 text-xs font-semibold text-ink-muted whitespace-nowrap">
                          {p.categoriaNombre}
                        </td>

                        <td className="py-3.5 px-4 tabular-nums whitespace-nowrap">
                          {p.descuentoPct > 0 ? (
                            <div className="flex flex-col gap-0.5">
                              <div className="inline-flex items-center gap-2">
                                <span className="font-mono-tech text-base font-bold text-primary">
                                  {formatARS(applyDiscount(p.precioBase, p.descuentoPct))}
                                </span>
                                <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white font-mono-tech text-[10.5px] font-semibold">
                                  -{p.descuentoPct}%
                                </span>
                              </div>
                              <span className="font-mono-tech text-xs text-ink-muted line-through">
                                {formatARS(p.precioBase)}
                              </span>
                            </div>
                          ) : (
                            <span className="font-mono-tech text-sm font-semibold text-ink">
                              {formatARS(p.precioBase)}
                            </span>
                          )}
                        </td>

                        <td className="py-3.5 px-4">
                          <div className="flex flex-wrap gap-1.5 min-w-[180px]">
                            {p.variantes.map((v) => (
                              <span
                                key={v.id || v.codigo}
                                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${
                                  v.stock <= 0
                                    ? 'bg-rose-50 border-rose-200 text-rose-700'
                                    : v.stock <= 5
                                      ? 'bg-amber-50 border-amber-200 text-amber-800'
                                      : 'bg-surface border-outline-variant text-ink'
                                }`}
                              >
                                <span>{v.label}:</span>
                                <strong className="font-mono-tech tabular-nums">{v.stock}</strong>
                              </span>
                            ))}
                          </div>
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                              p.activo
                                ? 'bg-success-container text-success'
                                : 'bg-rose-50 text-error ring-1 ring-rose-200/80'
                            }`}
                          >
                            {p.activo ? 'Activo' : 'Baja lógica'}
                          </span>
                        </td>

                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {p.activo && (
                              <button
                                type="button"
                                onClick={() => openDiscountsWorkbench(p)}
                                aria-label={`Configurar descuento de ${p.nombre}`}
                                title="Configurar descuento"
                                className={`h-8 px-3 rounded-full border text-xs font-semibold inline-flex items-center gap-1 active:scale-[0.96] transition-[background-color,border-color,color,transform] duration-150 cursor-pointer ${
                                  p.descuentoPct > 0
                                    ? 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                                    : 'border-outline-variant bg-surface text-ink-muted hover:border-ink hover:text-ink'
                                }`}
                              >
                                <Percent className="w-3 h-3" aria-hidden="true" />
                                <span>{p.descuentoPct > 0 ? `${p.descuentoPct}%` : 'Oferta'}</span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => openEditProductModal(p)}
                              aria-label={`Editar producto ${p.nombre}`}
                              title="Editar producto y stock"
                              className="w-8 h-8 rounded-full border border-outline-variant bg-surface-lowest hover:border-ink text-ink inline-flex items-center justify-center active:scale-[0.94] transition-[border-color,transform] duration-150 cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>

                            <button
                              type="button"
                              onClick={() => handleToggleProductActive(p)}
                              aria-label={`${p.activo ? 'Dar de baja' : 'Reactivar'} producto ${p.nombre}`}
                              title={p.activo ? 'Dar de baja' : 'Reactivar'}
                              className={`w-8 h-8 rounded-full border inline-flex items-center justify-center active:scale-[0.94] transition-[background-color,border-color,transform] duration-150 cursor-pointer ${
                                p.activo
                                  ? 'border-error/30 bg-red-50 text-error hover:bg-red-100'
                                  : 'border-primary/40 bg-primary-container text-primary'
                              }`}
                            >
                              {p.activo ? (
                                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              ) : (
                                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                              )}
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
      )}

      {/* =====================================================================
          MODAL: Crear / Editar Producto (Architectural Studio Sheet)
         ===================================================================== */}
      {abmOpen && (
        <div
          className="fixed inset-0 z-50 bg-ink/55 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="product-abm-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setAbmOpen(false);
          }}
        >
          <div className="w-full max-w-xl rounded-2xl bg-surface-lowest border border-ink/[0.1] shadow-[0_28px_72px_-24px_rgba(14,16,20,0.35)] overflow-hidden max-h-[90vh] flex flex-col animate-toast-enter">
            <div className="h-[3px] w-full cmyk-bar shrink-0" aria-hidden="true" />
            <div className="px-6 py-4 border-b border-outline-variant/80 bg-surface flex items-center justify-between shrink-0">
              <h2
                id="product-abm-title"
                className="font-display text-lg font-bold tracking-[-0.02em] text-ink"
              >
                {editingId ? 'Editar ficha de producto' : 'Alta de nuevo producto'}
              </h2>
              <button
                type="button"
                onClick={() => setAbmOpen(false)}
                aria-label="Cerrar formulario de producto"
                className="w-9 h-9 rounded-full inline-flex items-center justify-center text-ink-muted hover:text-ink hover:bg-surface-container active:scale-[0.94] transition-[color,background-color,transform] duration-150 cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <form
              onSubmit={handleAbmSubmit}
              noValidate
              className="p-6 overflow-y-auto overscroll-contain flex flex-col gap-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="flex flex-col gap-1">
                  <label htmlFor="prod-form-codigo" className="text-xs font-semibold text-ink">
                    Código único *
                  </label>
                  <input
                    id="prod-form-codigo"
                    type="text"
                    required
                    spellCheck={false}
                    disabled={Boolean(editingId)}
                    value={codigo}
                    onChange={(e) => setCodigo(e.target.value)}
                    placeholder="ej: vaso_termico…"
                    className="h-10 px-3 rounded-xl border border-outline-variant bg-surface text-sm font-mono-tech text-ink disabled:opacity-60 focus:bg-surface-lowest focus-visible:border-ink focus-visible:ring-2 focus-visible:ring-primary/15 focus-visible:outline-none transition-[border-color,background-color,box-shadow] duration-150"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="prod-form-nombre" className="text-xs font-semibold text-ink">
                    Nombre del producto *
                  </label>
                  <input
                    id="prod-form-nombre"
                    type="text"
                    required
                    value={nombre}
                    onChange={(e) => setNombre(e.target.value)}
                    placeholder="ej: Vaso térmico acero…"
                    className="h-10 px-3 rounded-xl border border-outline-variant bg-surface text-sm text-ink focus:bg-surface-lowest focus-visible:border-ink focus-visible:ring-2 focus-visible:ring-primary/15 focus-visible:outline-none transition-[border-color,background-color,box-shadow] duration-150"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="flex flex-col gap-1">
                  <label htmlFor="prod-form-cat" className="text-xs font-semibold text-ink">
                    Categoría *
                  </label>
                  <select
                    id="prod-form-cat"
                    value={categoriaId}
                    onChange={(e) => setCategoriaId(Number(e.target.value))}
                    className="h-10 px-3 rounded-xl border border-outline-variant bg-surface text-sm font-medium text-ink focus-visible:border-ink focus-visible:ring-2 focus-visible:ring-primary/15 focus-visible:outline-none"
                  >
                    {categories
                      .filter((c) => c.activo || c.id === categoriaId)
                      .map((c) => (
                        <option key={c.id} value={c.id} disabled={!c.activo} className="bg-surface-lowest text-ink">
                          {c.nombre}
                          {!c.activo ? ' (inactiva)' : ''}
                        </option>
                      ))}
                  </select>
                </div>

                <div className="flex flex-col gap-1">
                  <label htmlFor="prod-form-precio" className="text-xs font-semibold text-ink">
                    Precio lista (ARS) *
                  </label>
                  <input
                    id="prod-form-precio"
                    type="number"
                    min={0}
                    value={precioBase}
                    onChange={(e) => setPrecioBase(e.target.value)}
                    className="h-10 px-3 rounded-xl border border-outline-variant bg-surface font-mono-tech text-sm text-ink tabular-nums focus:bg-surface-lowest focus-visible:border-ink focus-visible:ring-2 focus-visible:ring-primary/15 focus-visible:outline-none transition-[border-color,background-color,box-shadow] duration-150"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="flex flex-col gap-1">
                  <label htmlFor="prod-form-spec" className="text-xs font-semibold text-ink">
                    Especificación técnica
                  </label>
                  <input
                    id="prod-form-spec"
                    type="text"
                    value={spec}
                    onChange={(e) => setSpec(e.target.value)}
                    placeholder="ej: 325 ml · Apta microondas…"
                    className="h-10 px-3 rounded-xl border border-outline-variant bg-surface text-sm text-ink focus:bg-surface-lowest focus-visible:border-ink focus-visible:ring-2 focus-visible:ring-primary/15 focus-visible:outline-none transition-[border-color,background-color,box-shadow] duration-150"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="prod-form-badge" className="text-xs font-semibold text-ink">
                    Etiqueta destacada (opcional)
                  </label>
                  <input
                    id="prod-form-badge"
                    type="text"
                    value={badge}
                    onChange={(e) => setBadge(e.target.value)}
                    placeholder="ej: Nuevo / Más pedido…"
                    className="h-10 px-3 rounded-xl border border-outline-variant bg-surface text-sm text-ink focus:bg-surface-lowest focus-visible:border-ink focus-visible:ring-2 focus-visible:ring-primary/15 focus-visible:outline-none transition-[border-color,background-color,box-shadow] duration-150"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="prod-form-img" className="text-xs font-semibold text-ink">
                  Ruta de imagen (`/images/...` o `https://...`)
                </label>
                <div className="flex items-center gap-2.5">
                  <img
                    src={safeImagePreviewUrl(imagen)}
                    referrerPolicy="no-referrer"
                    alt=""
                    aria-hidden="true"
                    width={40}
                    height={40}
                    className="w-10 h-10 rounded-sm object-cover border border-outline-variant bg-surface-low shrink-0"
                  />
                  <input
                    id="prod-form-img"
                    type="text"
                    spellCheck={false}
                    value={imagen}
                    onChange={(e) => setImagen(e.target.value)}
                    placeholder="/images/product-taza.jpg…"
                    className="flex-1 h-10 px-3 rounded-xl border border-outline-variant bg-surface text-xs font-mono-tech text-ink focus:bg-surface-lowest focus-visible:border-ink focus-visible:ring-2 focus-visible:ring-primary/15 focus-visible:outline-none transition-[border-color,background-color,box-shadow] duration-150"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="prod-form-detalle" className="text-xs font-semibold text-ink">
                  Descripción comercial
                </label>
                <input
                  id="prod-form-detalle"
                  type="text"
                  value={detalle}
                  onChange={(e) => setDetalle(e.target.value)}
                  placeholder="Breve descripción del material y terminación…"
                  className="h-10 px-3 rounded-sm border border-outline-variant bg-surface text-sm text-ink focus:bg-surface-lowest focus:border-ink focus:outline-none"
                />
              </div>

              {/* Variants & Stock with explicit column labels */}
              <div className="flex flex-col gap-2 pt-1 border-t border-outline-variant">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-ink">Variantes y Stock *</span>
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
                    className="text-xs font-semibold text-primary hover:underline cursor-pointer"
                  >
                    + Agregar variante
                  </button>
                </div>

                <div className="grid grid-cols-12 gap-2 px-2 text-[11px] font-medium text-ink-muted">
                  <span className="col-span-3">Código</span>
                  <span className="col-span-4">Nombre visible</span>
                  <span className="col-span-2">Recargo ($)</span>
                  <span className="col-span-3">Stock (u.)</span>
                </div>

                <div className="flex flex-col gap-2">
                  {variantes.map((v, idx) => (
                    <div
                      key={v.id || idx}
                      className="grid grid-cols-12 gap-2 items-center p-2.5 rounded-xl bg-surface border border-outline-variant"
                    >
                      <input
                        type="text"
                        disabled={Boolean(v.id)}
                        spellCheck={false}
                        value={v.codigo}
                        onChange={(e) =>
                          setVariantes((prev) =>
                            prev.map((it, i) => (i === idx ? { ...it, codigo: e.target.value } : it)),
                          )
                        }
                        aria-label="Código de variante"
                        placeholder="código…"
                        className="col-span-3 h-8 px-2 rounded-xs border border-outline-variant bg-surface-lowest text-xs font-mono-tech disabled:opacity-60"
                      />
                      <input
                        type="text"
                        value={v.label}
                        onChange={(e) =>
                          setVariantes((prev) =>
                            prev.map((it, i) => (i === idx ? { ...it, label: e.target.value } : it)),
                          )
                        }
                        aria-label="Nombre de variante"
                        placeholder="Nombre…"
                        className="col-span-4 h-8 px-2 rounded-xs border border-outline-variant bg-surface-lowest text-xs"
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
                        aria-label="Recargo en pesos"
                        placeholder="0"
                        className="col-span-2 h-8 px-2 rounded-xs border border-outline-variant bg-surface-lowest font-mono-tech text-xs tabular-nums"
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
                        aria-label="Stock disponible"
                        placeholder="0"
                        className={`${!v.id && variantes.length > 1 ? 'col-span-2' : 'col-span-3'} h-8 px-2 rounded-xs border border-outline-variant bg-surface-lowest font-mono-tech text-xs font-semibold tabular-nums`}
                      />
                      {!v.id && variantes.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setVariantes((prev) => prev.filter((_, i) => i !== idx))}
                          aria-label="Quitar variante"
                          title="Quitar variante"
                          className="col-span-1 h-8 rounded-xs border border-outline-variant bg-surface-lowest text-ink-muted hover:text-error inline-flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {abmError && (
                <div
                  role="alert"
                  className="px-3.5 py-2.5 rounded-sm bg-red-50 border border-red-200 text-xs font-semibold text-error"
                >
                  {abmError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-outline-variant/80">
                <button
                  type="button"
                  onClick={() => setAbmOpen(false)}
                  className="h-10 px-4.5 rounded-full border border-outline-variant text-xs sm:text-sm font-semibold text-ink hover:border-ink active:scale-[0.97] transition-[border-color,transform] duration-150 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingAbm}
                  className="h-10 px-5 rounded-full bg-ink text-on-primary text-xs sm:text-sm font-semibold inline-flex items-center gap-2 hover:bg-primary active:scale-[0.97] disabled:opacity-60 disabled:active:scale-100 transition-[background-color,transform] duration-150 ease-[var(--ease-out)] cursor-pointer"
                >
                  {savingAbm ? (
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Save className="w-4 h-4" aria-hidden="true" />
                  )}
                  <span>Guardar producto</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </PanelShell>
  );
}
