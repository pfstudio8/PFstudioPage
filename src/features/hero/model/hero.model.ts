import { SITE_CONFIG } from '@shared/config/site';

export interface BenefitItem {
  title: string;
  desc: string;
  dotColor: string;
}

export const HERO_CONTENT = {
  headline: 'Tu diseño en objetos que se usan todos los días',
  subcopy:
    'Sublimamos tazas, remeras, botellas térmicas y kits corporativos a pedido. Enviás tu foto, frase o logo y aprobás la vista previa sin cargo antes de imprimir.',
  primaryCta: { href: '#productos', label: 'Ver catálogo' },
  secondaryCta: { href: '#empresas', label: 'Cotizar por mayor' },
  trustHighlights: [
    'Desde 1 unidad',
    `Producción en ${SITE_CONFIG.productionTime}`,
    'Envíos a todo el país',
  ],
  showcaseImage: {
    src: '/images/hero-showcase.jpg',
    width: 1200,
    height: 896,
    alt: 'Taza cerámica, remera, botella térmica y tote bag sublimados con diseños CMYK a todo color',
  },
  proofCaption: {
    title: 'Muestra digital previa sin cargo',
    subtitle: 'Tintas HD fundidas en el material, no se borran ni cuartean',
    meta: 'Más de 500 pedidos entregados',
  },
} as const;

export const BENEFITS: BenefitItem[] = [
  {
    title: 'Colores nítidos sin relieve',
    desc: 'La tinta se funde en la cerámica o la tela: soporta lavados y microondas sin despegarse.',
    dotColor: 'bg-cmyk-cyan',
  },
  {
    title: 'Vista previa antes de imprimir',
    desc: 'Recibís el montaje digital por WhatsApp y solo estampamos cuando confirmás el diseño.',
    dotColor: 'bg-cmyk-magenta',
  },
  {
    title: `Listo en ${SITE_CONFIG.productionTime}`,
    desc: 'Producción ágil en taller propio para regalos puntuales, ferias y fechas de entrega.',
    dotColor: 'bg-cmyk-yellow',
  },
  {
    title: `${SITE_CONFIG.transferDiscountPct}% OFF por transferencia`,
    desc: 'Descuento directo al pagar por transferencia, acumulable con precios mayoristas.',
    dotColor: 'bg-ink',
  },
];
