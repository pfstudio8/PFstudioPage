import { Sparkles } from 'lucide-react';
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
    <section id="productos" className="max-w-[1200px] mx-auto px-5 sm:px-6 py-14 md:py-20">
      {/* Section Header + Price Mode Toggle */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-8">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-primary mb-2">
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            Catálogo personalizable
          </span>
          <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-ink">
            Elegí qué sublimar
          </h2>
          <p className="text-base text-ink-muted mt-1.5 max-w-xl">
            Seleccioná la variante que buscás, sumá al carrito y coordinamos tu diseño por WhatsApp.
          </p>
        </div>

        {/* Minorista / Mayorista Toggle */}
        <div
          className="inline-flex items-center p-1 rounded-full bg-surface-container border border-outline-variant self-start lg:self-auto"
          role="group"
          aria-label="Modo de visualización de precios"
        >
          <button
            type="button"
            onClick={() => setWholesaleView(false)}
            className={`px-4 py-2 rounded-full text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              !wholesaleView
                ? 'bg-surface-lowest text-ink shadow-xs'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            Precio por unidad
          </button>
          <button
            type="button"
            onClick={() => setWholesaleView(true)}
            className={`px-4 py-2 rounded-full text-xs sm:text-sm font-bold transition-all cursor-pointer inline-flex items-center gap-1.5 ${
              wholesaleView
                ? 'bg-ink text-on-primary shadow-xs'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            <span>Mayorista (10+ u.)</span>
            <span className="px-1.5 py-0.5 rounded-full bg-primary text-on-primary text-[11px]">
              -15%
            </span>
          </button>
        </div>
      </div>

      {/* Category Filter Tabs */}
      <div
        role="tablist"
        aria-label="Filtrar productos por categoría"
        className="flex flex-wrap items-center gap-2 mb-8"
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
              className={`inline-flex items-center gap-2 min-h-[42px] px-4 rounded-full text-sm font-bold transition-all cursor-pointer ${
                isActive
                  ? 'bg-primary text-on-primary shadow-xs'
                  : 'border border-outline-variant bg-surface-lowest text-ink hover:bg-surface-container'
              }`}
            >
              <span>{tab.nombre}</span>
              <span
                className={`text-xs px-1.5 py-0.5 rounded-full tabular-nums ${
                  isActive ? 'bg-white/20 text-on-primary' : 'bg-surface-low text-ink-muted'
                }`}
              >
                {countByCategory(tab.codigo)}
              </span>
            </button>
          );
        })}
      </div>

      {/* Product Grid */}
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
    </section>
  );
}
