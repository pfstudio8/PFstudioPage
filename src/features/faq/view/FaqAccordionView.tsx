import { ChevronDown, MessageCircle } from 'lucide-react';
import { useFaqController } from '../controller/useFaqController';

export default function FaqAccordionView() {
  const { items, openId, supportWhatsAppUrl, toggleItem } = useFaqController();

  return (
    <section
      id="preguntas"
      className="bg-surface-lowest border-t border-outline-variant py-14 md:py-20"
    >
      <div className="max-w-[1200px] mx-auto px-5 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-10">
        {/* Intro Column */}
        <div className="lg:col-span-5 flex flex-col gap-4">
          <span className="text-xs font-bold uppercase tracking-wider text-primary">
            Despejá tus dudas
          </span>
          <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-ink">
            Preguntas frecuentes
          </h2>
          <p className="text-base text-ink-muted leading-relaxed">
            Todo lo que necesitás saber sobre archivos, lavados, tiempos de entrega y pedidos por
            cantidad.
          </p>

          <div className="mt-2 p-5 rounded-2xl bg-surface border border-outline-variant flex flex-col gap-3">
            <div className="font-display text-base font-bold text-ink">
              ¿Tenés una idea puntual o duda con tu imagen?
            </div>
            <p className="text-sm text-ink-muted">
              Mandanos la foto o logo y te decimos en el momento si sirve para estampar.
            </p>
            <a
              href={supportWhatsAppUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 self-start min-h-[42px] px-5 rounded-full bg-ink text-on-primary text-sm font-bold hover:opacity-90 transition-opacity"
            >
              <MessageCircle className="w-4 h-4" aria-hidden="true" />
              <span>Consultar por WhatsApp</span>
            </a>
          </div>
        </div>

        {/* Accordion Column */}
        <div className="lg:col-span-7 flex flex-col gap-3">
          {items.map((item) => {
            const isOpen = openId === item.id;
            return (
              <div
                key={item.id}
                className="rounded-2xl border border-outline-variant bg-surface overflow-hidden transition-colors"
              >
                <h3>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={`faq-panel-${item.id}`}
                    onClick={() => toggleItem(item.id)}
                    className="w-full px-5 py-4 text-left flex items-center justify-between gap-4 cursor-pointer hover:bg-surface-low transition-colors"
                  >
                    <span className="font-display text-base sm:text-lg font-bold text-ink">
                      {item.pregunta}
                    </span>
                    <ChevronDown
                      className={`w-5 h-5 text-ink-muted shrink-0 transition-transform duration-200 ${
                        isOpen ? 'rotate-180 text-primary' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                </h3>
                {isOpen && (
                  <div id={`faq-panel-${item.id}`} className="px-5 pb-5 pt-0.5">
                    <p className="text-sm sm:text-[15px] text-ink-muted leading-relaxed">
                      {item.respuesta}
                    </p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
