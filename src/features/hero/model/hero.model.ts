import { SITE_CONFIG } from '@shared/config/site';

export interface BenefitItem {
  title: string;
  desc: string;
  dotColor: string;
}

export const HERO_CONTENT = {
  eyebrow: 'Sublimación HD a pedido · Muestra digital gratis',
  headlinePrefix: 'Tu diseño, en lo que usás',
  headlineHighlight: 'todos los días',
  subcopy:
    'Tazas, remeras, botellas térmicas y regalos sublimados a pedido. Mandanos tu foto, frase o logo y te enviamos la vista previa sin cargo antes de imprimir.',
  primaryCta: { href: '#productos', label: 'Explorar catálogo' },
  secondaryCta: { href: '#empresas', label: 'Cotizar por mayor' },
  trustHighlights: [
    'Desde 1 unidad',
    `Listo en ${SITE_CONFIG.productionTime}`,
    SITE_CONFIG.location,
  ],
  rating: {
    score: '4.9 / 5',
    subtitle: '+500 pedidos entregados',
  },
  showcaseImage: {
    src: '/images/hero-showcase.jpg',
    alt: 'Taza cerámica, remera, botella térmica y tote bag sublimados con diseños CMYK a todo color',
  },
  proofBadge: {
    title: 'Tintas HD de alta durabilidad',
    subtitle: 'No se borra, no se cuartea ni destiñe',
    tag: 'Muestra previa $0',
  },
} as const;

export const BENEFITS: BenefitItem[] = [
  {
    title: 'Colores vibrantes HD',
    desc: 'Tintas de sublimación premium que se funden en la superficie sin relieve.',
    dotColor: 'bg-cmyk-cyan',
  },
  {
    title: 'Muestra previa sin cargo',
    desc: 'Te enviamos cómo queda tu diseño antes de pasar a estampado.',
    dotColor: 'bg-cmyk-magenta',
  },
  {
    title: `Listo en ${SITE_CONFIG.productionTime}`,
    desc: 'Producción rápida para regalos de último momento o eventos.',
    dotColor: 'bg-cmyk-yellow',
  },
  {
    title: `${SITE_CONFIG.transferDiscountPct}% OFF transferencia`,
    desc: 'Descuento directo abonando por transferencia + packs mayoristas.',
    dotColor: 'bg-primary',
  },
];
