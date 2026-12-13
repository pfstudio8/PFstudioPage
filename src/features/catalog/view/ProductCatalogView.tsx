import { useCatalogController } from '../controller/useCatalogController';
import ProductCard from './ProductCard';

export default function ProductCatalogView() {
  const {
    categoryTabs,
    activeFilter,
    wholesaleView,
    cards,
    countByCategory,
    setActiveFilter,
    setWholesaleView,
    selectVariant,
    addProduct,
  } = useCatalogController();

  return (
    <section id="productos" className="max-w-[1200px] mx-auto px-5 sm:px-6 py-16 md:py-24">
      {/* Section Header + Price Mode Toggle */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-8">
        <div className="min-w-0">
          <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-[-0.025em] text-ink text-balance">
            Elegí qué sublimar
          </h2>
          <p className="text-base text-ink-muted mt-2 max-w-[56ch] text-pretty">
            Seleccioná la variante, sumala al carrito y coordinamos la muestra digital por WhatsApp.
          </p>
        </div>

        {/* Minorista / Mayorista Segmented Control */}
        <div
          className="inline-flex flex-wrap sm:flex-nowrap items-center max-w-full p-1 rounded-xl bg-surface-container border border-outline-variant self-start lg:self-auto"
          role="group"
          aria-label="Modo de visualización de precios"
        >
          <button
            type="button"
            aria-pressed={!wholesaleView}
            onClick={() => setWholesaleView(false)}
            className={`px-3.5 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-bold whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
              !wholesaleView
                ? 'bg-surface-lowest text-ink shadow-xs'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            Por unidad
          </button>
          <button
            type="button"
            aria-pressed={wholesaleView}
            onClick={() => setWholesaleView(true)}
            className={`px-3.5 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-bold whitespace-nowrap transition-colors cursor-pointer inline-flex items-center gap-1.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
              wholesaleView
                ? 'bg-ink text-on-primary shadow-xs'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            <span>Mayorista (10+ u.)</span>
            <span className="px-1.5 py-0.5 rounded-md bg-primary text-on-primary text-[11px] tabular-nums">
              -15%
            </span>
          </button>
        </div>
      </div>

      {/* Category Filter Tabs */}
      <div
        role="tablist"
        aria-label="Filtrar productos por categoría"
        className="flex flex-wrap items-center gap-2 pb-6 mb-8 border-b border-outline-variant/80"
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
              className={`inline-flex items-center gap-2 min-h-[40px] px-4 rounded-lg text-sm font-bold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                isActive
                  ? 'bg-ink text-on-primary'
                  : 'border border-outline-variant bg-surface-lowest text-ink-muted hover:text-ink hover:border-outline'
              }`}
            >
              <span>{tab.nombre}</span>
              <span
                className={`text-xs px-1.5 py-0.5 rounded-md tabular-nums ${
                  isActive ? 'bg-white/15 text-on-primary' : 'bg-surface-low text-ink-muted'
                }`}
              >
                {countByCategory(tab.codigo)}
              </span>
            </button>
          );
        })}
      </div>

      {/* Product Grid */}
      {cards.length === 0 ? (
        <div className="rounded-xl border border-outline-variant bg-surface-lowest p-10 text-center flex flex-col items-center gap-3">
          <p className="font-display text-lg font-bold text-ink">
            No encontramos productos en esta categoría
          </p>
          <p className="text-sm text-ink-muted max-w-md">
            Probá volver al catálogo completo para ver todas las piezas disponibles para sublimar.
          </p>
          <button
            type="button"
            onClick={() => setActiveFilter('todos')}
            className="mt-1 inline-flex items-center justify-center min-h-[42px] px-5 rounded-full bg-primary text-on-primary text-sm font-bold hover:bg-primary-hover transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            Ver todos los productos
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {cards.map((card) => (
            <ProductCard
              key={card.product.id}
              product={card.product}
              activeVariant={card.activeVariant}
              retailPrice={card.retailPrice}
              displayPrice={card.displayPrice}
              transferPrice={card.transferPrice}
              wholesaleView={wholesaleView}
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
