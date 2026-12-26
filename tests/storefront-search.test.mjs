import assert from 'node:assert/strict';
import { test } from 'node:test';
import esbuild from 'esbuild';

const result = await esbuild.build({
  entryPoints: ['src/shared/lib/catalogSearch.ts'],
  bundle: true, write: false, format: 'esm', platform: 'node',
});
const { catalogQueryTerms, indexCatalogFields, matchesIndexedCatalog, normalizeCatalogText } = await import(
  'data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].text).toString('base64')
);
const matchesCatalogQuery = (fields, query) => matchesIndexedCatalog(indexCatalogFields(fields), catalogQueryTerms(query));

test('La búsqueda ignora acentos, mayúsculas y espacios', () => {
  assert.equal(normalizeCatalogText('  TÉRMICA  '), 'termica');
  assert.equal(matchesCatalogQuery(['Botella térmica', '500 ml'], 'TERMICA 500'), true);
});
test('La búsqueda acepta palabras en distinto orden y campos separados', () => {
  assert.equal(matchesCatalogQuery(['Remera', 'Textil', 'Talle XL'], 'xl remera'), true);
  assert.equal(matchesCatalogQuery(['Remera', 'Textil'], 'remera taza'), false);
});
test('Una consulta vacía no excluye productos', () => {
  assert.equal(matchesCatalogQuery(['Taza'], '  '), true);
  assert.equal(matchesCatalogQuery(['Taza'], 'mousepad'), false);
});

test('El índice puede reutilizarse sin normalizar cada producto en cada tecla', () => {
  const index = indexCatalogFields(['Botella térmica', 'Aluminio', '500 ml']);
  assert.deepEqual(catalogQueryTerms(' TÉRMICA  térmica  500 '), ['termica', '500']);
  assert.equal(matchesIndexedCatalog(index, catalogQueryTerms('500 aluminio')), true);
  assert.equal(matchesIndexedCatalog(index, catalogQueryTerms('500 vidrio')), false);
});

test('Catálogo público comparte solicitudes concurrentes, reutiliza respuestas y permite reintentar errores', async (t) => {
  const built = await esbuild.build({
    entryPoints: ['src/shared/lib/publicCatalog.ts'],
    bundle: true, write: false, format: 'esm', platform: 'node',
  });
  const { loadPublicCatalog } = await import(
    'data:text/javascript;base64,' + Buffer.from(built.outputFiles[0].text).toString('base64')
  );
  const previousFetch = globalThis.fetch;
  const previousNow = Date.now;
  t.after(() => { globalThis.fetch = previousFetch; Date.now = previousNow; });
  let now = 100_000;
  Date.now = () => now;
  let requests = 0;
  globalThis.fetch = async () => {
    requests++;
    if (requests === 1) throw new Error('sin conexión');
    return new Response(JSON.stringify({ products: [], categories: [] }), {
      headers: { 'Content-Type': 'application/json' },
    });
  };
  await assert.rejects(loadPublicCatalog(), /sin conexión/);
  const first = loadPublicCatalog();
  const concurrent = loadPublicCatalog();
  assert.equal(first, concurrent);
  const data = await first;
  assert.equal(await loadPublicCatalog(), data);
  assert.equal(requests, 2);
  now += 60_001;
  assert.notEqual(await loadPublicCatalog(), data);
  assert.equal(requests, 3);
});
