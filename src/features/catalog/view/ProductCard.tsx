import { memo, useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Info,
  RotateCcw,
  ShoppingBag,
} from 'lucide-react';
import { SITE_CONFIG } from '@shared/config/site';
import { formatARS } from '@shared/lib/format';
import type { Product, ProductVariant } from '../model/product.model';

interface ProductCardProps {
  product: Product;
  activeVariant: ProductVariant;
  displayPrice: number;
  isJustAdded: boolean;
  onSelectVariant: (productId: string, variantId: string) => void;
  onAdd: (product: Product) => void;
}

function ProductCard({
  product,
  activeVariant,
  displayPrice,
  isJustAdded,
  onSelectVariant,
  onAdd,
}: ProductCardProps) {
  const slides =
    product.imagenes && product.imagenes.length > 0 ? product.imagenes : [product.imagen];
  const hasCarousel = slides.length > 1;
  const [activeSlide, setActiveSlide] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const touchStartX = useRef<number | null>(null);
  const swipedRef = useRef(false);

  const safeIndex = activeSlide < slides.length ? activeSlide : 0;
  const stock = activeVariant.stock;
  const isOutOfStock = stock !== undefined && stock <= 0;
  const isLowStock = stock !== undefined && stock > 0 && stock <= 5;

  useEffect(() => {
    if (!flipped) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setFlipped(false);
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [flipped]);

  function showPrev(e?: React.MouseEvent) {
    e?.stopPropagation();
    setActiveSlide((prev) => (prev - 1 + slides.length) % slides.length);
  }

  function showNext(e?: React.MouseEvent) {
    e?.stopPropagation();
    setActiveSlide((prev) => (prev + 1) % slides.length);
  }

  function handleTouchStart(e: React.TouchEvent<HTMLDivElement>) {
    if (!hasCarousel) return;
    swipedRef.current = false;
    touchStartX.current = e.touches[0]?.clientX ?? null;
  }

  function handleTouchEnd(e: React.TouchEvent<HTMLDivElement>) {
    if (!hasCarousel || touchStartX.current === null) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
    const delta = endX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(delta) > 36) {
      swipedRef.current = true;
      if (delta > 0) showPrev();
      else showNext();
    }
  }

  function handleSurfaceFlip() {
    if (swipedRef.current) {
      swipedRef.current = false;
      return;
    }
    setFlipped((prev) => !prev);
  }

  return (
    <article id={`producto-${product.id}`} className="pf-flip-scene scroll-mt-24 h-full">
      <div className="pf-flip-inner h-full" data-flipped={flipped ? 'true' : 'false'}>
        {/* ══ FRONT FACE ══════════════════════════════════════════════════ */}
        <div
          aria-hidden={flipped || undefined}
          inert={flipped || undefined}
          className={`pf-flip-face group h-full bg-surface-lowest border border-outline-variant/90 rounded-xl overflow-hidden flex flex-col shadow-[0_8px_24px_-14px_rgba(14,16,20,0.16)] hover:shadow-[0_14px_30px_-14px_rgba(14,16,20,0.22)] hover:border-outline transition-[box-shadow,border-color] duration-200 ${
            flipped ? 'pointer-events-none' : 'pointer-events-auto'
          }`}
        >
          {/* Interactive Product Image Carousel (click photo to inspect spec sheet) */}
          <div
            onClick={handleSurfaceFlip}
            className="relative w-full aspect-[4/3] bg-surface-low overflow-hidden select-none cursor-pointer"
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
            aria-roledescription={hasCarousel ? 'carousel' : undefined}
            aria-label={hasCarousel ? `Galería de ${product.nombre}` : undefined}
          >
            <div
              className="flex h-full w-full transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
              style={{ transform: `translateX(-${safeIndex * 100}%)` }}
            >
              {slides.map((src, idx) => (
                <img
                  key={`${product.id}-slide-${idx}`}
                  src={src}
                  width={1200}
                  height={896}
                  alt={idx === 0 ? product.alt : `${product.nombre} — vista ${idx + 1}`}
                  loading="lazy"
                  decoding="async"
                  draggable={false}
                  className="w-full h-full object-cover shrink-0 block"
                />
              ))}
            </div>

            {/* Badge */}
            {product.badge && (
              <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-ink/88 text-on-primary text-[10.5px] font-semibold tracking-[-0.01em] backdrop-blur-xs">
                <span
                  className="w-1.5 h-1.5 rounded-full bg-cmyk-magenta shrink-0"
                  aria-hidden="true"
                />
                <span>{product.badge}</span>
              </span>
            )}

            {/* Explicit Flip Trigger Pill */}
            <button
              type="button"
              tabIndex={flipped ? -1 : 0}
              onClick={(e) => {
                e.stopPropagation();
                setFlipped(true);
              }}
              aria-label={`Ver descripción y ficha técnica de ${product.nombre}`}
              className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-surface-lowest/92 hover:bg-surface-lowest border border-outline-variant/80 text-ink text-[10.5px] font-semibold shadow-xs backdrop-blur-xs transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              <Info className="w-3 h-3 text-primary shrink-0" aria-hidden="true" />
              <span>Detalle</span>
            </button>

            {/* Prev / Next Controls */}
            {hasCarousel && (
              <>
                <button
                  type="button"
                  tabIndex={flipped ? -1 : 0}
                  onClick={showPrev}
                  aria-label={`Imagen anterior de ${product.nombre}`}
                  className="absolute left-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-primary/92 hover:bg-primary text-on-primary inline-flex items-center justify-center shadow-sm transition-[background-color,opacity,transform] sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 cursor-pointer active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                >
                  <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  tabIndex={flipped ? -1 : 0}
                  onClick={showNext}
                  aria-label={`Siguiente imagen de ${product.nombre}`}
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-primary/92 hover:bg-primary text-on-primary inline-flex items-center justify-center shadow-sm transition-[background-color,opacity,transform] sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 cursor-pointer active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                >
                  <ChevronRight className="w-4 h-4" aria-hidden="true" />
                </button>

                {/* Carousel Indicator Dots */}
                <div className="absolute bottom-2 inset-x-0 flex items-center justify-center gap-1">
                  {slides.map((_, idx) => {
                    const isCurrent = idx === safeIndex;
                    return (
                      <button
                        key={`${product.id}-dot-${idx}`}
                        type="button"
                        tabIndex={flipped ? -1 : 0}
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveSlide(idx);
                        }}
                        aria-label={`Ver imagen ${idx + 1} de ${slides.length}`}
                        aria-current={isCurrent ? 'true' : undefined}
                        className={`h-1.5 rounded-full transition-[width,background-color] duration-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                          isCurrent
                            ? 'w-4 bg-primary'
                            : 'w-1.5 bg-white/80 hover:bg-white'
                        }`}
                      />
                    );
                  })}
                </div>
              </>
            )}
          </div>

          {/* Front Card Body */}
          <div className="p-4 flex flex-col gap-3 flex-1">
            {/* Price & Live Stock Signal */}
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono-tech text-[20px] font-semibold tracking-[-0.03em] text-ink tabular-nums leading-none">
                {formatARS(displayPrice)}
              </span>
              {isOutOfStock ? (
                <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 ring-1 ring-rose-200/80 text-[10.5px] font-semibold">
                  Sin stock
                </span>
              ) : isLowStock ? (
                <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 ring-1 ring-amber-200/80 text-[10.5px] font-semibold tabular-nums">
                  Últimas {stock}&nbsp;u.
                </span>
              ) : null}
            </div>

            {/* Product Title & Spec */}
            <div className="min-w-0 flex flex-col gap-0.5">
              <h3 className="font-display text-[17.5px] font-bold tracking-[-0.02em] text-ink leading-snug text-balance group-hover:text-primary transition-colors">
                {product.nombre}
              </h3>
              <p className="text-[12px] font-medium text-ink-muted truncate">
                {product.spec}
              </p>
            </div>

            {/* Variant Selector Chips (with optional surcharge hint) */}
            <div
              className="flex flex-wrap gap-1.5"
              role="group"
              aria-label={`Opciones de ${product.nombre}`}
            >
              {product.variantes.map((variant) => {
                const selected = variant.id === activeVariant.id;
                const variantEmpty = variant.stock !== undefined && variant.stock <= 0;
                return (
                  <button
                    key={variant.id}
                    type="button"
                    tabIndex={flipped ? -1 : 0}
                    aria-pressed={selected}
                    onClick={() => onSelectVariant(product.id, variant.id)}
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11.5px] font-medium border transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                      selected
                        ? 'bg-ink text-on-primary border-ink'
                        : 'bg-surface text-ink-muted border-outline-variant hover:border-ink hover:text-ink'
                    } ${variantEmpty ? 'opacity-55 line-through' : ''}`}
                  >
                    <span>{variant.label}</span>
                    {variant.extraPrice > 0 && (
                      <span
                        className={`font-mono-tech text-[10px] tabular-nums ${
                          selected ? 'text-white/75' : 'text-outline'
                        }`}
                      >
                        +{formatARS(variant.extraPrice)}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Centered Pill Add-to-Cart Button */}
            <div className="mt-auto pt-1.5">
              <button
                type="button"
                disabled={isOutOfStock}
                tabIndex={flipped ? -1 : 0}
                onClick={() => onAdd(product)}
                aria-live="polite"
                className={`w-full inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 rounded-full font-semibold text-[13px] transition-[background-color,transform,box-shadow] cursor-pointer active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                  isOutOfStock
                    ? 'bg-surface-container text-ink-muted'
                    : isJustAdded
                      ? 'bg-success text-on-primary shadow-[0_6px_14px_-6px_rgba(19,115,51,0.45)]'
                      : 'bg-primary text-on-primary hover:bg-primary-hover shadow-[0_6px_14px_-6px_rgba(200,14,104,0.45)]'
                }`}
              >
                {isOutOfStock ? (
                  <span>Sin stock disponible</span>
                ) : isJustAdded ? (
                  <>
                    <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Agregado</span>
                  </>
                ) : (
                  <>
                    <ShoppingBag className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Agregar al carrito</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* ══ BACK FACE (Animated Flip Description & Spec Sheet) ═══════════ */}
        <div
          onClick={handleSurfaceFlip}
          aria-hidden={!flipped || undefined}
          inert={!flipped || undefined}
          className={`pf-flip-face pf-flip-back h-full bg-surface-lowest border-[1.5px] border-ink rounded-xl overflow-hidden flex flex-col shadow-[0_14px_32px_-16px_rgba(14,16,20,0.24)] cursor-pointer ${
            flipped ? 'pointer-events-auto' : 'pointer-events-none'
          }`}
        >
          <div className="h-[3px] w-full cmyk-bar shrink-0" aria-hidden="true" />

          <div className="p-4 sm:p-5 flex flex-col gap-3.5 flex-1 min-h-0 overflow-y-auto overscroll-contain drawer-scroll">
            {/* Back Header */}
            <div className="flex items-start justify-between gap-2 pb-3 border-b border-outline-variant">
              <div className="min-w-0">
                <span className="font-mono-tech text-[10.5px] font-semibold tracking-[0.04em] uppercase text-primary">
                  Ficha técnica
                </span>
                <h3 className="font-display text-[19px] font-bold tracking-[-0.02em] text-ink leading-snug mt-0.5">
                  {product.nombre}
                </h3>
              </div>
              <button
                type="button"
                tabIndex={flipped ? 0 : -1}
                onClick={(e) => {
                  e.stopPropagation();
                  setFlipped(false);
                }}
                aria-label={`Volver al frente de ${product.nombre}`}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-outline-variant bg-surface text-ink text-[11.5px] font-semibold hover:border-ink transition-colors shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
              >
                <RotateCcw className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>Volver</span>
              </button>
            </div>

            {/* Description */}
            <p className="text-[13.5px] text-ink/85 leading-[1.6] text-pretty">
              {product.detalle}
            </p>

            {/* Technical Workshop Spec Box */}
            <dl className="rounded-xl bg-surface border border-outline-variant/85 p-3.5 flex flex-col gap-2 text-[12.5px]">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-ink-muted font-medium">Especificación</dt>
                <dd className="font-semibold text-ink text-right">{product.spec}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-ink-muted font-medium">Opción elegida</dt>
                <dd className="font-semibold text-ink text-right">{activeVariant.label}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-ink-muted font-medium">Producción</dt>
                <dd className="font-mono-tech text-xs font-semibold text-ink tabular-nums text-right">
                  {SITE_CONFIG.productionTime}
                </dd>
              </div>
            </dl>

            <p className="font-editorial italic text-[14px] text-ink-muted leading-relaxed text-pretty">
              “Revisás y aprobás la vista previa digital antes de prensar.”
            </p>

            {/* Back Footer: Price + Add CTA */}
            <div
              className="mt-auto pt-3 border-t border-outline-variant flex items-center justify-between gap-2.5"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex flex-col min-w-0">
                <span className="text-[11px] font-medium text-ink-muted">Precio</span>
                <span className="font-mono-tech text-[18px] font-semibold tracking-[-0.02em] text-ink tabular-nums leading-tight">
                  {formatARS(displayPrice)}
                </span>
              </div>
              <button
                type="button"
                disabled={isOutOfStock}
                tabIndex={flipped ? 0 : -1}
                onClick={() => onAdd(product)}
                aria-live="polite"
                className={`inline-flex items-center justify-center gap-1.5 min-h-[38px] px-4 rounded-full font-semibold text-xs whitespace-nowrap shrink-0 transition-[background-color,transform] cursor-pointer active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                  isOutOfStock
                    ? 'bg-surface-container text-ink-muted'
                    : isJustAdded
                      ? 'bg-success text-on-primary'
                      : 'bg-primary text-on-primary hover:bg-primary-hover'
                }`}
              >
                {isOutOfStock ? (
                  <span>Sin stock</span>
                ) : isJustAdded ? (
                  <>
                    <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Agregado</span>
                  </>
                ) : (
                  <>
                    <ShoppingBag className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Agregar</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}

export default memo(ProductCard);
