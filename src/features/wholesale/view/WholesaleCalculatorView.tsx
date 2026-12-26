import { useState } from 'react';
import { Check, MessageCircle, Minus, Plus } from 'lucide-react';
import { SITE_CONFIG } from '@shared/config/site';
import { applyDiscount, formatARS } from '@shared/lib/format';
import { buildDirectWhatsAppUrl } from '@shared/lib/whatsapp';
import AnimatedNumber from '@shared/ui/AnimatedNumber';
import { useWholesaleController } from '../controller/useWholesaleController';

const TIER_ACCENTS = ['bg-sky-400', 'bg-primary', 'bg-yellow-400'] as const;

const WORKSHOP_TERMS = [
  {
    title: 'Factura A o B',
    detail: 'Comprobante fiscal para empresas, colegios y organizaciones.',
  },
  {
    title: 'Muestra digital sin cargo',
    detail: 'Revisás y aprobás el montaje antes de pasar por prensa.',
  },
  {
    title: 'Envíos a todo el país',
    detail: 'Retiro por taller en CABA o despacho embalado por correo.',
  },
] as const;

export default function WholesaleCalculatorView() {
  const {
    selectedId,
    qty,
    quote,
    whatsappUrl,
    products,
    setSelectedId,
    setQty,
  } = useWholesaleController();

  const [qtyDraft, setQtyDraft] = useState<string | null>(null);

  const customMixUrl = buildDirectWhatsAppUrl(
    `Hola ${SITE_CONFIG.brandName}, necesito cotizar un mix mayorista personalizado.`,
  );

  const retailTotal = quote.product.basePrice * quote.qty;
  const sliderClamped = Math.min(200, Math.max(10, qty));
  const sliderPct = Math.round(((sliderClamped - 10) / 190) * 100);

  function commitQty(next: number) {
    setQtyDraft(null);
    setQty(Math.min(500, Math.max(10, Math.floor(next))));
  }

  return (
    <section
      id="empresas"
      className="bg-surface-low border-b border-outline-variant py-16 md:py-24"
    >
      <div className="max-w-[1280px] mx-auto px-5 sm:px-6 lg:px-8">
        {/* Open Editorial Header separated by a single architectural hairline */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-12 items-end pb-8 md:pb-10 border-b border-outline-variant">
          <div className="lg:col-span-7">
            <h2 className="font-display text-[clamp(1.85rem,3.4vw,2.6rem)] leading-[1.06] font-bold tracking-[-0.03em] text-ink text-balance">
              Pedidos mayoristas para marcas, eventos y egresados
            </h2>
          </div>
          <div className="lg:col-span-5">
            <p className="text-[15px] sm:text-base text-ink-muted leading-relaxed max-w-[46ch] text-pretty">
              Elegí la pieza, ajustá la cantidad desde 10 unidades y coordiná la muestra digital y
              los plazos de entrega directo por WhatsApp.
            </p>
          </div>
        </div>

        {/* Frameless 2-Column Studio Workbench */}
        <div className="pt-8 md:pt-10 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
          {/* Left Column (7 cols): Open Tactile Swatch Picker & Volume Ruler */}
          <div className="lg:col-span-7 flex flex-col gap-8">
            {/* Stage 1: Visual Specimen & Kit Selector */}
            <div className="flex flex-col gap-3.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3
                  id="wholesale-piece-heading"
                  className="font-display text-lg font-bold tracking-[-0.015em] text-ink"
                >
                  Elegí la pieza o combo base
                </h3>
                <span className="text-xs text-ink-muted">
                  Valores con estampado full color incluido
                </span>
              </div>

              <div
                role="group"
                aria-labelledby="wholesale-piece-heading"
                className="grid grid-cols-1 min-[540px]:grid-cols-2 gap-2.5"
              >
                {products.map((item) => {
                  const isSelected = item.id === selectedId;
                  const unitAtActiveTier = applyDiscount(item.basePrice, quote.discountPct);

                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => setSelectedId(item.id)}
                      className={`group relative text-left p-2.5 sm:p-3 rounded-xl border flex items-center gap-3 active:scale-[0.98] transition-[background-color,border-color,box-shadow,transform] duration-150 ease-[var(--ease-out)] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                        item.isKit ? 'min-[540px]:col-span-2' : ''
                      } ${
                        isSelected
                          ? 'bg-surface-lowest border-primary ring-1 ring-primary/30 shadow-[0_12px_28px_-16px_rgba(32,75,245,0.28)]'
                          : 'bg-surface-lowest/65 border-outline-variant/85 hover:bg-surface-lowest hover:border-outline'
                      }`}
                    >
                      <div
                        className={`relative rounded-lg overflow-hidden bg-surface-low border border-ink/[0.06] shrink-0 ${
                          item.isKit ? 'w-12 h-12 sm:w-14 sm:h-14' : 'w-11 h-11 sm:w-12 sm:h-12'
                        }`}
                      >
                        <img
                          src={item.image}
                          alt={item.alt}
                          width={160}
                          height={160}
                          loading="lazy"
                          decoding="async"
                          className="w-full h-full object-cover block"
                        />
                        {isSelected && (
                          <span
                            aria-hidden="true"
                            className="absolute bottom-0.5 right-0.5 w-4 h-4 rounded-full bg-primary text-on-primary inline-flex items-center justify-center shadow-xs"
                          >
                            <Check className="w-2.5 h-2.5 stroke-[3]" />
                          </span>
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <span className="block font-display text-[14.5px] sm:text-[15px] font-bold tracking-[-0.015em] text-ink leading-snug truncate">
                          {item.label}
                        </span>
                        {item.isKit && (
                          <p className="text-xs text-ink-muted truncate mt-0.5">{item.spec}</p>
                        )}
                        <div className="flex items-baseline gap-2 mt-0.5 font-mono-tech tabular-nums">
                          <span
                            className={`text-xs sm:text-[13px] font-bold tracking-[-0.02em] ${
                              isSelected ? 'text-primary' : 'text-ink/85'
                            }`}
                          >
                            {formatARS(unitAtActiveTier)} c/u
                          </span>
                          <span className="text-[11px] text-ink-muted line-through">
                            {formatARS(item.basePrice)}
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Stage 2: Integrated Run-Size & Volume Scale */}
            <div className="pt-7 border-t border-outline-variant flex flex-col gap-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-col gap-0.5">
                  <label
                    htmlFor="wholesale-qty-input"
                    className="font-display text-lg font-bold tracking-[-0.015em] text-ink"
                  >
                    Cantidad y escala por volumen
                  </label>
                  <p className="text-xs sm:text-[13px] text-ink-muted">
                    {quote.nextTier ? (
                      <>
                        Sumá{' '}
                        <span className="font-mono-tech font-semibold text-ink tabular-nums">
                          {quote.nextTier.remaining} u.
                        </span>{' '}
                        más para activar{' '}
                        <span className="font-semibold text-ink">
                          {quote.nextTier.discountPct}% de descuento
                        </span>
                        .
                      </>
                    ) : (
                      <>
                        Escala máxima activa:{' '}
                        <span className="font-semibold text-success">
                          {quote.discountPct}% de descuento mayorista
                        </span>
                        .
                      </>
                    )}
                  </p>
                </div>

                {/* Precision Stepper + Direct Input */}
                <div className="inline-flex items-center gap-1 rounded-xl bg-surface-lowest border border-outline-variant p-1 shadow-2xs focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20 transition-colors">
                  <button
                    type="button"
                    disabled={qty <= 10}
                    onClick={() => commitQty(qty - 5)}
                    aria-label="Restar 5 unidades"
                    className="w-10 h-10 rounded-lg inline-flex items-center justify-center text-ink hover:bg-surface-low active:scale-[0.94] disabled:opacity-30 disabled:cursor-not-allowed disabled:active:scale-100 transition-[background-color,transform] duration-150 ease-[var(--ease-out)] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary"
                  >
                    <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>

                  <div className="inline-flex items-baseline px-1.5">
                    <input
                      id="wholesale-qty-input"
                      name="quantityExact"
                      type="number"
                      inputMode="numeric"
                      min={10}
                      max={500}
                      value={qtyDraft ?? String(qty)}
                      onChange={(e) => {
                        const raw = e.target.value;
                        setQtyDraft(raw);
                        const parsed = Number(raw);
                        if (raw.trim() !== '' && Number.isFinite(parsed) && parsed >= 10) {
                          setQty(Math.min(500, Math.floor(parsed)));
                        }
                      }}
                      onBlur={() => {
                        if (qtyDraft !== null) {
                          const parsed = Number(qtyDraft);
                          if (qtyDraft.trim() !== '' && Number.isFinite(parsed)) {
                            setQty(Math.min(500, Math.max(10, Math.floor(parsed))));
                          }
                          setQtyDraft(null);
                        }
                      }}
                      aria-label="Cantidad exacta de unidades"
                      className="w-12 bg-transparent text-right font-mono-tech text-base font-bold text-ink tabular-nums focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                    />
                    <span className="font-mono-tech text-xs font-medium text-ink-muted ml-1">
                      u.
                    </span>
                  </div>

                  <button
                    type="button"
                    disabled={qty >= 500}
                    onClick={() => commitQty(qty + 5)}
                    aria-label="Sumar 5 unidades"
                    className="w-10 h-10 rounded-lg inline-flex items-center justify-center text-ink hover:bg-surface-low active:scale-[0.94] disabled:opacity-30 disabled:cursor-not-allowed disabled:active:scale-100 transition-[background-color,transform] duration-150 ease-[var(--ease-out)] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {/* Tactile Range Slider */}
              <div className="flex flex-col gap-2">
                <input
                  id="wholesale-qty-range"
                  name="quantity"
                  type="range"
                  min={10}
                  max={200}
                  step={5}
                  value={sliderClamped}
                  aria-label="Deslizador de cantidad mayorista"
                  aria-valuetext={`${qty} unidades`}
                  onChange={(e) => commitQty(Number(e.target.value))}
                  style={{
                    background: `linear-gradient(to right, var(--color-primary) 0%, var(--color-primary) ${sliderPct}%, var(--color-surface-high) ${sliderPct}%, var(--color-surface-high) 100%)`,
                  }}
                  className="pf-range w-full focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink"
                />
                <div
                  className="flex items-center justify-between font-mono-tech text-[11px] text-ink-muted tabular-nums"
                  aria-hidden="true"
                >
                  <span>10&nbsp;u.</span>
                  <span>50&nbsp;u.</span>
                  <span>100&nbsp;u.</span>
                  <span>150&nbsp;u.</span>
                  <span>200+&nbsp;u.</span>
                </div>
              </div>

              {/* Unified 3-Stop Volume Ruler showing exact unit price at every break */}
              <div
                className="grid grid-cols-3 rounded-xl overflow-hidden border border-outline-variant bg-surface-lowest/55 divide-x divide-outline-variant"
                role="group"
                aria-label="Tramos de descuento por volumen"
              >
                {SITE_CONFIG.wholesaleTiers.map((tier, idx) => {
                  const isActive = quote.discountPct === tier.discountPct;
                  const nextInList = SITE_CONFIG.wholesaleTiers[idx + 1];
                  const rangeLabel = nextInList
                    ? `${tier.minQty} a ${nextInList.minQty - 1} u.`
                    : `Desde ${tier.minQty} u.`;
                  const tierUnitPrice = applyDiscount(quote.product.basePrice, tier.discountPct);

                  return (
                    <button
                      key={tier.minQty}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => commitQty(tier.minQty)}
                      className={`relative text-left flex flex-col active:scale-[0.98] transition-[background-color,transform] duration-150 ease-[var(--ease-out)] cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary ${
                        isActive ? 'bg-surface-lowest' : 'hover:bg-surface-lowest/80'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`block w-full h-[3px] transition-opacity ${
                          TIER_ACCENTS[idx] ?? 'bg-ink'
                        } ${isActive ? 'opacity-100' : 'opacity-25'}`}
                      />
                      <div className="p-3 sm:px-4 sm:py-3.5 flex flex-col gap-0.5">
                        <span
                          className={`font-mono-tech text-base sm:text-xl font-bold tracking-[-0.025em] tabular-nums leading-tight ${
                            isActive ? 'text-primary' : 'text-ink-muted'
                          }`}
                        >
                          -{tier.discountPct}%
                        </span>
                        <span className="text-[11px] sm:text-xs text-ink-muted tabular-nums">
                          {rangeLabel}
                        </span>
                        <span
                          className={`font-mono-tech text-[11.5px] sm:text-xs font-semibold tabular-nums mt-1 ${
                            isActive ? 'text-ink' : 'text-ink/70'
                          }`}
                        >
                          {formatARS(tierUnitPrice)}&nbsp;c/u
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Stage 3: Open 3-Column Workshop Conditions (frameless, hairline-anchored) */}
            <dl className="pt-6 border-t border-outline-variant grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6">
              {WORKSHOP_TERMS.map((term) => (
                <div key={term.title} className="flex flex-col gap-1">
                  <dt className="font-display text-sm font-bold tracking-[-0.01em] text-ink">
                    {term.title}
                  </dt>
                  <dd className="text-xs text-ink-muted leading-relaxed text-pretty">
                    {term.detail}
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          {/* Right Column (5 cols): Standalone Elevated Quote Summary */}
          <aside
            aria-label="Resumen de presupuesto mayorista"
            className="lg:col-span-5 lg:sticky lg:top-24 rounded-2xl bg-surface-lowest border border-ink/[0.08] shadow-[0_24px_54px_-24px_rgba(14,16,20,0.2)] overflow-hidden"
          >
            {/* Selected Specimen Preview Header */}
            <div className="p-6 sm:p-7 pb-5 border-b border-outline-variant/80 flex items-start justify-between gap-3.5">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl overflow-hidden bg-surface-low border border-ink/[0.06] shrink-0">
                  <img
                    src={quote.product.image}
                    alt={quote.product.alt}
                    width={160}
                    height={160}
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-cover block"
                  />
                </div>
                <div className="min-w-0">
                  <span className="text-xs font-medium text-ink-muted block">
                    Resumen del presupuesto
                  </span>
                  <h3 className="font-display text-lg sm:text-[19px] font-bold tracking-[-0.02em] text-ink leading-snug mt-0.5 text-balance">
                    {quote.product.label}
                  </h3>
                  <p className="text-xs text-ink-muted truncate mt-0.5">{quote.product.spec}</p>
                </div>
              </div>

              <span className="px-2.5 py-1 rounded-full bg-primary-container text-on-primary-container font-mono-tech text-xs font-semibold tabular-nums shrink-0">
                -{quote.discountPct}%
              </span>
            </div>

            {/* Live Pricing Ledger */}
            <div
              aria-live="polite"
              aria-atomic="true"
              className="p-6 sm:p-7 flex flex-col gap-5"
            >
              {/* Unit Price Spotlight */}
              <div className="flex items-baseline justify-between gap-3 pb-4 border-b border-outline-variant/75">
                <div className="flex flex-col gap-0.5">
                  <span className="text-xs font-semibold text-ink">Valor por unidad</span>
                  <span className="text-xs text-ink-muted">
                    Lista{' '}
                    <span className="font-mono-tech line-through tabular-nums">
                      {formatARS(quote.product.basePrice)}
                    </span>
                  </span>
                </div>

                <div className="text-right font-mono-tech tabular-nums">
                  <AnimatedNumber
                    value={quote.unitPrice}
                    format={formatARS}
                    className="text-xl sm:text-2xl font-bold tracking-[-0.03em] text-ink"
                  />
                  <span className="text-xs font-medium text-ink-muted ml-1">c/u</span>
                </div>
              </div>

              {/* Line-by-Line Breakdown */}
              <div className="flex flex-col gap-2.5 text-[13px]">
                <div className="flex items-center justify-between text-ink-muted">
                  <span>Cantidad seleccionada</span>
                  <span className="font-mono-tech font-medium text-ink tabular-nums">
                    {quote.qty} unidades
                  </span>
                </div>
                <div className="flex items-center justify-between text-ink-muted">
                  <span>Subtotal a precio lista</span>
                  <AnimatedNumber
                    value={retailTotal}
                    format={formatARS}
                    className="font-mono-tech tabular-nums line-through"
                  />
                </div>
                <div className="flex items-center justify-between font-medium text-success">
                  <span>Ahorro por volumen ({quote.discountPct}%)</span>
                  <span className="font-mono-tech font-semibold tabular-nums">
                    - <AnimatedNumber value={quote.savedAmount} format={formatARS} />
                  </span>
                </div>
              </div>

              {/* Estimated Total */}
              <div className="pt-4 border-t border-dashed border-outline/55 flex items-baseline justify-between gap-3">
                <span className="font-display text-base font-bold text-ink">Total estimado</span>
                <AnimatedNumber
                  value={quote.totalPrice}
                  format={formatARS}
                  durationMs={260}
                  className="font-mono-tech text-[28px] sm:text-[32px] font-bold tracking-[-0.035em] text-ink tabular-nums leading-none"
                />
              </div>

              {/* Direct WhatsApp Coordination CTA */}
              <div className="pt-1 flex flex-col gap-3">
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-5 rounded-full bg-primary text-on-primary font-semibold text-sm text-center hover:bg-primary-hover active:scale-[0.97] shadow-[0_12px_26px_-12px_rgba(32,75,245,0.42)] transition-[background-color,transform] duration-150 ease-[var(--ease-out)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Coordinar pedido por WhatsApp</span>
                </a>

                <p className="text-xs text-ink-muted text-center text-pretty leading-relaxed">
                  ¿Querés combinar distintas piezas o pedir más de 200 u.?{' '}
                  <a
                    href={customMixUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-ink underline decoration-outline-variant underline-offset-4 hover:text-primary transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                  >
                    Armar cotización a medida
                  </a>
                </p>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </section>
  );
}
