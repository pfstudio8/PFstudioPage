import { apiFetch } from './api';

export interface ApiCategoryPayload {
  codigo: string;
  nombre: string;
}

export interface ApiProductPayload {
  codigo: string;
  nombre: string;
  categoriaCodigo: string;
  detalle: string;
  spec: string;
  precioBase: number;
  descuentoPct?: number;
  badge: string | null;
  imagen: string;
  alt: string;
  variantes: { codigo: string; label: string; extraPrice: number; stock?: number }[];
}

export interface PublicCatalog {
  categories?: ApiCategoryPayload[];
  products: ApiProductPayload[];
}

const TTL_MS = 60_000;
let cached: PublicCatalog | null = null;
let loadedAt = 0;
let inFlight: Promise<PublicCatalog> | null = null;

/** Page-local cache only; checkout continues to validate prices and stock on the server. */
export function loadPublicCatalog(): Promise<PublicCatalog> {
  if (inFlight) return inFlight;
  if (cached && Date.now() - loadedAt < TTL_MS) return Promise.resolve(cached);
  inFlight = apiFetch<PublicCatalog>('/api/catalog')
    .then(data => {
      if (!Array.isArray(data.products)) throw new Error('Catálogo no disponible');
      cached = data;
      loadedAt = Date.now();
      return data;
    })
    .finally(() => { inFlight = null; });
  return inFlight;
}
