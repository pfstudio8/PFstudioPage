import { memo, useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  ShoppingBag,
  Star,
  Zap,
} from 'lucide-react';
import { SITE_CONFIG } from '@shared/config/site';
import { formatARS } from '@shared/lib/format';
import { flyToCart } from '@shared/lib/flyToCart';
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
  const gallery = product.imagenes?.length ? product.imagenes : [product.imagen];
  const [photoIndex, setPhotoIndex] = useState(0);
  const currentPhoto = Math.min(photoIndex, gallery.length - 1);
  const mainImage = gallery[currentPhoto];

  const detailButton = useRef<HTMLButtonElement>(null);
  const backButton = useRef<HTMLButtonElement>(null);
  const [flipped, setFlipped] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const attachImage = useCallback((el: HTMLImageElement | null) => {
    imgRef.current = el;
    if (el?.complete && el.naturalWidth > 0) setLoaded(true);
  }, []);

  function handleAdd() {
    if (isOutOfStock) return;
    onAdd(product);
    flyToCart(imgRef.current);
  }

  function changePhoto(direction: number) {
    setLoaded(false);
    setPhotoIndex((currentPhoto + direction + gallery.length) % gallery.length);
  }

  function toggleFlip() {
    if (typeof window !== 'undefined' && window.getSelection()?.toString()) return;
    setFlipped((prev) => !prev);
  }

  const stock = activeVariant.stock;
  const isOutOfStock = stock !== undefined && stock <= 0;
  const isLowStock = stock !== undefined && stock > 0 && stock <= 5;
  const configuredDiscountPct = Number(product.descuentoPct || 0);
  const oldPrice =
    configuredDiscountPct > 0
      ? product.precioBase + activeVariant.extraPrice
      : product.precioAnterior && product.precioAnterior > product.precioBase
        ? product.precioAnterior + activeVariant.extraPrice
        : null;
  const discountPct =
    configuredDiscountPct > 0
      ? Math.round(configuredDiscountPct)
      : oldPrice
        ? Math.round((1 - displayPrice / oldPrice) * 100)
        : 0;
  const rating = product.rating;

  useEffect(() => {
    if (!flipped) return;
    backButton.current?.focus({ preventScroll: true });
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setFlipped(false);
    }
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      detailButton.current?.focus({ preventScroll: true });
    };
  }, [flipped]);

  return (
    <article id={`producto-${product.id}`} className="pf-product-card pf-flip-scene scroll-mt-24 h-full">
      <div className="pf-flip-inner h-full" data-flipped={flipped ? 'true' : 'false'}>
        {/* ══ FRONT FACE ══════════════════════════════════════════════════ */}
        <div
          aria-hidden={flipped || undefined}
          inert={flipped || undefined}
          className={`pf-flip-face pf-card-lift group h-full bg-surface-lowest border border-outline-variant/85 rounded-2xl overflow-hidden flex flex-col [@media(hover:hover)_and_(pointer:fine)]:hover:shadow-[0_18px_38px_-18px_rgba(16,25,48,0.2)] [@media(hover:hover)_and_(pointer:fine)]:hover:border-outline/60 ${
            flipped ? 'pointer-events-none' : 'pointer-events-auto'
          }`}
        >
          {/* Product Image (click photo or Voltear to inspect spec sheet) */}
          <div className="pf-product-media relative w-full aspect-[4/3] bg-surface-low overflow-hidden select-none">
            <button
              type="button"
              tabIndex={flipped ? -1 : 0}
              onClick={toggleFlip}
              aria-label={`Voltear ${product.nombre} para ver sus detalles`}
              className="block w-full h-full cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
            >
              <img
                key={mainImage}
                ref={attachImage}
                onLoad={() => setLoaded(true)}
                onError={() => setLoaded(true)}
                src={mainImage}
                width={1200}
                height={896}
                alt={currentPhoto === 0 ? product.alt : `${product.nombre} · imagen ${currentPhoto + 1}`}
                loading="lazy"
                decoding="async"
                draggable={false}
                className={`pf-zoom w-full h-full object-cover block ${
                  loaded ? 'opacity-100' : 'opacity-0'
                }`}
              />

              {/* Skeleton while the image loads */}
              {!loaded && (
                <div className="pf-skeleton absolute inset-0 pointer-events-none" aria-hidden="true" />
              )}
            </button>

            {/* Badges: discount first (strongest signal), then merch badge */}
            <div className="absolute top-2.5 left-2.5 flex flex-col items-start gap-1.5 pointer-events-none">
            {discountPct > 0 && (
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-rose-600 text-white text-[11px] font-bold tabular-nums shadow-sm">
                {discountPct}%&nbsp;OFF
              </span>
            )}
            {product.badge && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-ink/88 text-on-primary text-xs font-semibold tracking-[-0.01em] backdrop-blur-xs">
                <span
                  className="w-1.5 h-1.5 rounded-full bg-yellow-300 shrink-0"
                  aria-hidden="true"
                />
                <span>{product.badge}</span>
              </span>
            )}
            </div>

            {gallery.length > 1 && (
              <div className="pf-product-gallery" role="group" aria-label="Fotos del producto">
                <button type="button" tabIndex={flipped ? -1 : 0} onClick={() => changePhoto(-1)} aria-label="Foto anterior"><ChevronLeft size={15} strokeWidth={1.65} aria-hidden="true" /></button>
                <span className="pf-gallery-indicators" aria-hidden="true">
                  {gallery.length <= 8 ? gallery.map((_, i) => <i key={i} data-current={i === currentPhoto} />) : <small>{currentPhoto + 1} / {gallery.length}</small>}
                </span>
                <span className="sr-only" aria-live="polite">Imagen {currentPhoto + 1} de {gallery.length}</span>
                <button type="button" tabIndex={flipped ? -1 : 0} onClick={() => changePhoto(1)} aria-label="Foto siguiente"><ChevronRight size={15} strokeWidth={1.65} aria-hidden="true" /></button>
              </div>
            )}

            {/* Explicit Flip Trigger Pill */}
            <button
              type="button"
              tabIndex={flipped ? -1 : 0}
              onClick={() => setFlipped(true)}
              ref={detailButton}
              aria-label={`Voltear ${product.nombre}: descripción y ficha técnica`}
              className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 min-h-[34px] px-3 py-1 rounded-full bg-surface-lowest/94 hover:bg-surface-lowest border border-outline-variant/80 text-ink text-xs font-semibold shadow-xs backdrop-blur-xs active:scale-[0.96] transition-[background-color,border-color,transform] duration-150 ease-[var(--ease-out)] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <RotateCcw className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
              <span>Voltear</span>
            </button>
          </div>

          {/* Front Card Body */}
          <div className="pf-product-info p-5 flex flex-col gap-3.5 flex-1">
            {/* Product Title & Spec (what it is comes first) */}
            <div className="min-w-0 flex flex-col gap-0.5">
              <h3 className="pf-product-title font-display text-[20px] font-bold tracking-[-0.02em] text-ink leading-snug text-balance [@media(hover:hover)_and_(pointer:fine)]:group-hover:text-primary transition-colors">
                {product.nombre}
              </h3>
              <p className="text-[14px] font-medium text-ink-muted">
                {product.spec}
              </p>
            </div>

            {/* Social proof */}
            {rating !== undefined && (
              <div className="flex items-center gap-1.5 -mt-1">
                <div
                  className="flex items-center gap-0.5"
                  role="img"
                  aria-label={`${rating.toFixed(1)} de 5 estrellas`}
                >
                  {[0, 1, 2, 3, 4].map((i) => {
                    const fill = Math.max(0, Math.min(1, rating - i));
                    return (
                      <span key={i} className="relative w-3.5 h-3.5" aria-hidden="true">
                        <Star className="absolute inset-0 w-3.5 h-3.5 text-outline-variant fill-outline-variant" />
                        <span className="absolute inset-0 overflow-hidden" style={{ width: `${fill * 100}%` }}>
                          <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                        </span>
                      </span>
                    );
                  })}
                </div>
                <span className="text-[12.5px] font-semibold text-ink tabular-nums">{rating.toFixed(1)}</span>
                {product.reviews !== undefined && (
                  <span className="text-[12.5px] text-ink-muted tabular-nums">
                    ({product.reviews} {product.reviews === 1 ? 'opinión' : 'opiniones'})
                  </span>
                )}
              </div>
            )}

            {/* Price (current vs. previous) & Live Stock Signal */}
            <div className="flex items-end justify-between gap-2">
              <div className="flex items-baseline gap-2 min-w-0 flex-wrap">
                <span
                  className={`font-mono-tech text-[22px] font-bold tracking-[-0.03em] tabular-nums leading-none ${
                    oldPrice ? 'text-rose-600' : 'text-ink'
                  }`}
                >
                  {formatARS(displayPrice)}
                </span>
                {oldPrice && (
                  <span className="font-mono-tech text-[13px] text-ink-muted line-through tabular-nums">
                    <span className="sr-only">Antes </span>
                    {formatARS(oldPrice)}
                  </span>
                )}
              </div>
              {isOutOfStock ? (
                <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 ring-1 ring-rose-200/80 text-xs font-semibold">
                  Sin stock
                </span>
              ) : isLowStock ? (
                <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 ring-1 ring-amber-200/80 text-xs font-semibold tabular-nums">
                  Últimas {stock}&nbsp;u.
                </span>
              ) : null}
            </div>

            {/* Delivery promise */}
            {product.entregaRapida && !isOutOfStock && (
              <span className="self-start -mt-1 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/80 text-[11px] font-semibold">
                <Zap className="w-3 h-3 fill-current" aria-hidden="true" />
                Entrega rápida
              </span>
            )}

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
                    className={`inline-flex items-center gap-1 min-h-[36px] px-3 py-1 rounded-full text-[12.5px] font-medium border active:scale-[0.97] transition-[background-color,border-color,color,transform] duration-150 ease-[var(--ease-out)] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                      selected
                        ? 'bg-primary-container text-on-primary-container border-primary'
                        : 'bg-surface text-ink-muted border-outline-variant hover:border-ink hover:text-ink'
                    } ${variantEmpty ? 'opacity-55 line-through' : ''}`}
                  >
                    <span>{variant.label}</span>
                    {variant.extraPrice > 0 && (
                      <span
                        className={`font-mono-tech text-[10px] tabular-nums ${
                          selected ? 'text-primary-hover' : 'text-ink-muted'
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
            <div className="pf-product-cta mt-auto pt-1.5">
              <button
                type="button"
                disabled={isOutOfStock}
                tabIndex={flipped ? -1 : 0}
                onClick={handleAdd}
                aria-live="polite"
                className={`w-full inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-full font-semibold text-[14.5px] transition-[background-color,transform,box-shadow] duration-150 ease-[var(--ease-out)] cursor-pointer active:scale-[0.97] disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                  isOutOfStock
                    ? 'bg-surface-container text-ink-muted'
                    : isJustAdded
                      ? 'bg-success text-on-primary shadow-[0_6px_14px_-6px_rgba(19,115,51,0.45)]'
                      : 'bg-primary text-on-primary hover:bg-primary-hover shadow-[0_6px_14px_-6px_rgba(31,76,245,0.45)]'
                }`}
              >
                {isOutOfStock ? (
                  <span>Sin stock disponible</span>
                ) : isJustAdded ? (
                  <>
                    <Check className="size-4 shrink-0" aria-hidden="true" />
                    <span>Agregado</span>
                  </>
                ) : (
                  <>
                    <ShoppingBag className="size-4 shrink-0" aria-hidden="true" />
                    <span>Agregar al carrito</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* ══ BACK FACE (Animated Flip Description & Spec Sheet) ═══════════ */}
        <div
          aria-hidden={!flipped || undefined}
          inert={!flipped || undefined}
          className={`pf-flip-face pf-flip-back h-full bg-surface-lowest border-[1.5px] border-ink rounded-2xl overflow-hidden flex flex-col shadow-[0_18px_40px_-18px_rgba(16,25,48,0.22)] ${
            flipped ? 'pointer-events-auto' : 'pointer-events-none'
          }`}
        >
          <div className="h-[3px] w-full cmyk-bar shrink-0" aria-hidden="true" />

          <div className="p-4 sm:p-5 flex flex-col gap-3.5 flex-1 min-h-0 overflow-y-auto overscroll-contain drawer-scroll">
            {/* Back Header */}
            <div className="flex items-start justify-between gap-2 pb-3 border-b border-outline-variant">
              <div className="min-w-0">
                <h3 className="font-display text-[19px] font-bold tracking-[-0.02em] text-ink leading-snug text-balance">
                  {product.nombre}
                </h3>
                <p className="text-xs font-medium text-ink-muted mt-0.5">{product.spec}</p>
              </div>
              <button
                type="button"
                tabIndex={flipped ? 0 : -1}
                onClick={() => setFlipped(false)}
                ref={backButton}
                aria-label={`Volver al frente de ${product.nombre}`}
                className="inline-flex items-center gap-1 min-h-[34px] px-3 py-1 rounded-full border border-outline-variant bg-surface text-ink text-[12.5px] font-semibold hover:border-ink active:scale-[0.96] transition-[border-color,transform] duration-150 ease-[var(--ease-out)] shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <RotateCcw className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>Volver</span>
              </button>
            </div>

            {/* Description */}
            <p className="text-[14.5px] text-ink/85 leading-[1.6] text-pretty">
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

            <p className="font-medium text-[14px] text-ink-muted leading-relaxed text-pretty">
              “Revisás y aprobás la vista previa digital antes de prensar.”
            </p>

            {/* Back Footer: Price + Add CTA */}
            <div className="mt-auto pt-3 border-t border-outline-variant flex items-center justify-between gap-2.5">
              <div className="flex flex-col min-w-0">
                <span className="text-[11px] font-medium text-ink-muted">Precio</span>
                <span className="font-mono-tech text-[18px] font-semibold tracking-[-0.02em] text-ink tabular-nums leading-tight">
                  {formatARS(displayPrice)}
                </span>
                {oldPrice && (
                  <span className="font-mono-tech text-[11px] text-ink-muted line-through tabular-nums">
                    {formatARS(oldPrice)}
                  </span>
                )}
              </div>
              <button
                type="button"
                disabled={isOutOfStock}
                tabIndex={flipped ? 0 : -1}
                onClick={handleAdd}
                aria-live="polite"
                className={`inline-flex items-center justify-center gap-1.5 min-h-[42px] px-4 rounded-full font-semibold text-xs whitespace-nowrap shrink-0 transition-[background-color,transform] duration-150 ease-[var(--ease-out)] cursor-pointer active:scale-[0.97] disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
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
                    <Check className="size-4 shrink-0" aria-hidden="true" />
                    <span>Agregado</span>
                  </>
                ) : (
                  <>
                    <ShoppingBag className="size-4 shrink-0" aria-hidden="true" />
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
