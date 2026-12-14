import { Check, Plus } from 'lucide-react';
import { formatARS } from '@shared/lib/format';
import type { Product, ProductVariant } from '../model/product.model';

interface ProductCardProps {
  product: Product;
  activeVariant: ProductVariant;
  displayPrice: number;
  transferPrice: number;
  isJustAdded: boolean;
  onSelectVariant: (productId: string, variantId: string) => void;
  onAdd: (product: Product) => void;
}

export default function ProductCard({
  product,
  activeVariant,
  displayPrice,
  transferPrice,
  isJustAdded,
  onSelectVariant,
  onAdd,
}: ProductCardProps) {
  return (
    <article className="group bg-surface-lowest border border-outline-variant rounded-sm overflow-hidden flex flex-col">
      {/* Clean Studio Specimen Frame */}
      <div className="relative w-full aspect-[4/3] bg-surface-low border-b border-outline-variant overflow-hidden">
        <img
          src={product.imagen}
          width={1200}
          height={896}
          alt={product.alt}
          loading="lazy"
          decoding="async"
          className="w-full h-full object-cover block transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.03]"
        />
        {product.badge && (
          <span className="absolute top-3 left-3 inline-flex items-center px-2.5 py-1 rounded-xs bg-surface-lowest/95 border border-outline-variant text-ink text-[11px] font-semibold">
            {product.badge}
          </span>
        )}
      </div>

      {/* Spec Sheet Body */}
      <div className="p-5 flex flex-col gap-4 flex-1">
        <div className="min-w-0">
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="font-display text-[17px] font-bold tracking-[-0.015em] text-ink leading-snug">
              {product.nombre}
            </h3>
            <span className="font-display text-lg font-bold text-ink tabular-nums shrink-0">
              {formatARS(displayPrice)}
            </span>
          </div>
          <p className="text-xs font-medium text-ink-muted mt-1">{product.spec}</p>
          <p className="text-[13px] sm:text-sm text-ink-muted mt-2 leading-relaxed text-pretty">
            {product.detalle}
          </p>
        </div>

        {/* Hairline Variant Chips */}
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
                className={`px-2.5 py-1 rounded-xs text-xs font-medium border transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                  selected
                    ? 'bg-ink text-on-primary border-ink'
                    : 'bg-surface text-ink-muted border-outline-variant hover:border-ink hover:text-ink'
                }`}
              >
                {variant.label}
              </button>
            );
          })}
        </div>

        {/* Footer Action */}
        <div className="mt-auto pt-4 border-t border-outline-variant flex flex-col gap-3">
          <div className="flex items-center justify-between text-xs">
            <span className="text-ink-muted">Abonando por transferencia</span>
            <span className="font-semibold text-success tabular-nums">
              {formatARS(transferPrice)}
            </span>
          </div>

          <button
            type="button"
            onClick={() => onAdd(product)}
            aria-live="polite"
            className={`w-full inline-flex items-center justify-center gap-2 min-h-[42px] px-4 rounded-sm font-semibold text-sm transition-[background-color,transform] cursor-pointer active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
              isJustAdded
                ? 'bg-success text-on-primary'
                : 'bg-ink text-on-primary hover:bg-primary'
            }`}
          >
            {isJustAdded ? (
              <>
                <Check className="w-4 h-4" aria-hidden="true" />
                <span>Agregado al carrito</span>
              </>
            ) : (
              <>
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Agregar al carrito</span>
              </>
            )}
          </button>
        </div>
      </div>
    </article>
  );
}
