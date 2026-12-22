import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SKETCH_VIEW, versionDrawOptions } from '../src/components/about/sketch/drawOptions';

const withLibrary = { designSystem: { library: 'mui' as const, version: null, customLibrary: null } };
const withoutLibrary = {};

test('vista por defecto: estilo de la librería y componentes visibles', () => {
  assert.deepEqual(DEFAULT_SKETCH_VIEW, { showComponents: true, sketchStyle: 'library' });
});

test('versión sin librería: siempre a mano alzada, sin importar la vista', () => {
  for (const sketchStyle of ['library', 'sketch'] as const) {
    const options = versionDrawOptions(withoutLibrary, { showComponents: true, sketchStyle });
    assert.deepEqual(options, { annotations: true, style: 'sketch', library: undefined });
  }
});

test('versión con librería: «library» con su piel si la vista lo pide, «sketch» si no', () => {
  assert.deepEqual(versionDrawOptions(withLibrary, { showComponents: true, sketchStyle: 'library' }), { annotations: true, style: 'library', library: 'mui' });
  assert.equal(versionDrawOptions(withLibrary, { showComponents: true, sketchStyle: 'sketch' }).style, 'sketch');
});

test('«Mostrar componentes» gobierna las anotaciones en ambos estilos', () => {
  assert.equal(versionDrawOptions(withLibrary, { showComponents: false, sketchStyle: 'library' }).annotations, false);
  assert.equal(versionDrawOptions(withoutLibrary, { showComponents: false, sketchStyle: 'sketch' }).annotations, false);
});
