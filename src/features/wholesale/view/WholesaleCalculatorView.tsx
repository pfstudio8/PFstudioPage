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
    <section id="empresas" className="max-w-[1200px] mx-auto px-5 sm:px-6 pb-16 md:pb-24">
      <div className="relative overflow-hidden rounded-2xl bg-surface-lowest text-ink border border-outline-variant">
        {/* Top CMYK registration bar — all 4 inks visible on light studio sheet */}
        <div className="h-1.5 w-full cmyk-bar" aria-hidden="true"></div>

        <div className="p-6 sm:p-10 lg:p-12 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          {/* Left Copy */}
          <div className="lg:col-span-6 flex flex-col gap-5">
            <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-[-0.025em] text-ink text-balance">
              Kits para empresas, eventos y egresados
            </h2>

            <p className="text-base text-ink-muted leading-relaxed max-w-[48ch] text-pretty">
              Calculá tu presupuesto estimado al instante. Armamos combos a medida desde 10 unidades
              con descuentos por volumen y entrega coordinada.
            </p>

            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-sm font-medium text-ink pt-4 border-t border-outline-variant/80">
              {perks.map((perk) => (
                <li key={perk.text} className="flex items-center gap-2.5">
                  <span
                    className={`w-2.5 h-2.5 rounded-full shrink-0 ${perk.dotClass}`}
                    aria-hidden="true"
                  ></span>
                  <span>{perk.text}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Right Interactive Studio Quote Sheet */}
          <div className="lg:col-span-6 bg-surface border border-outline-variant rounded-xl p-5 sm:p-6 flex flex-col gap-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-ink">
                <Calculator className="w-4 h-4 text-primary" aria-hidden="true" />
                <span>Cotizador mayorista</span>
              </div>
              <span className="px-2.5 py-1 rounded-md bg-primary-container text-on-primary-container text-xs font-extrabold tabular-nums">
                {quote.discountPct}% OFF aplicado
              </span>
            </div>

            {/* Product Select */}
            <div className="flex flex-col gap-1.5">
              <label htmlFor="wholesale-product" className="text-xs font-bold text-ink-muted">
                Elegí el producto o combo
              </label>
              <select
                id="wholesale-product"
                name="product"
                value={selectedId}
                onChange={(e) => setSelectedId(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-lg bg-surface-lowest border border-outline-variant text-ink text-sm font-semibold hover:border-outline transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary cursor-pointer"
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
              <div className="flex items-center justify-between">
                <label htmlFor="wholesale-qty-range" className="text-xs font-bold text-ink-muted">
                  Cantidad de unidades
                </label>
                <span className="font-display text-lg font-extrabold text-ink tabular-nums">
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
                className="w-full accent-primary cursor-pointer rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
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
                      className={`py-2 rounded-lg text-xs font-bold border transition-colors cursor-pointer tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                        isSelected
                          ? 'bg-ink text-on-primary border-ink'
                          : 'bg-surface-lowest text-ink-muted border-outline-variant hover:border-outline hover:text-ink'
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
              className="rounded-lg bg-surface-lowest border border-outline-variant p-4 flex flex-col gap-2"
            >
              <div className="flex items-center justify-between text-xs text-ink-muted">
                <span>Valor unitario con descuento</span>
                <span className="font-bold text-ink tabular-nums">
                  {formatARS(quote.unitPrice)} c/u
                </span>
              </div>
              <div className="flex items-center justify-between text-xs font-semibold text-success">
                <span>Ahorro estimado frente a precio lista</span>
                <span className="font-bold tabular-nums">- {formatARS(quote.savedAmount)}</span>
              </div>
              <div className="pt-2.5 mt-0.5 border-t border-outline-variant/80 flex items-baseline justify-between gap-2">
                <span className="text-sm font-bold text-ink">Total estimado</span>
                <span className="font-display text-2xl sm:text-3xl font-extrabold text-ink tabular-nums">
                  {formatARS(quote.totalPrice)}
                </span>
              </div>
            </div>

            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-4 sm:px-6 rounded-full bg-primary text-on-primary font-bold text-sm sm:text-[15px] text-center hover:bg-primary-hover transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Enviar cotización por WhatsApp</span>
            </a>

            <p className="text-xs text-ink-muted text-center text-pretty">
              ¿Necesitás otro mix de productos o más de 200 u.? Escribinos al{' '}
              <a
                href={customMixUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-ink underline decoration-outline-variant underline-offset-4 hover:text-primary transition-colors whitespace-nowrap rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary tabular-nums"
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
