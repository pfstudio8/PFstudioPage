import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { addToCart } from '@features/cart';
import { applyDiscount } from '@shared/lib/format';
import { catalogQueryTerms, indexCatalogFields, matchesIndexedCatalog } from '@shared/lib/catalogSearch';
import { loadPublicCatalog } from '@shared/lib/publicCatalog';
import {
  CATEGORY_LABELS,
  FILTER_TABS,
  findProductById,
  findVariantById,
  getVariantUnitPrice,
  PRODUCTS,
  type CatalogCategoryTab,
  type CatalogFilter,
  type Product,
  type ProductVariant,
} from '../model/product.model';

export type CatalogSort = 'destacados' | 'precio-asc' | 'precio-desc' | 'nombre';

const VALID_SORTS = new Set<CatalogSort>(['destacados', 'precio-asc', 'precio-desc', 'nombre']);

interface ProductCardViewModel {
  product: Product;
  activeVariant: ProductVariant;
  displayPrice: number;
  isJustAdded: boolean;
}

const DEFAULT_CATEGORY_TABS: CatalogCategoryTab[] = FILTER_TABS.map((code) => ({
  codigo: code,
  nombre: CATEGORY_LABELS[code] || code,
}));

export function useCatalogController({ syncUrl = true }: { syncUrl?: boolean } = {}) {
  const [products, setProducts] = useState<Product[]>(PRODUCTS);
  const [categoryTabs, setCategoryTabs] = useState<CatalogCategoryTab[]>(DEFAULT_CATEGORY_TABS);
  const [activeFilter, setActiveFilter] = useState<CatalogFilter>('todos');
  const [searchQuery, setSearchQueryState] = useState('');
  const [sortBy, setSortBy] = useState<CatalogSort>('destacados');
  const [selectedVariants, setSelectedVariants] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    for (const product of PRODUCTS) {
      initial[product.id] = product.variantes[0].id;
    }
    return initial;
  });
  const [recentlyAddedId, setRecentlyAddedId] = useState<string | null>(null);
  const selectedVariantsRef = useRef(selectedVariants);
  selectedVariantsRef.current = selectedVariants;
  const addedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (addedTimerRef.current) clearTimeout(addedTimerRef.current);
    };
  }, []);

  const syncCatalogUrl = useCallback(
    (nextCategory: CatalogFilter, nextQuery: string, nextSort: CatalogSort) => {
      if (!syncUrl || typeof window === 'undefined') return;
      const url = new URL(window.location.href);
      if (nextCategory === 'todos') {
        url.searchParams.delete('categoria');
      } else {
        url.searchParams.set('categoria', nextCategory);
      }
      const trimmed = nextQuery.trim();
      if (trimmed) {
        url.searchParams.set('q', trimmed);
      } else {
        url.searchParams.delete('q');
      }
      if (nextSort === 'destacados') {
        url.searchParams.delete('orden');
      } else {
        url.searchParams.set('orden', nextSort);
      }
      url.searchParams.delete('modo');
      window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
    },
    [syncUrl],
  );

  useEffect(() => {
    if (typeof window === 'undefined' || !syncUrl) return;

    function readFromLocation() {
      const params = new URLSearchParams(window.location.search);
      const urlCategory = params.get('categoria') || 'todos';
      const urlQuery = params.get('q') || '';
      const rawSort = params.get('orden') as CatalogSort | null;
      const urlSort: CatalogSort = rawSort && VALID_SORTS.has(rawSort) ? rawSort : 'destacados';
      setActiveFilter(urlCategory);
      setSearchQueryState(urlQuery);
      setSortBy(urlSort);
    }

    readFromLocation();
    window.addEventListener('popstate', readFromLocation);
    return () => {
      window.removeEventListener('popstate', readFromLocation);
    };
  }, [syncUrl]);

  const handleSetActiveFilter = useCallback(
    (nextCategory: CatalogFilter) => {
      setActiveFilter(nextCategory);
      syncCatalogUrl(nextCategory, searchQuery, sortBy);
    },
    [searchQuery, sortBy, syncCatalogUrl],
  );

  const handleSetSearchQuery = useCallback(
    (nextQuery: string) => {
      setSearchQueryState(nextQuery);
      syncCatalogUrl(activeFilter, nextQuery, sortBy);
    },
    [activeFilter, sortBy, syncCatalogUrl],
  );

  const handleSetSortBy = useCallback(
    (nextSort: CatalogSort) => {
      setSortBy(nextSort);
      syncCatalogUrl(activeFilter, searchQuery, nextSort);
    },
    [activeFilter, searchQuery, syncCatalogUrl],
  );

  const clearFilters = useCallback(() => {
    setActiveFilter('todos');
    setSearchQueryState('');
    setSortBy('destacados');
    syncCatalogUrl('todos', '', 'destacados');
  }, [syncCatalogUrl]);

  useEffect(() => {
    let active = true;
    loadPublicCatalog()
      .then((res) => {
        if (!active) return;
        if (Array.isArray(res.categories)) {
          setCategoryTabs([
            { codigo: 'todos', nombre: 'Todos' },
            ...res.categories.map((c) => ({ codigo: c.codigo, nombre: c.nombre })),
          ]);
        }

        const mapped: Product[] = res.products
          .filter((p) => Array.isArray(p.variantes) && p.variantes.length > 0)
          .map((p) => {
            const primaryImage = p.imagen || '/images/product-taza.jpg';
            const fallbackGallery = findProductById(p.codigo)?.imagenes ?? [];
            const gallery = Array.from(new Set([primaryImage, ...fallbackGallery]));
            return {
              id: p.codigo,
              nombre: p.nombre,
              categoria: p.categoriaCodigo,
              detalle: p.detalle,
              spec: p.spec,
              precioBase: p.precioBase,
              descuentoPct: Number(p.descuentoPct || 0),
              badge: p.badge,
              imagen: primaryImage,
              imagenes: gallery,
              alt: p.alt || p.nombre,
              variantes: p.variantes.map((v) => ({
                id: v.codigo,
                label: v.label,
                extraPrice: v.extraPrice,
                stock: v.stock,
              })),
            };
          });
        setProducts(mapped);
        setSelectedVariants((prev) => Object.fromEntries(mapped.map(p => [
          p.id,
          p.variantes.some(v => v.id === prev[p.id]) ? prev[p.id] : p.variantes[0].id,
        ])));
      })
      .catch(() => {
        // Keep static fallback catalog if API is unavailable
      });
    return () => { active = false; };
  }, []);

  const categoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    counts.set('todos', products.length);
    for (const p of products) {
      counts.set(p.categoria, (counts.get(p.categoria) || 0) + 1);
    }
    return counts;
  }, [products]);

  const countByCategory = useCallback(
    (filter: CatalogFilter): number => categoryCounts.get(filter) ?? 0,
    [categoryCounts],
  );

  const searchIndex = useMemo(() => {
    const labels = new Map(categoryTabs.map(tab => [tab.codigo, tab.nombre]));
    return new Map(products.map(product => [product.id, indexCatalogFields([
      product.nombre, product.spec, product.detalle, product.badge || '',
      labels.get(product.categoria) || CATEGORY_LABELS[product.categoria] || product.categoria,
      ...product.variantes.map(v => v.label),
    ])]));
  }, [products, categoryTabs]);

  const sortedProducts = useMemo(() => {
    const terms = catalogQueryTerms(searchQuery);
    const filtered = products.filter(product =>
      (activeFilter === 'todos' || product.categoria === activeFilter) &&
      matchesIndexedCatalog(searchIndex.get(product.id) ?? '', terms),
    );

    return filtered.sort((a, b) => {
      if (sortBy === 'precio-asc' || sortBy === 'precio-desc') {
        const difference = applyDiscount(a.precioBase, a.descuentoPct || 0) - applyDiscount(b.precioBase, b.descuentoPct || 0);
        return sortBy === 'precio-asc' ? difference : -difference;
      }
      if (sortBy === 'nombre') return a.nombre.localeCompare(b.nombre, 'es');
      const aScore = a.badge || (a.descuentoPct ?? 0) > 0 ? 1 : 0;
      const bScore = b.badge || (b.descuentoPct ?? 0) > 0 ? 1 : 0;
      return bScore - aScore;
    });
  }, [products, activeFilter, searchQuery, sortBy, searchIndex]);

  const activeCategoryName = useMemo(
    () =>
      categoryTabs.find((tab) => tab.codigo === activeFilter)?.nombre ||
      CATEGORY_LABELS[activeFilter] ||
      'Catálogo',
    [categoryTabs, activeFilter],
  );

  const cards: ProductCardViewModel[] = useMemo(
    () =>
      sortedProducts.map((product) => {
        const activeVariantId = selectedVariants[product.id] ?? product.variantes[0].id;
        const activeVariant = findVariantById(product, activeVariantId);
        const displayPrice = getVariantUnitPrice(product, activeVariant);

        return {
          product,
          activeVariant,
          displayPrice,
          isJustAdded: recentlyAddedId === product.id,
        };
      }),
    [sortedProducts, selectedVariants, recentlyAddedId],
  );

  const selectVariant = useCallback((productId: string, variantId: string) => {
    setSelectedVariants((prev) => ({ ...prev, [productId]: variantId }));
  }, []);

  const addProduct = useCallback((product: Product) => {
    const variantId = selectedVariantsRef.current[product.id] ?? product.variantes[0].id;
    const activeVariant = findVariantById(product, variantId);
    addToCart(product.id, activeVariant.id, {
      nombre: product.nombre,
      imagen: product.imagen,
      variantLabel: activeVariant.label,
      unitPrice: getVariantUnitPrice(product, activeVariant),
    });
    setRecentlyAddedId(product.id);
    if (addedTimerRef.current) clearTimeout(addedTimerRef.current);
    addedTimerRef.current = setTimeout(() => {
      setRecentlyAddedId((current) => (current === product.id ? null : current));
    }, 1100);
  }, []);

  return {
    categoryTabs,
    activeFilter,
    activeCategoryName,
    searchQuery,
    sortBy,
    totalProducts: products.length,
    cards,
    countByCategory,
    setActiveFilter: handleSetActiveFilter,
    setSearchQuery: handleSetSearchQuery,
    setSortBy: handleSetSortBy,
    clearFilters,
    selectVariant,
    addProduct,
  };
}
