import { Check, ShoppingBag } from 'lucide-react';
import { formatARS } from '@shared/lib/format';
import type { Product, ProductVariant } from '../model/product.model';

interface ProductCardProps {
  product: Product;
  activeVariant: ProductVariant;
  retailPrice: number;
  displayPrice: number;
  transferPrice: number;
  wholesaleView: boolean;
  isJustAdded: boolean;
  onSelectVariant: (productId: string, variantId: string) => void;
  onAdd: (product: Product) => void;
}

export default function ProductCard({
  product,
  activeVariant,
  retailPrice,
  displayPrice,
  transferPrice,
  wholesaleView,
  isJustAdded,
  onSelectVariant,
  onAdd,
}: ProductCardProps) {
  return (
    <article className="bg-surface-lowest border border-outline-variant rounded-xl overflow-hidden flex flex-col">
      {/* Clean Specimen Image Frame */}
      <div className="relative w-full aspect-[4/3] bg-surface-low border-b border-outline-variant/70 overflow-hidden">
        <img
          src={product.imagen}
          width={1200}
          height={896}
          alt={product.alt}
          loading="lazy"
          decoding="async"
          className="w-full h-full object-cover block"
        />
        {product.badge && (
          <span className="absolute top-3 left-3 inline-flex items-center px-2.5 py-1 rounded-md bg-surface-lowest/95 border border-outline-variant/80 text-on-primary-container text-xs font-bold">
            {product.badge}
          </span>
        )}
      </div>

      {/* Product Body */}
      <div className="p-5 flex flex-col gap-4 flex-1">
        <div className="min-w-0">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="font-display text-lg font-bold text-ink leading-snug">
              {product.nombre}
            </h3>
          </div>
          <p className="text-xs font-semibold text-primary mt-0.5">{product.spec}</p>
          <p className="text-sm text-ink-muted mt-1.5 leading-relaxed text-pretty">
            {product.detalle}
          </p>
        </div>

        {/* Variant Selector */}
        <div
          className="flex flex-wrap gap-1.5"
          role="group"
          aria-label={`Opciones de ${product.nombre}`}
        >
          {product.variantes.map((variant) => {
            const selected = variant.id === activeVariant.id;
            return (
              <button
                key={variant.id}
                type="button"
                aria-pressed={selected}
                onClick={() => onSelectVariant(product.id, variant.id)}
                className={`px-2.5 py-1.5 rounded-md text-xs font-semibold border transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                  selected
                    ? 'bg-ink text-on-primary border-ink'
                    : 'bg-surface text-ink-muted border-outline-variant/70 hover:border-outline hover:text-ink'
                }`}
              >
                {variant.label}
              </button>
            );
          })}
        </div>

        {/* Price & Action */}
        <div className="mt-auto pt-4 border-t border-outline-variant/70 flex flex-col gap-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div className="flex items-baseline gap-2 min-w-0">
              <span className="font-display text-2xl font-extrabold text-ink tabular-nums">
                {formatARS(displayPrice)}
              </span>
              {wholesaleView && (
                <span className="text-sm text-ink-muted line-through tabular-nums">
                  {formatARS(retailPrice)}
                </span>
              )}
            </div>
            <span className="text-xs font-bold text-success bg-success-container px-2 py-0.5 rounded-md tabular-nums">
              {formatARS(transferPrice)} transf.
            </span>
          </div>

          <button
            type="button"
            onClick={() => onAdd(product)}
            aria-live="polite"
            className={`w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-full font-bold text-sm transition-[background-color,transform] cursor-pointer active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
              isJustAdded
                ? 'bg-success text-on-primary'
                : 'bg-primary text-on-primary hover:bg-primary-hover'
            }`}
          >
            {isJustAdded ? (
              <>
                <Check className="w-4 h-4" aria-hidden="true" />
                <span>Agregado al carrito</span>
              </>
            ) : (
              <>
                <ShoppingBag className="w-4 h-4" aria-hidden="true" />
                <span>Agregar al carrito</span>
              </>
            )}
          </button>
        </div>
      </div>
    </article>
  );
}
