export interface WholesaleTier {
  minQty: number;
  discountPct: number;
  label: string;
}

export const SITE_CONFIG = {
  brandName: 'PFstudio',
  tagline: 'Sublimaciones a pedido',
  title: 'PFstudio — Sublimación HD a pedido · Tazas, Remeras y Regalos Personalizados',
  description:
    'Sublimación profesional desde 1 unidad o por mayor. Tazas, remeras, botellas térmicas, gorras y kits corporativos con muestra digital gratis antes de imprimir. Envíos a todo el país.',
  whatsappNumber: '5491145678900',
  displayPhone: '+54 9 11 4567-8900',
  instagramHandle: '@pfstudio.sublimacion',
  instagramUrl: 'https://instagram.com',
  schedule: 'Lunes a Viernes de 9 a 18 hs',
  location: 'CABA · Envíos a todo el país',
  productionTime: '48 hs hábiles',
  transferDiscountPct: 10,
  wholesaleTiers: [
    { minQty: 10, discountPct: 15, label: '10+ u.' },
    { minQty: 30, discountPct: 25, label: '30+ u.' },
    { minQty: 100, discountPct: 30, label: '100+ u.' },
  ] satisfies WholesaleTier[],
} as const;
