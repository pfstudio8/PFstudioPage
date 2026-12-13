export interface GalleryProject {
  id: string;
  titulo: string;
  categoria: string;
  cantidad: string;
  detalle: string;
  imagen: string;
  alt: string;
}

export interface Testimonial {
  id: string;
  nombre: string;
  rol: string;
  texto: string;
  producto: string;
}

export const GALLERY_PROJECTS: GalleryProject[] = [
  {
    id: 'onboarding-tech',
    titulo: 'Kits de bienvenida corporativos',
    categoria: 'Empresas',
    cantidad: '50 kits',
    detalle: 'Taza cerámica, botella térmica y tote bag personalizados con identidad de marca.',
    imagen: '/images/gallery-corporate.jpg',
    alt: 'Caja corporativa con taza, botella térmica y tote bag sublimados haciendo juego',
  },
  {
    id: 'souvenirs-eventos',
    titulo: 'Souvenirs para cumpleaños y eventos',
    categoria: 'Eventos',
    cantidad: '30 unidades',
    detalle: 'Tazas y bolsas personalizadas con ilustraciones a medida y packaging individual.',
    imagen: '/images/product-totebag.jpg',
    alt: 'Tote bag de lienzo sublimada con ilustración botánica y CMYK para souvenirs y eventos',
  },
  {
    id: 'drops-indumentaria',
    titulo: 'Cápsulas y merchandising para marcas',
    categoria: 'Indumentaria',
    cantidad: '25 remeras',
    detalle: 'Estampas de alta definición sin relieve que resisten lavados intensivos.',
    imagen: '/images/product-remera.jpg',
    alt: 'Remera blanca sublimada con estampa gráfica moderna CMYK',
  },
  {
    id: 'regalo-unico',
    titulo: 'Regalos únicos desde 1 unidad',
    categoria: 'Personalizado',
    cantidad: '1 unidad',
    detalle: 'Fotos, dedicatorias o ilustraciones con muestra previa antes de estampar.',
    imagen: '/images/product-taza.jpg',
    alt: 'Taza cerámica sublimada a todo color lista para regalar',
  },
];

export const TESTIMONIALS: Testimonial[] = [
  {
    id: 't1',
    nombre: 'Camila R.',
    rol: 'Emprendedora · Palermo',
    texto:
      'Pedí 20 tote bags y tazas para un lanzamiento. Me mandaron la vista previa en el día y los colores quedaron idénticos a mi logo.',
    producto: 'Tote bags + Tazas AAA',
  },
  {
    id: 't2',
    nombre: 'Martín G.',
    rol: 'People & Culture · Startup IT',
    texto:
      'Resolvimos los welcome kits del equipo en menos de una semana con Factura A. La botella térmica y la taza tienen una calidad increíble.',
    producto: '50 Kits Corporativos',
  },
  {
    id: 't3',
    nombre: 'Lucía P.',
    rol: 'Cliente particular · Córdoba',
    texto:
      'Encargué una taza mágica con una foto familiar y llegó súper protegida. Tenía miedo de que salga pixelada pero me ayudaron a ajustarla.',
    producto: 'Taza mágica (1 unidad)',
  },
];
