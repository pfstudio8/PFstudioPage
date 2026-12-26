/** Accent-insensitive, word-order-independent matching shared by both searches. */
export function normalizeCatalogText(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es').trim();
}

export function matchesCatalogQuery(fields: readonly string[], query: string): boolean {
  const terms = normalizeCatalogText(query).split(/\s+/).filter(Boolean);
  const searchable = normalizeCatalogText(fields.join(' '));
  return terms.every(term => searchable.includes(term));
}
