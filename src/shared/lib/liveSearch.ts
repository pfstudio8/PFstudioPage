import { catalogQueryTerms, indexCatalogFields, matchesIndexedCatalog, normalizeCatalogText } from './catalogSearch';
import { loadPublicCatalog, type PublicCatalog, type ApiProductPayload } from './publicCatalog';

export function initLiveSearch(root: HTMLElement) {
  const dialog = root instanceof HTMLDialogElement ? root : null;
  const isOpen = () => dialog ? dialog.open : root.contains(document.activeElement);
  const input = root.querySelector<HTMLInputElement>('[data-live-query]');
  const panel = root.querySelector<HTMLElement>('[data-live-results]');
  const status = root.querySelector<HTMLElement>('[data-live-status]');
  const list = root.querySelector<HTMLUListElement>('[data-live-list]');
  const all = root.querySelector<HTMLAnchorElement>('[data-live-all]');
  if (!input || !panel || !status || !list || !all) return;

  let indexedCatalog: PublicCatalog | null = null;
  let index: { product: ApiProductPayload; name: string; searchable: string; category: string }[] = [];
  let sequence = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const urlFor = (query: string) => '/catalogo?q=' + encodeURIComponent(query);

  function render(query: string, data: PublicCatalog) {
    if (indexedCatalog !== data) {
      const categories = new Map((data.categories ?? []).map(c => [c.codigo, c.nombre]));
      index = data.products.filter(p => p.variantes?.length > 0).map(product => {
        const category = categories.get(product.categoriaCodigo) ?? product.categoriaCodigo;
        return {
          product, category, name: normalizeCatalogText(product.nombre),
          searchable: indexCatalogFields([
            product.nombre, product.detalle ?? '', product.spec ?? '', product.badge ?? '', category,
            ...product.variantes.map(v => v.label),
          ]),
        };
      });
      indexedCatalog = data;
    }
    const terms = catalogQueryTerms(query);
    const normalizedQuery = terms.join(' ');
    const matches = index.filter(p => matchesIndexedCatalog(p.searchable, terms))
      .sort((a, b) => Number(b.name.startsWith(normalizedQuery)) - Number(a.name.startsWith(normalizedQuery)));
    list!.replaceChildren();
    status!.textContent = matches.length ? matches.length + (matches.length === 1 ? ' producto encontrado' : ' productos encontrados') : 'No encontramos coincidencias. Probá con otra palabra.';
    for (const { product, category } of matches.slice(0, 6)) {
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
      detail.textContent = category || product.spec || '';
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
    if (!query || request !== sequence || !isOpen()) return;
    try {
      const response = await loadPublicCatalog();
      if (request !== sequence || !isOpen()) return;
      render(query, response);
    } catch {
      if (request !== sequence || !isOpen()) return;
      status!.textContent = 'No pudimos consultar el catálogo. Podés intentar la búsqueda completa.';
    }
  }

  function schedule() {
    const query = input!.value.trim();
    const request = ++sequence;
    clearTimeout(timer);
    panel!.hidden = !query;
    list!.replaceChildren();
    all!.href = urlFor(query);
    if (!query) return;
    status!.textContent = 'Buscando productos…';
    timer = setTimeout(() => void update(query, request), 160);
  }

  function reset(clearInput = false) {
    ++sequence;
    clearTimeout(timer);
    if (clearInput) input!.value = '';
    list!.replaceChildren();
    panel!.hidden = true;
  }

  input.addEventListener('input', schedule);
  if (dialog) {
    dialog.addEventListener('close', () => reset(true));
  } else {
    input.addEventListener('focus', () => { if (panel.hidden && input.value.trim()) schedule(); });
    root.addEventListener('focusout', event => {
      if (!root.contains(event.relatedTarget as Node | null)) reset();
    });
    document.addEventListener('pointerdown', event => {
      if (!root.contains(event.target as Node)) reset();
    });
    root.addEventListener('keydown', event => {
      if (event.key === 'Escape' && !panel.hidden) {
        event.preventDefault();
        input.focus();
        reset();
      }
      if (event.key === 'ArrowDown' && event.target === input && !panel.hidden) {
        const first = list.querySelector<HTMLAnchorElement>('a');
        if (first) { event.preventDefault(); first.focus(); }
      }
    });
  }
}
