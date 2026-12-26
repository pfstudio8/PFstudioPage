/** Accent-insensitive, word-order-independent matching shared by both searches. */
export function normalizeCatalogText(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es').trim();
}

export function catalogQueryTerms(query: string): string[] {
  const normalized = normalizeCatalogText(query);
  return normalized ? [...new Set(normalized.split(/\s+/))] : [];
}

export function indexCatalogFields(fields: readonly string[]): string {
  return normalizeCatalogText(fields.join(' '));
}

export function matchesIndexedCatalog(searchable: string, terms: readonly string[]): boolean {
  return terms.every(term => searchable.includes(term));
}
