import assert from 'node:assert/strict';
import { test } from 'node:test';
import esbuild from 'esbuild';

const result = await esbuild.build({
  entryPoints: ['src/shared/lib/catalogSearch.ts'],
  bundle: true, write: false, format: 'esm', platform: 'node',
});
const { matchesCatalogQuery, normalizeCatalogText } = await import(
  'data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].text).toString('base64')
);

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
