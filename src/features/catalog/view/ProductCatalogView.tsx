import { useCatalogController } from '../controller/useCatalogController';
import ProductCard from './ProductCard';

export default function ProductCatalogView() {
  const {
    categoryTabs,
    activeFilter,
    cards,
    countByCategory,
    setActiveFilter,
    selectVariant,
    addProduct,
  } = useCatalogController();

  return (
    <section id="productos" className="max-w-[1280px] mx-auto px-5 sm:px-6 lg:px-8 py-16 md:py-24">
      {/* Editorial Section Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 mb-10">
        <div className="min-w-0">
          <h2 className="font-display text-3xl sm:text-[40px] leading-[1.08] font-bold tracking-[-0.03em] text-ink text-balance">
            Catálogo de piezas
          </h2>
          <p className="text-[15px] sm:text-base text-ink-muted mt-2.5 max-w-[52ch] text-pretty">
            Elegí el modelo y su variante, sumalo al carrito y aprobá el montaje digital por WhatsApp.
          </p>
        </div>

        <p className="text-xs sm:text-[13px] text-ink-muted lg:text-right">
          ¿Pedidos mayoristas desde 10 unidades?{' '}
          <a
            href="#empresas"
            className="font-semibold text-ink underline decoration-outline-variant underline-offset-4 hover:text-primary transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          >
            Coordinar por WhatsApp
          </a>
        </p>
      </div>

      {/* Minimalist Architectural Category Tabs */}
      <div
        role="tablist"
        aria-label="Filtrar productos por categoría"
        className="flex items-center gap-6 sm:gap-8 overflow-x-auto border-b border-outline-variant mb-10"
      >
        {categoryTabs.map((tab) => {
          const isActive = activeFilter === tab.codigo;
          return (
            <button
              key={tab.codigo}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveFilter(tab.codigo)}
              className={`inline-flex items-baseline gap-2 pb-3.5 text-sm font-semibold whitespace-nowrap border-b-2 -mb-px transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                isActive
                  ? 'border-ink text-ink'
                  : 'border-transparent text-ink-muted hover:text-ink'
              }`}
            >
              <span>{tab.nombre}</span>
              <span className="text-xs font-medium text-outline tabular-nums">
                {countByCategory(tab.codigo)}
              </span>
            </button>
          );
        })}
      </div>

      {/* Gallery Matrix Product Grid */}
      {cards.length === 0 ? (
        <div className="rounded-sm border border-outline-variant bg-surface-lowest p-12 text-center flex flex-col items-center gap-3">
          <p className="font-display text-lg font-bold text-ink">
            No encontramos productos en esta categoría
          </p>
          <p className="text-sm text-ink-muted max-w-md">
            Probá volver al catálogo completo para ver todas las piezas disponibles para sublimar.
          </p>
          <button
            type="button"
            onClick={() => setActiveFilter('todos')}
            className="mt-2 inline-flex items-center justify-center min-h-[42px] px-5 rounded-sm bg-ink text-on-primary text-sm font-semibold hover:bg-primary transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          >
            Ver todos los productos
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-10">
          {cards.map((card) => (
            <ProductCard
              key={card.product.id}
              product={card.product}
              activeVariant={card.activeVariant}
              displayPrice={card.displayPrice}
              transferPrice={card.transferPrice}
              isJustAdded={card.isJustAdded}
              onSelectVariant={selectVariant}
              onAdd={addProduct}
            />
          ))}
        </div>
      )}
    </section>
  );
}
