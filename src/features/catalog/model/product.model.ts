export type ProductCategory = string;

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
  badge: string | null;
  imagen: string;
  alt: string;
  variantes: ProductVariant[];
}

export const CATEGORY_LABELS: Record<CatalogFilter, string> = {
  todos: 'Todos',
  hogar: 'Hogar y oficina',
  indumentaria: 'Indumentaria',
  accesorios: 'Accesorios y regalos',
};

export const FILTER_TABS: CatalogFilter[] = ['todos', 'hogar', 'indumentaria', 'accesorios'];

export const PRODUCTS: Product[] = [
  {
    id: 'taza',
    nombre: 'Taza cerámica AAA',
    categoria: 'hogar',
    detalle: 'Brillo espejo y colores vibrantes. Ideal para regalos o escritorios.',
    spec: '325 ml · Apta microondas',
    precioBase: 8500,
    badge: 'Más pedido',
    imagen: '/images/product-taza.jpg',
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
    categoria: 'hogar',
    detalle: 'Acero inoxidable doble pared que mantiene frío y calor por horas.',
    spec: 'Acero 304 · Doble pared',
    precioBase: 14500,
    badge: 'Nuevo',
    imagen: '/images/product-botella.jpg',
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
    categoria: 'hogar',
    detalle: 'Superficie de tela microtejida de alta precisión y base antideslizante.',
    spec: 'Neoprene 3 mm · Full color',
    precioBase: 7200,
    badge: null,
    imagen: '/images/product-mousepad.jpg',
    alt: 'Mouse pad rectangular sublimado con ondas cyan, magenta y amarillo',
    variantes: [
      { id: 'clasico', label: 'Clásico 22×18 cm', extraPrice: 0 },
      { id: 'gamer-xl', label: 'Gamer XL 70×30 cm', extraPrice: 5500 },
    ],
  },
  {
    id: 'remera',
    nombre: 'Remera unisex premium',
    categoria: 'indumentaria',
    detalle: 'Tacto suave que no se cuartea ni destiñe con los lavados.',
    spec: 'Modal / Spun · Tintas HD',
    precioBase: 18900,
    badge: 'Top ventas',
    imagen: '/images/product-remera.jpg',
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
    categoria: 'indumentaria',
    detalle: 'Abrigo cómodo con capucha forrada para marcas, egresados y equipos.',
    spec: 'Frisa invisible · Frente o espalda',
    precioBase: 32500,
    badge: 'Equipos',
    imagen: '/images/product-buzo.jpg',
    alt: 'Buzo canguro blanco sublimado con estampa artística a todo color',
    variantes: [
      { id: 'talle-s', label: 'Talle S', extraPrice: 0 },
      { id: 'talle-m', label: 'Talle M', extraPrice: 0 },
      { id: 'talle-l', label: 'Talle L', extraPrice: 0 },
      { id: 'talle-xl', label: 'Talle XL', extraPrice: 0 },
      { id: 'talle-xxl', label: 'Talle XXL', extraPrice: 0 },
    ],
  },
  {
    id: 'deportiva',
    nombre: 'Camiseta Dry-Fit',
    categoria: 'indumentaria',
    detalle: 'Tela técnica respirable ideal para torneos, running y clubes.',
    spec: 'Dry-Fit · Secado rápido',
    precioBase: 16500,
    badge: null,
    imagen: '/images/product-deportiva.jpg',
    alt: 'Camiseta deportiva blanca dry-fit sublimada con diseño geométrico dinámico',
    variantes: [
      { id: 'talle-s', label: 'Talle S', extraPrice: 0 },
      { id: 'talle-m', label: 'Talle M', extraPrice: 0 },
      { id: 'talle-l', label: 'Talle L', extraPrice: 0 },
      { id: 'talle-xl', label: 'Talle XL', extraPrice: 0 },
    ],
  },
  {
    id: 'gorra',
    nombre: 'Gorra trucker',
    categoria: 'accesorios',
    detalle: 'Frente blanco sublimable de alta densidad con red trasera regulable.',
    spec: 'Talle único · Ajuste plástico',
    precioBase: 9800,
    badge: null,
    imagen: '/images/product-gorra.jpg',
    alt: 'Gorra trucker sublimada con emblema retro a todo color',
    variantes: [
      { id: 'negra', label: 'Red negra', extraPrice: 0 },
      { id: 'azul', label: 'Red azul', extraPrice: 0 },
      { id: 'magenta', label: 'Red magenta', extraPrice: 0 },
    ],
  },
  {
    id: 'totebag',
    nombre: 'Tote bag de lienzo',
    categoria: 'accesorios',
    detalle: 'Bolsa reutilizable resistente para ferias, marcas y souvenirs.',
    spec: 'Lienzo reforzado · Full color',
    precioBase: 11200,
    badge: 'Ideal souvenir',
    imagen: '/images/product-totebag.jpg',
    alt: 'Tote bag de lienzo sublimada con ilustración botánica colorida',
    variantes: [
      { id: 'clasica', label: 'Clásica 35×40 cm', extraPrice: 0 },
      { id: 'fuelle', label: 'Con fuelle', extraPrice: 1800 },
    ],
  },
  {
    id: 'chopp',
    nombre: 'Chopp esmerilado',
    categoria: 'accesorios',
    detalle: 'Vidrio satinado grueso de 500 ml para barras, eventos y regalos.',
    spec: '500 ml · Vidrio esmerilado',
    precioBase: 11800,
    badge: 'Regalo ideal',
    imagen: '/images/product-chopp.jpg',
    alt: 'Chopp cervecero de vidrio esmerilado sublimado con diseño artesanal',
    variantes: [
      { id: 'solo', label: 'Chopp solo', extraPrice: 0 },
      { id: 'caja', label: 'Con caja regalo', extraPrice: 1500 },
    ],
  },
];

export function findProductById(productId: string): Product | undefined {
  return PRODUCTS.find((product) => product.id === productId);
}

export function findVariantById(product: Product, variantId: string): ProductVariant {
  return product.variantes.find((variant) => variant.id === variantId) ?? product.variantes[0];
}

export function getProductsByCategory(filter: CatalogFilter): Product[] {
  return filter === 'todos'
    ? PRODUCTS
    : PRODUCTS.filter((product) => product.categoria === filter);
}

export function getCategoryCount(filter: CatalogFilter): number {
  return getProductsByCategory(filter).length;
}

export function getVariantUnitPrice(product: Product, variant: ProductVariant): number {
  return product.precioBase + variant.extraPrice;
}
