import { ArrowLeft, MessageCircle, Search, SlidersHorizontal, X } from 'lucide-react';
import { SITE_CONFIG } from '@shared/config/site';
import { buildDirectWhatsAppUrl } from '@shared/lib/whatsapp';
import { useCatalogController, type CatalogSort } from '../controller/useCatalogController';
import ProductCard from './ProductCard';

export default function CatalogPageView() {
  const {
    categoryTabs,
    activeFilter,
    activeCategoryName,
    searchQuery,
    sortBy,
    totalProducts,
    cards,
    countByCategory,
    setActiveFilter,
    setSearchQuery,
    setSortBy,
    clearFilters,
    selectVariant,
    addProduct,
  } = useCatalogController({ syncUrl: true });

  const isFiltered = activeFilter !== 'todos' || searchQuery.trim().length > 0;
  const headingTitle = activeFilter === 'todos' ? 'Catálogo completo' : activeCategoryName;

  const customInquiryUrl = buildDirectWhatsAppUrl(
    activeFilter !== 'todos'
      ? `Hola ${SITE_CONFIG.brandName}, quería consultar por productos personalizados en la categoría ${activeCategoryName}.`
      : `Hola ${SITE_CONFIG.brandName}, estoy buscando un producto personalizado para sublimar.`,
  );

  return (
    <div className="bg-surface min-h-[75vh]">
      {/* Studio Catalog Header */}
      <section className="pf-catalog-masthead bg-gradient-to-r from-[#eff8ff] to-[#cbe8ff]">
        <div className="max-w-[1280px] mx-auto px-5 sm:px-6 lg:px-8 py-8 sm:py-11">
          <div className="flex flex-col gap-5">
            {/* Breadcrumb */}
            <nav aria-label="Ruta de navegación" className="flex items-center gap-2 text-xs text-ink-muted">
              <a
                href="/"
                className="inline-flex items-center gap-1.5 font-medium text-ink-muted hover:text-ink transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
              >
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Inicio</span>
              </a>
              <span aria-hidden="true">/</span>
              <a
                href="/catalogo"
                onClick={(e) => {
                  e.preventDefault();
                  clearFilters();
                }}
                className="font-medium text-ink-muted hover:text-ink transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
              >
                Catálogo
              </a>
              {activeFilter !== 'todos' && (
                <>
                  <span aria-hidden="true">/</span>
                  <span className="font-semibold text-ink">{activeCategoryName}</span>
                </>
              )}
            </nav>

            {/* Title + Live Count */}
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
              <div className="min-w-0">
                <p className="pf-section-kicker">Diseñá algo propio</p>
                <h1 className="font-display text-[clamp(2.15rem,4vw,3.5rem)] leading-[1.06] font-bold tracking-[-0.03em] text-ink text-balance">
                  {headingTitle}
                </h1>
                <p className="text-sm sm:text-base text-ink-muted mt-2 max-w-[54ch] text-pretty">
                  Elegí tu producto y su variante. Antes de imprimir, te enviamos una muestra digital gratis.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 text-xs">
                <span
                  aria-live="polite"
                  aria-atomic="true"
                  className="font-mono-tech px-3.5 py-1.5 rounded-full bg-surface border border-outline-variant text-ink font-medium tabular-nums"
                >
                  {cards.length} de {totalProducts} piezas
                </span>
                <a
                  href="/#empresas"
                  className="font-semibold text-ink underline decoration-outline underline-offset-4 hover:text-primary hover:decoration-primary transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  ¿Comprás por mayor? Hasta 30%&nbsp;OFF
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Controls + Product Grid */}
      <section className="max-w-[1280px] mx-auto px-5 sm:px-6 lg:px-8 py-8 sm:py-10">
        {/* Search & Sort Bar */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 mb-5">
          <div className="relative flex-1 min-w-0">
            <label htmlFor="catalog-search" className="sr-only">
              Buscar productos en el catálogo
            </label>
            <Search
              className="w-4 h-4 text-ink-muted pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              id="catalog-search"
              name="q"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar taza, remera, botella, vinilo…"
              autoComplete="off"
              className="w-full h-11 pl-10 pr-10 rounded-xl border border-outline-variant bg-surface-lowest text-sm text-ink placeholder:text-ink-muted/80 hover:border-outline focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Limpiar búsqueda"
                className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full inline-flex items-center justify-center text-ink-muted hover:text-ink hover:bg-surface active:scale-[0.94] transition-[color,background-color,transform] duration-150 ease-[var(--ease-out)] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <label
              htmlFor="catalog-sort"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-muted whitespace-nowrap"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Ordenar:</span>
            </label>
            <select
              id="catalog-sort"
              name="sort"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as CatalogSort)}
              className="h-11 px-3.5 rounded-xl border border-outline-variant bg-surface-lowest text-sm font-medium text-ink hover:border-ink transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              <option value="destacados" className="bg-surface-lowest text-ink">
                Destacados
              </option>
              <option value="precio-asc" className="bg-surface-lowest text-ink">
                Menor precio
              </option>
              <option value="precio-desc" className="bg-surface-lowest text-ink">
                Mayor precio
              </option>
              <option value="nombre" className="bg-surface-lowest text-ink">
                Nombre A–Z
              </option>
            </select>
          </div>
        </div>

        {/* Dynamic Category Chips Rail (scales to 10+ categories cleanly on mobile & desktop) */}
        <div
          role="group"
          aria-label="Filtrar por categoría"
          className="flex items-center gap-2 overflow-x-auto overscroll-x-contain no-scrollbar pb-2 -mx-5 px-5 sm:mx-0 sm:px-0 sm:flex-wrap mb-8"
        >
          {categoryTabs.map((tab) => {
            const isActive = activeFilter === tab.codigo;
            const count = countByCategory(tab.codigo);
            return (
              <button
                key={tab.codigo}
                type="button"
                aria-pressed={isActive}
                onClick={() => setActiveFilter(tab.codigo)}
                className={`inline-flex items-center gap-2 min-h-[38px] px-3.5 py-1.5 rounded-full text-xs sm:text-[13px] font-semibold whitespace-nowrap border active:scale-[0.97] transition-[background-color,border-color,color,transform] duration-150 ease-[var(--ease-out)] cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                  isActive
                    ? 'bg-primary text-on-primary border-primary'
                    : 'bg-surface-lowest text-ink-muted border-outline-variant hover:border-ink hover:text-ink'
                }`}
              >
                <span>{tab.nombre}</span>
                <span
                  className={`font-mono-tech text-[11px] tabular-nums ${
                    isActive ? 'text-white/75' : 'text-ink-muted'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Product Grid or Thoughtful Empty State */}
        {cards.length === 0 ? (
          <div className="rounded-2xl border border-outline-variant bg-surface-lowest p-10 sm:p-14 text-center flex flex-col items-center gap-3.5">
            <p className="font-display text-xl sm:text-2xl font-bold text-ink text-balance">
              {searchQuery.trim()
                ? `No encontramos piezas para “${searchQuery.trim()}”`
                : `Próximamente más piezas en ${activeCategoryName}`}
            </p>
            <p className="text-sm text-ink-muted max-w-md leading-relaxed text-pretty">
              {searchQuery.trim()
                ? 'Probá con otra palabra o limpiá los filtros para ver todo el catálogo disponible.'
                : `Estamos cargando el catálogo de ${activeCategoryName}. Si ya tenés una idea o necesitás cotizar en este material, escribinos directo por WhatsApp.`}
            </p>
            <div className="mt-2 flex flex-wrap items-center justify-center gap-3">
              {isFiltered && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="inline-flex items-center justify-center min-h-[44px] px-5 rounded-full bg-ink text-on-primary text-sm font-semibold hover:bg-primary active:scale-[0.97] transition-[background-color,transform] duration-150 ease-[var(--ease-out)] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                >
                  Ver todo el catálogo
                </button>
              )}
              <a
                href={customInquiryUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-full border border-outline-variant bg-surface text-ink text-sm font-semibold hover:border-ink active:scale-[0.97] transition-[border-color,transform] duration-150 ease-[var(--ease-out)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
              >
                <MessageCircle className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
                <span>Consultar por WhatsApp</span>
              </a>
            </div>
          </div>
        ) : (
          <div className="pf-catalog-grid grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {cards.map((card) => (
              <ProductCard
                key={card.product.id}
                product={card.product}
                activeVariant={card.activeVariant}
                displayPrice={card.displayPrice}
                isJustAdded={card.isJustAdded}
                onSelectVariant={selectVariant}
                onAdd={addProduct}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
