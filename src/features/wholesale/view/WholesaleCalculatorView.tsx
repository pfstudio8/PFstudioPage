import { Calculator, MessageCircle } from 'lucide-react';
import { SITE_CONFIG } from '@shared/config/site';
import { formatARS } from '@shared/lib/format';
import { buildDirectWhatsAppUrl } from '@shared/lib/whatsapp';
import { useWholesaleController } from '../controller/useWholesaleController';

export default function WholesaleCalculatorView() {
  const {
    selectedId,
    qty,
    quote,
    whatsappUrl,
    products,
    quickQuantities,
    perks,
    setSelectedId,
    setQty,
  } = useWholesaleController();

  const customMixUrl = buildDirectWhatsAppUrl(
    `Hola ${SITE_CONFIG.brandName}, necesito cotizar un mix mayorista personalizado.`,
  );

  return (
    <section id="empresas" className="max-w-[1280px] mx-auto px-5 sm:px-6 lg:px-8 pb-16 md:pb-24">
      <div className="relative overflow-hidden rounded-sm bg-ink text-on-primary border border-ink">
        {/* Top CMYK calibration hairline */}
        <div className="h-[3px] w-full cmyk-bar" aria-hidden="true"></div>

        <div className="p-6 sm:p-10 lg:p-14 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left Architectural Copy on Press Black */}
          <div className="lg:col-span-6 flex flex-col gap-6">
            <h2 className="font-display text-3xl sm:text-[42px] leading-[1.06] font-bold tracking-[-0.03em] text-on-primary text-balance">
              Pedidos mayoristas para marcas, eventos y egresados
            </h2>

            <p className="text-[15px] sm:text-base text-white/72 leading-relaxed max-w-[46ch] text-pretty">
              Todas las compras mayoristas se coordinan directamente por WhatsApp. Estimá tu
              presupuesto desde 10 unidades y envianos el detalle para recibir la muestra digital y
              plazos de entrega.
            </p>

            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm font-medium text-white/88 pt-6 border-t border-white/15">
              {perks.map((perk) => (
                <li key={perk.text} className="flex items-start gap-2.5">
                  <span
                    className={`w-2 h-2 mt-1.5 shrink-0 ${perk.dotClass === 'bg-ink' ? 'bg-white' : perk.dotClass}`}
                    aria-hidden="true"
                  ></span>
                  <span>{perk.text}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Right Studio Paper Quote Sheet resting on Press Black */}
          <div className="lg:col-span-6 bg-surface-lowest text-ink rounded-sm p-6 sm:p-7 flex flex-col gap-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-outline-variant">
              <div className="flex items-center gap-2 text-sm font-bold text-ink">
                <Calculator className="w-4 h-4 text-ink-muted" aria-hidden="true" />
                <span>Estimador mayorista</span>
              </div>
              <span className="px-2.5 py-1 rounded-xs bg-primary-container text-on-primary-container text-xs font-bold tabular-nums">
                {quote.discountPct}% OFF por volumen
              </span>
            </div>

            {/* Product Select */}
            <div className="flex flex-col gap-1.5">
              <label htmlFor="wholesale-product" className="text-xs font-semibold text-ink-muted">
                Producto o combo base
              </label>
              <select
                id="wholesale-product"
                name="product"
                value={selectedId}
                onChange={(e) => setSelectedId(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-sm bg-surface border border-outline-variant text-ink text-sm font-medium hover:border-ink transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink cursor-pointer"
              >
                {products.map((item) => (
                  <option key={item.id} value={item.id} className="bg-surface-lowest text-ink">
                    {item.label} (Lista {formatARS(item.basePrice)})
                  </option>
                ))}
              </select>
            </div>

            {/* Quantity Picker */}
            <div className="flex flex-col gap-2.5">
              <div className="flex items-baseline justify-between">
                <label htmlFor="wholesale-qty-range" className="text-xs font-semibold text-ink-muted">
                  Cantidad de unidades
                </label>
                <span className="font-display text-lg font-bold text-ink tabular-nums">
                  {qty} unidades
                </span>
              </div>

              <input
                id="wholesale-qty-range"
                name="quantity"
                type="range"
                min={10}
                max={200}
                step={5}
                value={qty}
                aria-valuetext={`${qty} unidades`}
                onChange={(e) => setQty(Number(e.target.value))}
                className="w-full accent-ink cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink"
              />

              <div className="grid grid-cols-4 gap-2" role="group" aria-label="Cantidades sugeridas">
                {quickQuantities.map((preset) => {
                  const isSelected = qty === preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => setQty(preset)}
                      className={`py-2 rounded-xs text-xs font-semibold border transition-colors cursor-pointer tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                        isSelected
                          ? 'bg-ink text-on-primary border-ink'
                          : 'bg-surface text-ink-muted border-outline-variant hover:border-ink hover:text-ink'
                      }`}
                    >
                      {preset} u.
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Live Pricing Summary */}
            <div
              aria-live="polite"
              aria-atomic="true"
              className="rounded-sm bg-surface border border-outline-variant p-4 flex flex-col gap-2"
            >
              <div className="flex items-center justify-between text-xs text-ink-muted">
                <span>Valor unitario con descuento</span>
                <span className="font-semibold text-ink tabular-nums">
                  {formatARS(quote.unitPrice)} c/u
                </span>
              </div>
              <div className="flex items-center justify-between text-xs font-medium text-success">
                <span>Ahorro estimado frente a precio lista</span>
                <span className="font-semibold tabular-nums">- {formatARS(quote.savedAmount)}</span>
              </div>
              <div className="pt-2.5 mt-0.5 border-t border-outline-variant flex items-baseline justify-between gap-2">
                <span className="text-sm font-semibold text-ink">Total estimado</span>
                <span className="font-display text-2xl sm:text-3xl font-bold tracking-[-0.02em] text-ink tabular-nums">
                  {formatARS(quote.totalPrice)}
                </span>
              </div>
            </div>

            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full inline-flex items-center justify-center gap-2 min-h-[46px] px-5 rounded-sm bg-primary text-on-primary font-semibold text-sm text-center hover:bg-primary-hover transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Coordinar cotización por WhatsApp</span>
            </a>

            <p className="text-xs text-ink-muted text-center text-pretty">
              ¿Necesitás otro mix de productos o más de 200 u.? Escribinos al{' '}
              <a
                href={customMixUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-ink underline decoration-outline-variant underline-offset-4 hover:text-primary transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink tabular-nums"
              >
                {SITE_CONFIG.displayPhone}
              </a>
              .
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
