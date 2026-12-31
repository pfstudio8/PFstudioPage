import { MessageCircle, Plus } from 'lucide-react';
import { useFaqController } from '../controller/useFaqController';

export default function FaqAccordionView() {
  const { items, openId, supportWhatsAppUrl, toggleItem } = useFaqController();

  return (
    <section
      id="preguntas"
      className="bg-surface-lowest border-t border-outline-variant py-16 md:py-24"
    >
      <div className="max-w-[1280px] mx-auto px-5 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14">
        {/* Sticky Editorial Intro Column */}
        <div className="lg:col-span-5 lg:sticky lg:top-24 lg:self-start flex flex-col gap-4">
          <h2 className="font-display text-[clamp(1.85rem,3.4vw,2.6rem)] leading-[1.06] font-bold tracking-[-0.03em] text-ink text-balance">
            Preguntas frecuentes
          </h2>
          <p className="text-[15px] sm:text-base text-ink-muted leading-relaxed text-pretty max-w-[42ch]">
            Detalles sobre formatos de archivo, cuidados de lavado, plazos de producción y entregas.
          </p>

          <div className="mt-4 pt-6 border-t border-outline-variant flex flex-col gap-3">
            <div className="font-display text-base font-bold text-ink">
              ¿Tenés dudas sobre la resolución de tu imagen?
            </div>
            <p className="text-sm text-ink-muted max-w-[40ch] leading-relaxed">
              Mandanos la foto o logo y te confirmamos en el momento si sirve para sublimar en alta definición.
            </p>
            <a
              href={supportWhatsAppUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1 inline-flex items-center justify-center gap-2 self-start min-h-[46px] px-5 rounded-full bg-ink text-on-primary text-sm font-semibold hover:bg-primary active:scale-[0.97] transition-[background-color,transform] duration-150 ease-[var(--ease-out)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Consultar por WhatsApp</span>
            </a>
          </div>
        </div>

        {/* Hairline Accordion Column */}
        <div className="lg:col-span-7 border-y border-outline-variant divide-y divide-outline-variant">
          {items.map((item) => {
            const isOpen = openId === item.id;
            const buttonId = `faq-trigger-${item.id}`;
            const panelId = `faq-panel-${item.id}`;
            return (
              <div key={item.id}>
                <h3>
                  <button
                    id={buttonId}
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onClick={() => toggleItem(item.id)}
                    className="w-full py-5 text-left flex items-center justify-between gap-4 cursor-pointer group focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                  >
                    <span className="font-display text-base sm:text-[17px] font-bold tracking-[-0.015em] text-ink [@media(hover:hover)_and_(pointer:fine)]:group-hover:text-primary transition-colors">
                      {item.pregunta}
                    </span>
                    <span
                      className={`w-7 h-7 rounded-full inline-flex items-center justify-center shrink-0 transition-[background-color,color,transform] duration-200 ease-[var(--ease-out)] group-active:scale-95 motion-reduce:transition-colors ${
                        isOpen
                          ? 'bg-primary text-on-primary'
                          : 'bg-surface-low text-ink-muted [@media(hover:hover)_and_(pointer:fine)]:group-hover:bg-surface-container [@media(hover:hover)_and_(pointer:fine)]:group-hover:text-ink'
                      }`}
                      aria-hidden="true"
                    >
                      <Plus
                        className={`w-3.5 h-3.5 transition-transform duration-200 ease-[var(--ease-out)] motion-reduce:transition-none ${
                          isOpen ? 'rotate-45' : ''
                        }`}
                      />
                    </span>
                  </button>
                </h3>
                <div
                  id={panelId}
                  role="region"
                  aria-labelledby={buttonId}
                  data-open={isOpen ? 'true' : 'false'}
                  inert={!isOpen || undefined}
                  className="pf-accordion-panel"
                >
                  <div>
                    <p className="pb-6 pr-8 text-sm sm:text-[15px] text-ink-muted leading-relaxed text-pretty max-w-[62ch]">
                      {item.respuesta}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
