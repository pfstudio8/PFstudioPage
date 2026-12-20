import { SITE_CONFIG } from '@shared/config/site';

interface BenefitItem {
  title: string;
  desc: string;
  barColor: string;
}

export const HERO_CONTENT = {
  headline: 'Tu diseño en piezas que no se destiñen.',
  headlineLines: ['Tu diseño en', 'piezas que no', 'se destiñen.'],
  subcopy:
    'Sublimamos tazas, indumentaria, botellas térmicas y kits corporativos a pedido. Enviás tu archivo y revisás la muestra digital sin cargo antes de pasar a prensa.',
  primaryCta: { href: '/catalogo', label: 'Explorar catálogo' },
  secondaryCta: { href: '#empresas', label: 'Cotizar mayorista' },
  showcaseImage: {
    src: '/images/hero-showcase.jpg',
    width: 1200,
    height: 896,
    alt: 'Taza cerámica, remera, botella térmica y tote bag sublimados con diseños CMYK a todo color',
  },
} as const;

export const BENEFITS: BenefitItem[] = [
  {
    title: 'Tinta fundida sin relieve',
    desc: 'Se integra en cerámica y tela: resiste lavados intensos y microondas sin cuarteo.',
    barColor: 'bg-cmyk-cyan',
  },
  {
    title: 'Muestra digital previa',
    desc: 'Ajustamos encuadre y tonos por WhatsApp y solo prensamos cuando nos das el OK.',
    barColor: 'bg-cmyk-magenta',
  },
  {
    title: `Listo en ${SITE_CONFIG.productionTime}`,
    desc: 'Producción ágil en taller propio sin intermediarios, desde 1 unidad o tiradas grandes.',
    barColor: 'bg-cmyk-yellow',
  },
  {
    title: 'Factura A/B y envíos',
    desc: 'Retiro por taller en CABA o despacho asegurado por correo y motomensajería a todo el país.',
    barColor: 'bg-ink',
  },
];
