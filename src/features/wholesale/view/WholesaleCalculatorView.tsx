import { MessageCircle } from 'lucide-react';
import { SITE_CONFIG } from '@shared/config/site';
import { formatARS } from '@shared/lib/format';
import { buildDirectWhatsAppUrl } from '@shared/lib/whatsapp';
import { useWholesaleController } from '../controller/useWholesaleController';

const TIER_ACCENTS = ['bg-cmyk-cyan', 'bg-cmyk-magenta', 'bg-cmyk-yellow'] as const;

export default function WholesaleCalculatorView() {
  const {
    selectedId,
    qty,
    quote,
    whatsappUrl,
    products,
    quickQuantities,
    setSelectedId,
    setQty,
  } = useWholesaleController();

  const customMixUrl = buildDirectWhatsAppUrl(
    `Hola ${SITE_CONFIG.brandName}, necesito cotizar un mix mayorista personalizado.`,
  );

  const retailTotal = quote.product.basePrice * quote.qty;

  return (
    <section
      id="empresas"
      className="border-t border-outline-variant bg-surface-low/80 py-16 md:py-24"
    >
      <div className="max-w-[1280px] mx-auto px-5 sm:px-6 lg:px-8">
        {/* Editorial Section Header — matches Catalog, Process & RealWork rhythm */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-end mb-10 md:mb-12">
          <div className="lg:col-span-7">
            <h2 className="font-display text-3xl sm:text-[40px] leading-[1.08] font-bold tracking-[-0.03em] text-ink text-balance">
              Pedidos mayoristas para marcas, eventos y egresados
            </h2>
          </div>
          <div className="lg:col-span-5">
            <p className="text-[15px] sm:text-base text-ink-muted leading-relaxed max-w-[46ch] text-pretty">
              Estimá tu presupuesto desde 10 unidades en segundos y coordiná la muestra digital y
              los plazos de entrega directo por WhatsApp.
            </p>
          </div>
        </div>

        {/* Print-Studio Passe-Partout Frame with Corner Crop Marks */}
        <div className="relative p-2.5 sm:p-4 rounded-md border border-outline/40 bg-surface-lowest/75">
          {/* Four Architectural Registration Crop Corners */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -top-px -left-px w-4 h-4 border-t-2 border-l-2 border-ink rounded-tl-[2px]"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -top-px -right-px w-4 h-4 border-t-2 border-r-2 border-ink rounded-tr-[2px]"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-px -left-px w-4 h-4 border-b-2 border-l-2 border-ink rounded-bl-[2px]"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-px -right-px w-4 h-4 border-b-2 border-r-2 border-ink rounded-br-[2px]"
          />

          {/* Framed Two-Pane Studio Quote Sheet */}
          <div className="overflow-hidden rounded-sm border-[1.5px] border-ink bg-surface-lowest shadow-[5px_5px_0_0_rgba(14,16,20,0.08)]">
            {/* Slim Workshop Sheet Header Strip */}
            <div className="px-5 sm:px-8 py-2.5 bg-surface border-b border-outline-variant flex items-center justify-between gap-3">
              <span className="text-xs font-semibold text-ink-muted">
                Hoja de presupuesto mayorista
              </span>
              <span className="hidden sm:inline text-xs text-outline">
                PFstudio · Taller
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-outline-variant">
            {/* Left Pane (7 cols): Product, Volume Ladder & Exact Quantity */}
            <div className="lg:col-span-7 p-6 sm:p-8 lg:p-10 flex flex-col gap-7">
              {/* Step 1: Base Product Select */}
              <div className="flex flex-col gap-2">
                <label htmlFor="wholesale-product" className="text-xs font-semibold text-ink">
                  Producto o combo base
                </label>
                <select
                  id="wholesale-product"
                  name="product"
                  value={selectedId}
                  onChange={(e) => setSelectedId(e.target.value)}
                  className="w-full min-h-[46px] px-3.5 rounded-sm bg-surface border border-outline-variant text-ink text-sm font-medium hover:border-ink transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink cursor-pointer"
                >
                  {products.map((item) => (
                    <option key={item.id} value={item.id} className="bg-surface-lowest text-ink">
                      {item.label} — Lista {formatARS(item.basePrice)}
                    </option>
                  ))}
                </select>
              </div>

              {/* Step 2: Interactive Volume Discount Ladder */}
              <div className="flex flex-col gap-2.5">
                <span className="text-xs font-semibold text-ink">Escala de descuento por volumen</span>
                <div
                  className="grid grid-cols-3 gap-2.5 sm:gap-3"
                  role="group"
                  aria-label="Escalas de descuento mayorista"
                >
                  {SITE_CONFIG.wholesaleTiers.map((tier, idx) => {
                    const isActive = quote.discountPct === tier.discountPct;
                    return (
                      <button
                        key={tier.minQty}
                        type="button"
                        aria-pressed={isActive}
                        onClick={() => setQty(tier.minQty)}
                        className={`relative overflow-hidden text-left p-3 sm:p-3.5 rounded-sm border transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                          isActive
                            ? 'bg-surface-lowest border-ink'
                            : 'bg-surface border-outline-variant hover:border-outline'
                        }`}
                      >
                        <span
                          className={`block w-6 h-[2px] mb-2.5 ${TIER_ACCENTS[idx] ?? 'bg-ink'} ${
                            isActive ? 'opacity-100' : 'opacity-45'
                          }`}
                          aria-hidden="true"
                        />
                        <span
                          className={`block font-mono-tech text-base sm:text-lg font-semibold tabular-nums leading-tight ${
                            isActive ? 'text-ink' : 'text-ink-muted'
                          }`}
                        >
                          {tier.discountPct}% OFF
                        </span>
                        <span className="block text-[11.5px] sm:text-xs text-ink-muted mt-0.5 tabular-nums">
                          Desde {tier.minQty} u.
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Step 3: Exact Quantity Slider, Direct Input & Quick Presets */}
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between gap-3">
                  <label htmlFor="wholesale-qty-input" className="text-xs font-semibold text-ink">
                    Cantidad de unidades
                  </label>
                  <div className="inline-flex items-center gap-1.5 rounded-sm border border-outline-variant bg-surface px-2.5 py-1 focus-within:border-ink focus-within:bg-surface-lowest transition-colors">
                    <input
                      id="wholesale-qty-input"
                      name="quantityExact"
                      type="number"
                      inputMode="numeric"
                      min={10}
                      max={500}
                      value={qty}
                      onChange={(e) => {
                        const parsed = Number(e.target.value);
                        if (Number.isFinite(parsed)) {
                          setQty(Math.min(500, Math.max(1, Math.floor(parsed))));
                        }
                      }}
                      onBlur={() => setQty((prev) => Math.min(500, Math.max(10, prev)))}
                      aria-label="Cantidad exacta de unidades"
                      className="w-14 bg-transparent text-right font-mono-tech text-base font-semibold text-ink tabular-nums focus:outline-none"
                    />
                    <span className="font-mono-tech text-xs text-ink-muted">u.</span>
                  </div>
                </div>

                <input
                  id="wholesale-qty-range"
                  name="quantity"
                  type="range"
                  min={10}
                  max={200}
                  step={5}
                  value={Math.min(200, Math.max(10, qty))}
                  aria-label="Deslizador de cantidad mayorista"
                  aria-valuetext={`${qty} unidades`}
                  onChange={(e) => setQty(Number(e.target.value))}
                  style={{
                    background: `linear-gradient(to right, var(--color-ink) 0%, var(--color-ink) ${Math.round(((Math.min(200, Math.max(10, qty)) - 10) / 190) * 100)}%, var(--color-outline-variant) ${Math.round(((Math.min(200, Math.max(10, qty)) - 10) / 190) * 100)}%, var(--color-outline-variant) 100%)`,
                  }}
                  className="w-full h-1.5 rounded-full appearance-none accent-ink cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink"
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
                        className={`py-2 rounded-xs font-mono-tech text-xs font-medium border transition-colors cursor-pointer tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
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

              {/* Editorial Craft & Billing Note */}
              <p className="mt-auto pt-5 border-t border-outline-variant font-editorial italic text-sm sm:text-[15px] text-ink-muted leading-relaxed text-pretty">
                Emitimos Factura A o B, trabajamos con muestra digital sin cargo antes de estampar y
                enviamos a todo el país.
              </p>
            </div>

            {/* Right Pane (5 cols): Live Studio Quote Receipt */}
            <div className="lg:col-span-5 bg-surface/85 p-6 sm:p-8 lg:p-10 flex flex-col justify-between gap-7">
              <div className="flex flex-col gap-5">
                <div className="flex items-center justify-between gap-3 pb-4 border-b border-outline-variant">
                  <span className="font-display text-base font-bold tracking-[-0.015em] text-ink">
                    Resumen del presupuesto
                  </span>
                  <span className="font-mono-tech px-2.5 py-1 rounded-xs bg-primary-container text-on-primary-container text-[11.5px] font-semibold tabular-nums">
                    {quote.discountPct}% OFF
                  </span>
                </div>

                {/* Selected Item Summary */}
                <div className="flex flex-col gap-1">
                  <span className="font-display text-lg font-bold tracking-[-0.015em] text-ink leading-snug">
                    {quote.product.label}
                  </span>
                  <span className="font-mono-tech text-xs text-ink-muted tabular-nums">
                    {quote.qty} unidades &times; {formatARS(quote.unitPrice)} c/u
                  </span>
                </div>

                {/* Line-by-line Pricing Ledger */}
                <div
                  aria-live="polite"
                  aria-atomic="true"
                  className="pt-4 border-t border-outline-variant flex flex-col gap-2.5"
                >
                  <div className="flex items-center justify-between text-xs text-ink-muted">
                    <span>Subtotal a precio lista</span>
                    <span className="font-mono-tech tabular-nums line-through">
                      {formatARS(retailTotal)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs text-ink-muted">
                    <span>Valor unitario mayorista</span>
                    <span className="font-mono-tech font-medium text-ink tabular-nums">
                      {formatARS(quote.unitPrice)} c/u
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs font-medium text-success">
                    <span>Ahorro por volumen</span>
                    <span className="font-mono-tech font-semibold tabular-nums">
                      - {formatARS(quote.savedAmount)}
                    </span>
                  </div>

                  <div className="pt-4 mt-2 border-t border-dashed border-outline flex items-baseline justify-between gap-3">
                    <span className="text-sm font-semibold text-ink">Total estimado</span>
                    <span className="font-mono-tech text-2xl sm:text-[30px] font-semibold tracking-[-0.03em] text-ink tabular-nums">
                      {formatARS(quote.totalPrice)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Action Block */}
              <div className="flex flex-col gap-3">
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2 min-h-[46px] px-5 rounded-sm bg-ink text-on-primary font-semibold text-sm text-center hover:bg-primary transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                >
                  <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Coordinar cotización por WhatsApp</span>
                </a>

                <p className="text-xs text-ink-muted text-center text-pretty leading-relaxed">
                  ¿Necesitás un mix de productos o más de 200 u.? Escribinos al{' '}
                  <a
                    href={customMixUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-mono-tech font-medium text-ink underline decoration-outline-variant underline-offset-4 hover:text-primary transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink tabular-nums"
                  >
                    {SITE_CONFIG.displayPhone}
                  </a>
                  .
                </p>
              </div>
            </div>
          </div>

          {/* Full 4-Color CMYK Calibration Seam (all 4 colors crisp on light paper) */}
          <div className="h-[3px] w-full cmyk-bar" aria-hidden="true"></div>
          </div>
        </div>
      </div>
    </section>
  );
}
