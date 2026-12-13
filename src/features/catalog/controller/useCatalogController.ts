import { useEffect, useState } from 'react';
import { addToCart } from '@features/cart';
import { apiFetch } from '@shared/lib/api';
import { applyDiscount, getTransferPrice } from '@shared/lib/format';
import {
  CATEGORY_LABELS,
  FILTER_TABS,
  findVariantById,
  getVariantUnitPrice,
  PRODUCTS,
  type CatalogCategoryTab,
  type CatalogFilter,
  type Product,
  type ProductVariant,
} from '../model/product.model';

export interface ProductCardViewModel {
  product: Product;
  activeVariant: ProductVariant;
  retailPrice: number;
  displayPrice: number;
  transferPrice: number;
  isJustAdded: boolean;
}

interface ApiCategoryPayload {
  codigo: string;
  nombre: string;
}

interface ApiProductPayload {
  codigo: string;
  nombre: string;
  categoriaCodigo: string;
  detalle: string;
  spec: string;
  precioBase: number;
  badge: string | null;
  imagen: string;
  alt: string;
  variantes: { codigo: string; label: string; extraPrice: number; stock?: number }[];
}

const DEFAULT_CATEGORY_TABS: CatalogCategoryTab[] = FILTER_TABS.map((code) => ({
  codigo: code,
  nombre: CATEGORY_LABELS[code] || code,
}));

export function useCatalogController() {
  const [products, setProducts] = useState<Product[]>(PRODUCTS);
  const [categoryTabs, setCategoryTabs] = useState<CatalogCategoryTab[]>(DEFAULT_CATEGORY_TABS);
  const [activeFilter, setActiveFilter] = useState<CatalogFilter>('todos');
  const [wholesaleView, setWholesaleView] = useState(false);
  const [selectedVariants, setSelectedVariants] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    for (const product of PRODUCTS) {
      initial[product.id] = product.variantes[0].id;
    }
    return initial;
  });
  const [recentlyAddedId, setRecentlyAddedId] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const urlCategory = params.get('categoria');
    const urlMode = params.get('modo');
    if (urlCategory) {
      setActiveFilter(urlCategory);
    }
    if (urlMode === 'mayorista') {
      setWholesaleView(true);
    }
  }, []);

  function syncCatalogUrl(nextCategory: CatalogFilter, nextWholesale: boolean) {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (nextCategory === 'todos') {
      url.searchParams.delete('categoria');
    } else {
      url.searchParams.set('categoria', nextCategory);
    }
    if (nextWholesale) {
      url.searchParams.set('modo', 'mayorista');
    } else {
      url.searchParams.delete('modo');
    }
    window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
  }

  function handleSetActiveFilter(nextCategory: CatalogFilter) {
    setActiveFilter(nextCategory);
    syncCatalogUrl(nextCategory, wholesaleView);
  }

  function handleSetWholesaleView(nextWholesale: boolean) {
    setWholesaleView(nextWholesale);
    syncCatalogUrl(activeFilter, nextWholesale);
  }

  useEffect(() => {
    apiFetch<{ categories?: ApiCategoryPayload[]; products: ApiProductPayload[] }>('/api/catalog')
      .then((res) => {
        if (Array.isArray(res.categories) && res.categories.length > 0) {
          setCategoryTabs([
            { codigo: 'todos', nombre: 'Todos' },
            ...res.categories.map((c) => ({ codigo: c.codigo, nombre: c.nombre })),
          ]);
        }

        if (!Array.isArray(res.products) || res.products.length === 0) return;
        const mapped: Product[] = res.products
          .filter((p) => Array.isArray(p.variantes) && p.variantes.length > 0)
          .map((p) => ({
            id: p.codigo,
            nombre: p.nombre,
            categoria: p.categoriaCodigo,
            detalle: p.detalle,
            spec: p.spec,
            precioBase: p.precioBase,
            badge: p.badge,
            imagen: p.imagen || '/images/product-taza.jpg',
            alt: p.alt || p.nombre,
            variantes: p.variantes.map((v) => ({
              id: v.codigo,
              label: v.label,
              extraPrice: v.extraPrice,
              stock: v.stock,
            })),
          }));
        if (mapped.length > 0) {
          setProducts(mapped);
          setSelectedVariants((prev) => {
            const next = { ...prev };
            for (const p of mapped) {
              if (!next[p.id]) next[p.id] = p.variantes[0].id;
            }
            return next;
          });
        }
      })
      .catch(() => {
        // Keep static fallback catalog if API is unavailable
      });
  }, []);

  const filteredProducts =
    activeFilter === 'todos'
      ? products
      : products.filter((product) => product.categoria === activeFilter);

  function countByCategory(filter: CatalogFilter): number {
    return filter === 'todos'
      ? products.length
      : products.filter((p) => p.categoria === filter).length;
  }

  const cards: ProductCardViewModel[] = filteredProducts.map((product) => {
    const activeVariantId = selectedVariants[product.id] ?? product.variantes[0].id;
    const activeVariant = findVariantById(product, activeVariantId);
    const retailPrice = getVariantUnitPrice(product, activeVariant);
    const displayPrice = wholesaleView ? applyDiscount(retailPrice, 15) : retailPrice;
    const transferPrice = getTransferPrice(displayPrice);

    return {
      product,
      activeVariant,
      retailPrice,
      displayPrice,
      transferPrice,
      isJustAdded: recentlyAddedId === product.id,
    };
  });

  function selectVariant(productId: string, variantId: string) {
    setSelectedVariants((prev) => ({ ...prev, [productId]: variantId }));
  }

  function addProduct(product: Product) {
    const variantId = selectedVariants[product.id] ?? product.variantes[0].id;
    const activeVariant = findVariantById(product, variantId);
    addToCart(product.id, activeVariant.id, {
      nombre: product.nombre,
      imagen: product.imagen,
      variantLabel: activeVariant.label,
      unitPrice: getVariantUnitPrice(product, activeVariant),
    });
    setRecentlyAddedId(product.id);
    setTimeout(() => {
      setRecentlyAddedId((current) => (current === product.id ? null : current));
    }, 1100);
  }

  return {
    categoryTabs,
    activeFilter,
    wholesaleView,
    cards,
    countByCategory,
    setActiveFilter: handleSetActiveFilter,
    setWholesaleView: handleSetWholesaleView,
    selectVariant,
    addProduct,
  };
}
