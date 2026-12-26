import { SITE_CONFIG } from '@shared/config/site';

export const HERO_PRODUCTS = [
  { label: 'Botellas térmicas', query: 'botella', x: 25, y: 34 },
  { label: 'Tote bags', query: 'tote', x: 87, y: 29 },
  { label: 'Tazas', query: 'taza', x: 16, y: 76 },
] as const;

export const PRINTS = [
  {
    name: 'Flor',
    image: 'flor',
    ink: '#123ac9',
    paper: '#e0ebff',
    photoBase: '/images/taller',
    alt: 'Taza de flores, botella amarilla y bolsa de tela con tu estampa',
  },
  {
    name: 'Cerezas',
    image: 'cerezas',
    ink: '#cf1746',
    paper: '#ffe0e7',
    photoBase: '/images/taller-cerezas',
    alt: 'Taza de cerezas, botella rosa pastel y bolsa de tela con tu estampa',
  },
  {
    name: 'Planeta',
    image: 'planeta',
    ink: '#6024b6',
    paper: '#ede2ff',
    photoBase: '/images/taller-planeta',
    alt: 'Taza de planetas, botella lila pastel y bolsa de tela con tu estampa',
  },
] as const;

export const BENEFITS = [
  { icon: 'box', title: 'Desde 1 unidad', desc: 'Sin pedido mínimo' },
  { icon: 'proof', title: 'Muestra digital gratis', desc: 'Aprobás antes de imprimir' },
  { icon: 'clock', title: 'Producción rápida', desc: `En ${SITE_CONFIG.productionTime}` },
  { icon: 'truck', title: 'Envíos a todo el país', desc: 'O retirás en CABA' },
] as const;
