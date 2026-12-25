import { SITE_CONFIG } from '@shared/config/site';

export const HERO_PRODUCTS = [
  { label: 'Botellas térmicas', query: 'botella', x: 30, y: 32 },
  { label: 'Tote bags', query: 'tote', x: 84, y: 56 },
  { label: 'Tazas', query: 'taza', x: 21, y: 70 },
] as const;

export const BENEFITS = [
  { title: 'Desde 1 unidad', desc: 'Sin pedido mínimo' },
  { title: 'Muestra digital gratis', desc: 'Aprobás antes de imprimir' },
  { title: 'Producción rápida', desc: `En ${SITE_CONFIG.productionTime}` },
  { title: 'Envíos a todo el país', desc: 'O retirás en CABA' },
] as const;
