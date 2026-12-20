import { applyDiscount } from '@shared/lib/format';

type ProductCategory = string;

export type CatalogFilter = 'todos' | ProductCategory;

export interface CatalogCategoryTab {
  codigo: string;
  nombre: string;
}

export interface ProductVariant {
  id: string;
  label: string;
  extraPrice: number;
  stock?: number;
}

export interface Product {
  id: string;
  nombre: string;
  categoria: ProductCategory;
  detalle: string;
  spec: string;
  precioBase: number;
  /** Porcentaje de descuento activo gestionado desde el panel (0–99). */
  descuentoPct?: number;
  /** Precio de lista previo (fallback estático para mostrar descuento tachado). */
  precioAnterior?: number;
  /** Puntuación promedio 0–5. */
  rating?: number;
  /** Cantidad de opiniones. */
  reviews?: number;
  /** Muestra el chip "Entrega rápida". */
  entregaRapida?: boolean;
  badge: string | null;
  imagen: string;
  imagenes?: string[];
  alt: string;
  variantes: ProductVariant[];
}

export const CATEGORY_LABELS: Record<CatalogFilter, string> = {
  todos: 'Todos',
  polimero: 'Polímero',
  vinilo: 'Vinilo',
  'vasos-tazas': 'Vasos & Tazas',
  textil: 'Textil',
  aluminio: 'Aluminio',
  carton: 'Cartón',
  friselina: 'Friselina',
};

export const FILTER_TABS: CatalogFilter[] = [
  'todos',
  'polimero',
  'vinilo',
  'vasos-tazas',
  'textil',
  'aluminio',
  'carton',
  'friselina',
];

export const PRODUCTS: Product[] = [
  {
    id: 'taza',
    nombre: 'Taza cerámica AAA',
    categoria: 'vasos-tazas',
    detalle: 'Brillo espejo y colores vibrantes. Ideal para regalos o escritorios.',
    spec: '325 ml, apta microondas',
    precioBase: 8500,
    precioAnterior: 10000,
    rating: 4.8,
    reviews: 124,
    entregaRapida: true,
    badge: 'Más pedido',
    imagen: '/images/product-taza.jpg',
    imagenes: ['/images/product-taza.jpg', '/images/auth-studio.jpg', '/images/hero-showcase.jpg'],
    alt: 'Taza de cerámica blanca AAA sublimada con diseño geométrico CMYK a todo color',
    variantes: [
      { id: 'comun', label: 'Blanca', extraPrice: 0 },
      { id: 'interior-color', label: 'Interior color', extraPrice: 900 },
      { id: 'magica', label: 'Mágica negra', extraPrice: 2000 },
    ],
  },
  {
    id: 'botella',
    nombre: 'Botella térmica 500ml',
    categoria: 'aluminio',
    detalle: 'Acero inoxidable doble pared que mantiene frío y calor por horas.',
    spec: 'Acero 304, doble pared',
    precioBase: 14500,
    rating: 4.6,
    reviews: 38,
    badge: 'Nuevo',
    imagen: '/images/product-botella.jpg',
    imagenes: ['/images/product-botella.jpg', '/images/gallery-corporate.jpg', '/images/hero-showcase.jpg'],
    alt: 'Botella térmica blanca mate sublimada con ilustración minimalista',
    variantes: [
      { id: 'blanca', label: 'Blanca mate', extraPrice: 0 },
      { id: 'plateada', label: 'Plateada', extraPrice: 0 },
      { id: 'deportiva', label: 'Tapa deportiva', extraPrice: 1200 },
    ],
  },
  {
    id: 'mousepad',
    nombre: 'Mouse pad HD',
    categoria: 'polimero',
    detalle: 'Superficie de tela microtejida de alta precisión y base antideslizante.',
    spec: 'Neoprene 3 mm, full color',
    precioBase: 7200,
    precioAnterior: 8500,
    rating: 4.5,
    reviews: 52,
    entregaRapida: true,
    badge: null,
    imagen: '/images/product-mousepad.jpg',
    imagenes: ['/images/product-mousepad.jpg', '/images/auth-studio.jpg'],
    alt: 'Mouse pad rectangular sublimado con ondas cyan, magenta y amarillo',
    variantes: [
      { id: 'clasico', label: 'Clásico 22×18 cm', extraPrice: 0 },
      { id: 'gamer-xl', label: 'Gamer XL 70×30 cm', extraPrice: 5500 },
    ],
  },
  {
    id: 'remera',
    nombre: 'Remera unisex premium',
    categoria: 'textil',
    detalle: 'Tacto suave que no se cuartea ni destiñe con los lavados.',
    spec: 'Modal o spun, tintas HD',
    precioBase: 18900,
    rating: 4.9,
    reviews: 210,
    entregaRapida: true,
    badge: 'Top ventas',
    imagen: '/images/product-remera.jpg',
    imagenes: ['/images/product-remera.jpg', '/images/hero-showcase.jpg'],
    alt: 'Remera blanca sublimada con estampa gráfica moderna CMYK',
    variantes: [
      { id: 'talle-s', label: 'Talle S', extraPrice: 0 },
      { id: 'talle-m', label: 'Talle M', extraPrice: 0 },
      { id: 'talle-l', label: 'Talle L', extraPrice: 0 },
      { id: 'talle-xl', label: 'Talle XL', extraPrice: 0 },
      { id: 'talle-xxl', label: 'Talle XXL', extraPrice: 0 },
    ],
  },
  {
    id: 'buzo',
    nombre: 'Buzo canguro frisa',
    categoria: 'textil',
    detalle: 'Abrigo cómodo con estampa de gran formato en frente o espalda.',
    spec: 'Frisa invisible · Unisex',
    precioBase: 36500,
    precioAnterior: 42000,
    rating: 4.7,
    reviews: 19,
    badge: null,
    imagen: '/images/product-buzo.jpg',
    imagenes: ['/images/product-buzo.jpg', '/images/hero-showcase.jpg'],
    alt: 'Buzo canguro gris melange sublimado con arte tipográfico moderno',
    variantes: [
      { id: 'talle-s', label: 'Talle S', extraPrice: 0 },
      { id: 'talle-m', label: 'Talle M', extraPrice: 0 },
      { id: 'talle-l', label: 'Talle L', extraPrice: 0 },
      { id: 'talle-xl', label: 'Talle XL', extraPrice: 0 },
    ],
  },
  {
    id: 'deportiva',
    nombre: 'Camiseta deportiva Dry-Fit',
    categoria: 'textil',
    detalle: 'Tela respirable de secado rápido ideal para equipos, clubes y maratones.',
    spec: 'Set deportivo · Full print',
    precioBase: 21500,
    rating: 4.4,
    reviews: 27,
    badge: 'Equipos',
    imagen: '/images/product-deportiva.jpg',
    imagenes: ['/images/product-deportiva.jpg', '/images/hero-showcase.jpg'],
    alt: 'Camiseta deportiva Dry-Fit sublimada full print con trazos dinámicos',
    variantes: [
      { id: 'talle-s', label: 'Talle S', extraPrice: 0 },
      { id: 'talle-m', label: 'Talle M', extraPrice: 0 },
      { id: 'talle-l', label: 'Talle L', extraPrice: 0 },
      { id: 'talle-xl', label: 'Talle XL', extraPrice: 0 },
    ],
  },
  {
    id: 'gorra',
    nombre: 'Gorra trucker personalizada',
    categoria: 'textil',
    detalle: 'Frente blanco de alta definición con red trasera y ajuste regulable.',
    spec: 'Talle único · Regulable',
    precioBase: 9800,
    rating: 4.3,
    reviews: 11,
    entregaRapida: true,
    badge: null,
    imagen: '/images/product-gorra.jpg',
    imagenes: ['/images/product-gorra.jpg', '/images/hero-showcase.jpg'],
    alt: 'Gorra trucker negra y blanca con logo geométrico sublimado',
    variantes: [
      { id: 'negra', label: 'Negra / Blanca', extraPrice: 0 },
      { id: 'azul', label: 'Azul / Blanca', extraPrice: 0 },
      { id: 'roja', label: 'Roja / Blanca', extraPrice: 0 },
    ],
  },
  {
    id: 'totebag',
    nombre: 'Tote bag lienzo',
    categoria: 'textil',
    detalle: 'Bolsa reutilizable resistente con manijas reforzadas. Ideal eventos y ferias.',
    spec: '38×42 cm · Lienzo grueso',
    precioBase: 11200,
    precioAnterior: 13000,
    rating: 4.6,
    reviews: 33,
    badge: 'Eco',
    imagen: '/images/product-totebag.jpg',
    imagenes: ['/images/product-totebag.jpg', '/images/gallery-corporate.jpg', '/images/hero-showcase.jpg'],
    alt: 'Tote bag de lienzo natural sublimada con ilustración botánica colorida',
    variantes: [
      { id: 'natural', label: 'Natural', extraPrice: 0 },
      { id: 'blanca', label: 'Blanca', extraPrice: 0 },
    ],
  },
  {
    id: 'chopp',
    nombre: 'Chopp cervecero esmerilado',
    categoria: 'vasos-tazas',
    detalle: 'Vidrio grueso de 500 ml con terminación mate translúcida ultra duradera.',
    spec: '500 ml · Vidrio grueso',
    precioBase: 13800,
    rating: 4.8,
    reviews: 46,
    entregaRapida: true,
    badge: 'Regalo',
    imagen: '/images/product-chopp.jpg',
    imagenes: ['/images/product-chopp.jpg', '/images/auth-studio.jpg'],
    alt: 'Chopp cervecero de vidrio esmerilado sublimado con escudo personalizado',
    variantes: [
      { id: 'esmerilado', label: 'Esmerilado', extraPrice: 0 },
      { id: 'transparente', label: 'Transparente', extraPrice: 0 },
    ],
  },
];

export function findProductById(productId: string): Product | undefined {
  return PRODUCTS.find((product) => product.id === productId);
}

export function findVariantById(product: Product, variantId: string): ProductVariant {
  return product.variantes.find((variant) => variant.id === variantId) ?? product.variantes[0];
}

export function getVariantUnitPrice(product: Product, variant: ProductVariant): number {
  const listPrice = product.precioBase + variant.extraPrice;
  const pct = Number(product.descuentoPct || 0);
  return pct > 0 ? applyDiscount(listPrice, pct) : listPrice;
}
