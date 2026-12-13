import { Building2, Calculator, CheckCircle2, MessageCircle } from 'lucide-react';
import { SITE_CONFIG } from '@shared/config/site';
import { formatARS } from '@shared/lib/format';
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

  return (
    <section id="empresas" className="max-w-[1200px] mx-auto px-5 sm:px-6 pb-16 md:pb-24">
      <div className="relative overflow-hidden rounded-3xl bg-ink text-on-primary border border-ink shadow-xl">
        {/* Top CMYK accent bar */}
        <div className="h-1.5 w-full cmyk-bar" aria-hidden="true"></div>

        <div className="p-6 sm:p-10 lg:p-12 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          {/* Left Copy */}
          <div className="lg:col-span-6 flex flex-col gap-5">
            <span className="inline-flex items-center gap-2 self-start px-3.5 py-1.5 rounded-full bg-white/10 text-cmyk-yellow text-xs font-bold border border-white/15">
              <Building2 className="w-3.5 h-3.5" aria-hidden="true" />
              Empresas, eventos y egresados
            </span>

            <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-white text-balance">
              ¿Necesitás kits para tu equipo o evento?
            </h2>

            <p className="text-base text-white/75 leading-relaxed max-w-lg">
              Calculá tu presupuesto estimado al instante. Armamos combos a medida desde 10 unidades
              con descuentos escalonados y entrega coordinada.
            </p>

            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm text-white/85 pt-1">
              {perks.map((perk) => (
                <li key={perk.text} className="flex items-center gap-2">
                  <CheckCircle2 className={`w-4 h-4 shrink-0 ${perk.dotClass}`} aria-hidden="true" />
                  <span>{perk.text}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Right Interactive Calculator */}
          <div className="lg:col-span-6 bg-white/[0.06] border border-white/15 rounded-2xl p-5 sm:p-6 flex flex-col gap-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <Calculator className="w-4 h-4 text-cmyk-cyan" aria-hidden="true" />
                <span>Cotizador mayorista instantáneo</span>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-primary text-on-primary text-xs font-extrabold tabular-nums">
                {quote.discountPct}% OFF aplicado
              </span>
            </div>

            {/* Product Select */}
            <div className="flex flex-col gap-1.5">
              <label htmlFor="wholesale-product" className="text-xs font-semibold text-white/70">
                Elegí el producto o combo
              </label>
              <select
                id="wholesale-product"
                value={selectedId}
                onChange={(e) => setSelectedId(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-ink border border-white/20 text-white text-sm font-semibold focus:outline-2 focus:outline-primary cursor-pointer"
              >
                {products.map((item) => (
                  <option key={item.id} value={item.id} className="bg-ink text-white">
                    {item.label} — Lista {formatARS(item.basePrice)}
                  </option>
                ))}
              </select>
            </div>

            {/* Quantity Picker */}
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <label htmlFor="wholesale-qty-range" className="text-xs font-semibold text-white/70">
                  Cantidad de unidades
                </label>
                <span className="font-display text-lg font-extrabold text-white tabular-nums">
                  {qty} unidades
                </span>
              </div>

              <input
                id="wholesale-qty-range"
                type="range"
                min={10}
                max={200}
                step={5}
                value={qty}
                onChange={(e) => setQty(Number(e.target.value))}
                className="w-full accent-primary cursor-pointer"
              />

              <div className="grid grid-cols-4 gap-2">
                {quickQuantities.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setQty(preset)}
                    className={`py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer tabular-nums ${
                      qty === preset
                        ? 'bg-white text-ink border-white'
                        : 'bg-white/5 text-white/80 border-white/15 hover:bg-white/15'
                    }`}
                  >
                    {preset} u.
                  </button>
                ))}
              </div>
            </div>

            {/* Live Pricing Summary */}
            <div className="rounded-xl bg-black/25 border border-white/10 p-4 flex flex-col gap-2">
              <div className="flex items-center justify-between text-xs text-white/70">
                <span>Valor unitario con descuento</span>
                <span className="font-bold text-white tabular-nums">
                  {formatARS(quote.unitPrice)} c/u
                </span>
              </div>
              <div className="flex items-center justify-between text-xs text-cmyk-yellow">
                <span>Ahorro estimado frente a precio lista</span>
                <span className="font-bold tabular-nums">- {formatARS(quote.savedAmount)}</span>
              </div>
              <div className="pt-2 border-t border-white/10 flex items-baseline justify-between">
                <span className="text-sm font-bold text-white">Total estimado</span>
                <span className="font-display text-2xl sm:text-3xl font-extrabold text-white tabular-nums">
                  {formatARS(quote.totalPrice)}
                </span>
              </div>
            </div>

            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-6 rounded-full bg-primary text-on-primary font-bold text-sm sm:text-[15px] hover:bg-primary-hover transition-colors shadow-sm"
            >
              <MessageCircle className="w-4 h-4" aria-hidden="true" />
              <span>Enviar esta cotización por WhatsApp</span>
            </a>

            <p className="text-[11px] text-white/55 text-center">
              ¿Necesitás otro mix de productos o más de 200 u.? Escribinos al{' '}
              {SITE_CONFIG.displayPhone}.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
