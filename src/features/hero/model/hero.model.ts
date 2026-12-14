import { SITE_CONFIG } from '@shared/config/site';

interface BenefitItem {
  title: string;
  desc: string;
  barColor: string;
}

export const HERO_CONTENT = {
  headline: 'Sublimación de precisión para tus diseños.',
  subcopy:
    'Estampamos tazas, indumentaria, botellas térmicas y kits corporativos a pedido. Enviás tu archivo y aprobás la vista previa digital sin cargo antes de pasar a prensa.',
  primaryCta: { href: '#productos', label: 'Explorar catálogo' },
  secondaryCta: { href: '#empresas', label: 'Pedidos mayoristas' },
  showcaseImage: {
    src: '/images/hero-showcase.jpg',
    width: 1200,
    height: 896,
    alt: 'Taza cerámica, remera, botella térmica y tote bag sublimados con diseños CMYK a todo color',
  },
  proofCaption: {
    left: 'Muestra digital previa sin cargo en cada pedido',
    right: `Desde 1 unidad — Producción en ${SITE_CONFIG.productionTime}`,
  },
} as const;

export const BENEFITS: BenefitItem[] = [
  {
    title: 'Tinta fundida sin relieve',
    desc: 'Se integra en la cerámica y la tela: resiste lavados y microondas sin cuarteo.',
    barColor: 'bg-cmyk-cyan',
  },
  {
    title: 'Vista previa antes de imprimir',
    desc: 'Recibís el montaje digital por WhatsApp y solo estampamos con tu aprobación.',
    barColor: 'bg-cmyk-magenta',
  },
  {
    title: `Listo en ${SITE_CONFIG.productionTime}`,
    desc: 'Producción en taller propio con envíos a todo el país y retiro en CABA.',
    barColor: 'bg-cmyk-yellow',
  },
  {
    title: `${SITE_CONFIG.transferDiscountPct}% OFF por transferencia`,
    desc: 'Descuento directo al abonar por transferencia en compras por unidad.',
    barColor: 'bg-ink',
  },
];
