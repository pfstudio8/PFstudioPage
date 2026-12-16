import { ArrowUpRight } from 'lucide-react';
import { useCatalogController } from '../controller/useCatalogController';
import ProductCard from './ProductCard';

const FEATURED_LIMIT = 6;

export default function ProductCatalogView() {
  const { cards, totalProducts, selectVariant, addProduct } = useCatalogController({
    syncUrl: false,
  });

  const featuredCards = cards.slice(0, FEATURED_LIMIT);

  return (
    <section id="productos" className="max-w-[1280px] mx-auto px-5 sm:px-6 lg:px-8 py-14 md:py-20">
      {/* Editorial Section Header + Direct Full Catalog Link */}
      <div className="mb-8 sm:mb-10 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-3xl sm:text-[40px] leading-[1.08] font-bold tracking-[-0.03em] text-ink text-balance">
            Productos destacados
          </h2>
          <p className="text-[15px] sm:text-base text-ink-muted mt-2 max-w-[52ch] text-pretty">
            Las piezas más pedidas del taller. Elegí tu variante, tocá la foto para ver la ficha o
            sumala directo al carrito.
          </p>
        </div>

        <a
          href="/catalogo"
          className="inline-flex items-center gap-1.5 self-start sm:self-end min-h-[42px] px-4 rounded-sm border border-outline-variant bg-surface-lowest text-xs sm:text-sm font-semibold text-ink hover:border-ink hover:text-primary transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          <span>Ver catálogo completo</span>
          <span className="font-mono-tech text-[11px] text-ink-muted tabular-nums">
            ({totalProducts})
          </span>
          <ArrowUpRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        </a>
      </div>

      {/* Balanced 3x2 Featured Product Grid (6 cards, crisp mid-compact size) */}
      <div className="max-w-[1060px] mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6">
        {featuredCards.map((card) => (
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
    </section>
  );
}
