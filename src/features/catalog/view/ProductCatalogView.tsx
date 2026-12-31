import { ArrowUpRight, ArrowLeft, ArrowRight } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { initRailKeyboard, scrollRail } from '@shared/lib/storefrontMotion';
import { useCatalogController } from '../controller/useCatalogController';
import ProductCard from './ProductCard';

const FEATURED_LIMIT = 6;

export default function ProductCatalogView() {
  const { cards, totalProducts, selectVariant, addProduct } = useCatalogController({
    syncUrl: false,
  });

  const featuredCards = cards.slice(0, FEATURED_LIMIT);
  const rail = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: true, end: false });
  useEffect(() => {
    const el = rail.current;
    if (!el) return;
    const cleanupKeyboard = initRailKeyboard(el);
    const update = () => {
      const start = el.scrollLeft <= 2;
      const end = el.scrollLeft + el.clientWidth >= el.scrollWidth - 2;
      setEdges(prev => prev.start === start && prev.end === end ? prev : { start, end });
    };
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null;
    observer?.observe(el);
    Array.from(el.children).forEach(child => observer?.observe(child));
    el.addEventListener('scroll', update, { passive: true });
    update();
    return () => { cleanupKeyboard(); observer?.disconnect(); el.removeEventListener('scroll', update); };
  }, [featuredCards.length]);

  return (
    <section id="productos" className="pf-featured max-w-[1280px] mx-auto px-5 sm:px-6 lg:px-8 py-16 md:py-24">
      {/* Editorial Section Header + Direct Full Catalog Link */}
      <div data-pf-reveal className="mb-6 sm:mb-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-[clamp(1.85rem,3.4vw,2.6rem)] leading-[1.06] font-bold tracking-[-0.03em] text-ink text-balance">
            Productos destacados
          </h2>
          <p className="text-[15px] sm:text-base text-ink-muted mt-2.5 max-w-[54ch] leading-relaxed text-pretty">
            Descubrí nuestras piezas más elegidas. Deslizá para explorar y elegí cómo personalizarlas.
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

      <div className="pf-rail-tools">
        <span>Explorá con las flechas</span>
        <div>
          <button type="button" aria-label="Productos anteriores" aria-controls="featured-rail" disabled={edges.start} onClick={() => rail.current && scrollRail(rail.current, -1)}><ArrowLeft size={20} aria-hidden="true" /></button>
          <button type="button" aria-label="Productos siguientes" aria-controls="featured-rail" disabled={edges.end} onClick={() => rail.current && scrollRail(rail.current, 1)}><ArrowRight size={20} aria-hidden="true" /></button>
        </div>
      </div>
      <div ref={rail} id="featured-rail" className="pf-featured-rail pf-scroll-rail no-scrollbar" tabIndex={0} role="region" aria-label="Productos destacados; desplazamiento horizontal">
        {featuredCards.map((card) => (
          <div className="pf-rail-card" key={card.product.id}>
            <ProductCard
              product={card.product}
              activeVariant={card.activeVariant}
              displayPrice={card.displayPrice}
              isJustAdded={card.isJustAdded}
              onSelectVariant={selectVariant}
              onAdd={addProduct}
            />
          </div>
        ))}
      </div>
    </section>
  );
}
