import { apiFetch } from './api';
import { matchesCatalogQuery, normalizeCatalogText } from './catalogSearch';

interface SearchProduct {
  codigo: string;
  nombre: string;
  categoriaCodigo: string;
  detalle?: string;
  spec?: string;
  badge?: string | null;
  imagen?: string;
  variantes?: { label: string }[];
}
interface SearchCatalog {
  products: SearchProduct[];
  categories?: { codigo: string; nombre: string }[];
}

export function initLiveSearch(dialog: HTMLDialogElement) {
  const input = dialog.querySelector<HTMLInputElement>('[data-live-query]');
  const panel = dialog.querySelector<HTMLElement>('[data-live-results]');
  const status = dialog.querySelector<HTMLElement>('[data-live-status]');
  const list = dialog.querySelector<HTMLUListElement>('[data-live-list]');
  const all = dialog.querySelector<HTMLAnchorElement>('[data-live-all]');
  if (!input || !panel || !status || !list || !all) return;

  let catalog: SearchCatalog | null = null;
  let loadedAt = 0;
  let sequence = 0;
  let pending: AbortController | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const urlFor = (query: string) => '/catalogo?q=' + encodeURIComponent(query);

  function render(query: string, data: SearchCatalog) {
    const categories = new Map((data.categories ?? []).map(c => [c.codigo, c.nombre]));
    const normalizedQuery = normalizeCatalogText(query);
    const matches = data.products
      .filter(p =>
        matchesCatalogQuery(
          [
            p.nombre,
            p.detalle ?? '',
            p.spec ?? '',
            p.badge ?? '',
            categories.get(p.categoriaCodigo) ?? p.categoriaCodigo,
            ...(p.variantes ?? []).map(v => v.label),
          ],
          query,
        ),
      )
      .sort(
        (a, b) =>
          Number(normalizeCatalogText(b.nombre).startsWith(normalizedQuery)) -
          Number(normalizeCatalogText(a.nombre).startsWith(normalizedQuery)),
      );
    list!.replaceChildren();
    status!.textContent = matches.length ? matches.length + (matches.length === 1 ? ' producto encontrado' : ' productos encontrados') : 'No encontramos coincidencias. Probá con otra palabra.';
    for (const product of matches.slice(0, 6)) {
      const li = document.createElement('li');
      const link = document.createElement('a');
      link.href = urlFor(product.nombre);
      link.className = 'pf-search-item';
      if (product.imagen) {
        try {
          const imageUrl = new URL(product.imagen, location.origin);
          if (imageUrl.origin === location.origin) {
            const image = document.createElement('img');
            image.src = imageUrl.href;
            image.alt = '';
            image.width = 56;
            image.height = 56;
            image.decoding = 'async';
            link.append(image);
          }
        } catch { /* malformed image URL: text remains usable */ }
      }
      const copy = document.createElement('span');
      const title = document.createElement('strong');
      title.textContent = product.nombre;
      const detail = document.createElement('small');
      detail.textContent = categories.get(product.categoriaCodigo) ?? product.spec ?? '';
      copy.append(title, detail);
      link.append(copy);
      const arrow = document.createElement('span');
      arrow.textContent = '↗';
      arrow.setAttribute('aria-hidden', 'true');
      link.append(arrow);
      li.append(link);
      list!.append(li);
    }
  }

  async function update(query: string, request: number) {
    if (!query || request !== sequence || !dialog.open) return;
    if (catalog && Date.now() - loadedAt < 60_000) { render(query, catalog); return; }
    pending?.abort();
    const abort = new AbortController();
    pending = abort;
    try {
      const response = await apiFetch<SearchCatalog>('/api/catalog', { signal: abort.signal });
      if (!Array.isArray(response.products)) throw new Error('Catálogo no disponible');
      if (request !== sequence || !dialog.open) return;
      catalog = response;
      loadedAt = Date.now();
      render(query, response);
    } catch {
      if (abort.signal.aborted || request !== sequence) return;
      status!.textContent = 'No pudimos consultar el catálogo. Podés intentar la búsqueda completa.';
    } finally {
      if (pending === abort) pending = null;
    }
  }

  function schedule() {
    const query = input!.value.trim();
    const request = ++sequence;
    clearTimeout(timer);
    pending?.abort();
    panel!.hidden = !query;
    list!.replaceChildren();
    all!.href = urlFor(query);
    if (!query) return;
    status!.textContent = 'Buscando productos…';
    timer = setTimeout(() => void update(query, request), 160);
  }

  input.addEventListener('input', schedule);
  dialog.addEventListener('close', () => {
    ++sequence;
    clearTimeout(timer);
    pending?.abort();
    input.value = '';
    list.replaceChildren();
    panel.hidden = true;
  });
}
