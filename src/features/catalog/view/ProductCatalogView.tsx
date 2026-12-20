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
    <section id="productos" className="max-w-[1280px] mx-auto px-5 sm:px-6 lg:px-8 py-16 md:py-24">
      {/* Editorial Section Header + Direct Full Catalog Link */}
      <div className="mb-10 sm:mb-12 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-[clamp(1.85rem,3.4vw,2.6rem)] leading-[1.06] font-bold tracking-[-0.03em] text-ink text-balance">
            Productos destacados
          </h2>
          <p className="text-[15px] sm:text-base text-ink-muted mt-2.5 max-w-[54ch] leading-relaxed text-pretty">
            Las piezas más pedidas del taller. Elegí tu variante, tocá la foto para ver la ficha o
            sumala directo al carrito.
          </p>
        </div>

        <a
          href="/catalogo"
          className="group inline-flex items-center gap-2 self-start sm:self-end min-h-[44px] px-5 rounded-full border border-outline-variant bg-surface-lowest text-xs sm:text-sm font-semibold text-ink hover:border-ink hover:text-primary active:scale-[0.97] transition-[border-color,color,transform] duration-150 ease-[var(--ease-out)] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          <span>Ver catálogo completo</span>
          <span className="font-mono-tech text-[11px] text-ink-muted tabular-nums">
            ({totalProducts})
          </span>
          <ArrowUpRight
            className="w-3.5 h-3.5 shrink-0 transition-transform duration-180 ease-[var(--ease-out)] [@media(hover:hover)_and_(pointer:fine)]:group-hover:translate-x-0.5 [@media(hover:hover)_and_(pointer:fine)]:group-hover:-translate-y-0.5"
            aria-hidden="true"
          />
        </a>
      </div>

      {/* Balanced 3x2 Featured Product Grid aligned flush to 1280px editorial grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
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
