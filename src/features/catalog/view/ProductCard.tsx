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
    <article className="group bg-surface-lowest border border-outline-variant rounded-2xl p-4 flex flex-col gap-4 shadow-xs hover:shadow-md hover:border-outline transition-all">
      {/* Image Container */}
      <div className="relative w-full aspect-[4/3] rounded-xl bg-surface-low overflow-hidden">
        <img
          src={product.imagen}
          alt={product.alt}
          loading="lazy"
          className="w-full h-full object-cover block group-hover:scale-[1.03] transition-transform duration-300"
        />
        {product.badge && (
          <span className="absolute top-3 left-3 inline-flex items-center px-3 py-1 rounded-full bg-primary-container text-on-primary-container text-xs font-bold shadow-xs">
            {product.badge}
          </span>
        )}
        <span className="absolute bottom-2.5 right-2.5 inline-flex items-center px-2.5 py-1 rounded-full bg-surface-lowest/90 backdrop-blur-xs text-[11px] font-semibold text-ink border border-outline-variant/60">
          {product.spec}
        </span>
      </div>

      {/* Title & Description */}
      <div>
        <h3 className="font-display text-xl font-bold text-ink">{product.nombre}</h3>
        <p className="text-sm text-ink-muted mt-1 leading-relaxed">{product.detalle}</p>
      </div>

      {/* Variant Pills */}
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
              onClick={() => onSelectVariant(product.id, variant.id)}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                selected
                  ? 'bg-ink text-on-primary border-ink'
                  : 'bg-surface-low text-ink-muted border-transparent hover:border-outline-variant hover:text-ink'
              }`}
            >
              {variant.label}
            </button>
          );
        })}
      </div>

      {/* Price & CTA */}
      <div className="mt-auto pt-2 border-t border-outline-variant/60 flex flex-col gap-3">
        <div className="flex items-baseline justify-between gap-2">
          <div className="flex items-baseline gap-2">
            <span className="font-display text-2xl font-extrabold text-ink tabular-nums">
              {formatARS(displayPrice)}
            </span>
            {wholesaleView && (
              <span className="text-sm text-ink-muted line-through tabular-nums">
                {formatARS(retailPrice)}
              </span>
            )}
          </div>
          <span className="text-xs font-bold text-success bg-success-container px-2 py-0.5 rounded-full tabular-nums">
            {formatARS(transferPrice)} transf.
          </span>
        </div>

        <button
          type="button"
          onClick={() => onAdd(product)}
          className={`w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-full font-bold text-sm transition-all cursor-pointer active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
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
    </article>
  );
}
